/**
 * Writing: one interface over mp4-muxer and webm-muxer, fed raw samples with times in seconds,
 * and the lossless copy of a track's samples from the source file. Runs anywhere (no WebCodecs).
 */
import type { ByteSource } from '@/engines/media-container';
import { ToolError } from '@/lib/errors';
import type { TrackSamples } from './demux';
import { finishMp4, PieceWriter, type TrackEdits } from './mp4-out';
import { s } from './strings';
import { AUDIO_PREROLL, audioRange, copyTiming, videoRange, type CopyTiming } from './timeline';
import type { ColorSpace, OutputContainer } from './types';

export interface VideoTrackSpec {
  codec: 'avc' | 'hevc' | 'av1' | 'vp9' | 'vp8';
  width: number;
  height: number;
  /** MP4 only: the nine-number matrix, or a clockwise rotation. */
  matrix?: number[];
}
export interface AudioTrackSpec { codec: 'aac' | 'opus'; sampleRate: number; channels: number }

export interface DecoderConfigMeta {
  codec: string;
  description?: Uint8Array;
  codedWidth?: number;
  codedHeight?: number;
  sampleRate?: number;
  numberOfChannels?: number;
  colorSpace?: ColorSpace;
}

/** Where written samples go. Times in seconds; `dts` defaults to `pts`. */
export interface Sink {
  addVideo(
    data: Uint8Array,
    key: boolean,
    pts: number,
    duration: number,
    dts?: number,
    config?: DecoderConfigMeta,
  ): void;
  addAudio(data: Uint8Array, pts: number, duration: number, config?: DecoderConfigMeta): void;
  /** Ends the file; MP4 edits make each track start exactly where its edit says. */
  finish(edits?: TrackEdits): Uint8Array[];
}

const MP4_COLOUR = {
  primaries: ['bt709', 'bt470bg', 'smpte170m'],
  transfer: ['bt709', 'smpte170m', 'iec61966-2-1'],
  matrix: ['rgb', 'bt709', 'bt470bg', 'smpte170m'],
} as const;

function isAllowed<T extends string>(value: string, choices: readonly T[]): value is T {
  return choices.some((choice) => choice === value);
}

type Matrix9 = [number, number, number, number, number, number, number, number, number];

function rotationOf(matrix: number[] | undefined): 0 | Matrix9 {
  if (!matrix || matrix.length !== 9) return 0;
  const [a, b, c, d, e, f, g, h, i] = matrix;
  return [a ?? 0, b ?? 0, c ?? 0, d ?? 0, e ?? 0, f ?? 0, g ?? 0, h ?? 0, i ?? 0];
}

/**
 * A colour description mp4-muxer can write as a `colr` box, or undefined. It writes only a few
 * named sets and would write garbage for others (HDR among them): those are left to the bitstream,
 * which carries its own.
 */
export function writableColorSpace(space: ColorSpace | VideoColorSpaceInit | null | undefined) {
  if (!space?.primaries || !space.transfer || !space.matrix) return undefined;
  const { primaries, transfer, matrix } = space;
  if (
    !isAllowed(primaries, MP4_COLOUR.primaries) ||
    !isAllowed(transfer, MP4_COLOUR.transfer) ||
    !isAllowed(matrix, MP4_COLOUR.matrix)
  ) {
    return undefined;
  }
  return { primaries, transfer, matrix, fullRange: Boolean(space.fullRange) };
}

function toMeta(config: DecoderConfigMeta | undefined): EncodedVideoChunkMetadata | undefined {
  if (!config) return undefined;
  const { colorSpace, ...rest } = config;
  const space = writableColorSpace(colorSpace);
  const decoderConfig: VideoDecoderConfig = { ...rest };
  if (space) decoderConfig.colorSpace = space;
  return { decoderConfig };
}

function toAudioMeta(config: DecoderConfigMeta | undefined): EncodedAudioChunkMetadata | undefined {
  if (!config || config.sampleRate === undefined || config.numberOfChannels === undefined) {
    return undefined;
  }
  const decoderConfig: AudioDecoderConfig = {
    codec: config.codec,
    sampleRate: config.sampleRate,
    numberOfChannels: config.numberOfChannels,
  };
  if (config.description) decoderConfig.description = config.description;
  return { decoderConfig };
}

const us = (seconds: number) => Math.max(0, seconds * 1e6);

export async function createSink(
  container: OutputContainer,
  video: VideoTrackSpec | null,
  audio: AudioTrackSpec | null,
): Promise<Sink> {
  const writer = new PieceWriter();
  if (container === 'mp4') {
    const { Muxer, StreamTarget } = await import('mp4-muxer');
    const options: ConstructorParameters<typeof Muxer>[0] = {
      target: new StreamTarget({ onData: (data, position) => writer.write(data, position) }),
      fastStart: false,
      firstTimestampBehavior: 'strict',
    };
    if (video) {
      if (video.codec === 'vp8') throw new Error('MP4 cannot store VP8');
      options.video = {
        codec: video.codec,
        width: video.width,
        height: video.height,
        rotation: rotationOf(video.matrix),
      };
    }
    if (audio) {
      options.audio = {
        codec: audio.codec,
        numberOfChannels: audio.channels,
        sampleRate: audio.sampleRate,
      };
    }
    const muxer = new Muxer(options);
    return {
      addVideo(data, key, pts, duration, dts = pts, config) {
        muxer.addVideoChunkRaw(
          data,
          key ? 'key' : 'delta',
          us(pts),
          us(duration),
          toMeta(config),
          us(pts) - us(dts),
        );
      },
      addAudio(data, pts, duration, config) {
        muxer.addAudioChunkRaw(data, 'key', us(pts), us(duration), toAudioMeta(config));
      },
      finish(edits = {}) {
        muxer.finalize();
        return finishMp4(writer, edits);
      },
    };
  }
  const { Muxer, StreamTarget } = await import('webm-muxer');
  const options: ConstructorParameters<typeof Muxer>[0] = {
    target: new StreamTarget({ onData: (data, position) => writer.write(data, position) }),
    firstTimestampBehavior: 'permissive',
  };
  if (video) {
    options.video = {
      codec: video.codec === 'vp8' ? 'V_VP8' : video.codec === 'av1' ? 'V_AV1' : 'V_VP9',
      width: video.width,
      height: video.height,
    };
  }
  if (audio) {
    options.audio = {
      codec: 'A_OPUS',
      numberOfChannels: audio.channels,
      sampleRate: audio.sampleRate,
    };
  }
  const muxer = new Muxer(options);
  return {
    addVideo(data, key, pts, _duration, _dts, config) {
      muxer.addVideoChunkRaw(data, key ? 'key' : 'delta', us(pts), toMeta(config));
    },
    addAudio(data, pts, _duration, config) {
      muxer.addAudioChunkRaw(data, 'key', us(pts), toAudioMeta(config));
    },
    finish() {
      muxer.finalize();
      return writer.slices(0, writer.length);
    },
  };
}

/** Reads sample bytes through a window, so neighbouring samples cost one read. */
export class SampleReader {
  private window: Uint8Array = new Uint8Array(0);
  private windowStart = 0;

  constructor(
    private readonly source: ByteSource,
    private readonly windowSize = 4 * 1024 * 1024,
  ) {}

  async read(offset: number, size: number): Promise<Uint8Array> {
    const inside =
      offset >= this.windowStart && offset + size <= this.windowStart + this.window.length;
    if (!inside) {
      // The index names samples past the end: the file was cut short (an interrupted recording
      // or download).
      if (offset + size > this.source.size) throw new ToolError(s.damaged);
      const length = Math.min(Math.max(size, this.windowSize), this.source.size - offset);
      this.window = await this.source.read(offset, length);
      this.windowStart = offset;
      if (this.window.length < size) throw new ToolError(s.damaged);
    }
    const at = offset - this.windowStart;
    return this.window.slice(at, at + size);
  }
}

/** A track's part to copy: its samples, how they are timed in the output, and their config. */
export interface CopyJob {
  track: TrackSamples;
  first: number;
  timing: CopyTiming;
  /** The source sample of each one written, when they are not `first` onwards (a repeat). */
  index?: Uint32Array;
}

/** The video samples to copy for `[start, end)`, `start` being a keyframe time (fast cut). */
export function videoCopyJob(track: TrackSamples, start: number, end: number): CopyJob {
  const range = videoRange(track.table, start, end);
  return { track, first: range.first, timing: copyTiming(track.table, range, start, end - start) };
}

/** The audio packets to copy for `[start, end)`, trimmed exactly by the edit. */
export function audioCopyJob(track: TrackSamples, start: number, end: number): CopyJob | null {
  const range = audioRange(track.table, start, end, AUDIO_PREROLL);
  if (!range) return null;
  return { track, first: range.first, timing: copyTiming(track.table, range, start, end - start) };
}

/**
 * Copies samples into a sink without decoding them, in decode-time order across the jobs so the
 * output interleaves and the source is read front to back.
 */
export async function copySamples(
  source: ByteSource,
  sink: Sink,
  jobs: { video?: CopyJob; audio?: CopyJob },
  config: { video?: DecoderConfigMeta; audio?: DecoderConfigMeta },
  options: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {},
): Promise<void> {
  const reader = new SampleReader(source);
  const cursors = { video: 0, audio: 0 };
  const total = (jobs.video?.timing.dts.length ?? 0) + (jobs.audio?.timing.dts.length ?? 0);
  let done = 0;
  for (;;) {
    const nextVideo =
      jobs.video && cursors.video < jobs.video.timing.dts.length ? jobs.video : null;
    const nextAudio =
      jobs.audio && cursors.audio < jobs.audio.timing.dts.length ? jobs.audio : null;
    if (!nextVideo && !nextAudio) break;
    const videoTime = nextVideo ? (nextVideo.timing.dts[cursors.video] ?? 0) : Infinity;
    const audioTime = nextAudio ? (nextAudio.timing.dts[cursors.audio] ?? 0) : Infinity;
    const kind = videoTime <= audioTime ? 'video' : 'audio';
    const job = kind === 'video' ? nextVideo : nextAudio;
    if (!job) break;
    const k = cursors[kind];
    const i = job.index ? (job.index[k] ?? 0) : job.first + k;
    const table = job.track.table;
    const data = await reader.read(table.offset[i] ?? 0, table.size[i] ?? 0);
    const pts = job.timing.pts[k] ?? 0;
    const duration = job.timing.duration[k] ?? 0;
    if (kind === 'video') {
      sink.addVideo(
        data,
        table.sync[i] === 1,
        pts,
        duration,
        job.timing.dts[k],
        k === 0 ? config.video : undefined,
      );
    } else {
      sink.addAudio(data, pts, duration, k === 0 ? config.audio : undefined);
    }
    cursors[kind] = k + 1;
    done += 1;
    if (done % 256 === 0) {
      options.signal?.throwIfAborted();
      options.onProgress?.(done / total);
    }
  }
  options.onProgress?.(1);
}
