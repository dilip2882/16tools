/**
 * Carries out a plan: sets up the sink, copies what is copied, re-encodes what is re-encoded,
 * and finishes the file with each track's edit. The copy-only plans run anywhere (Node tests);
 * re-encoding needs WebCodecs and is loaded only when a plan asks for it.
 */
import type { ByteSource } from '@/engines/media-container';
import { ToolError } from '@/lib/errors';
import type { Demuxed } from './demux';
import { rotationMatrix, shownSize } from './geometry';
import type { TrackEdits } from './mp4-out';
import {
  audioCopyJob,
  copySamples,
  createSink,
  videoCopyJob,
  type AudioTrackSpec,
  type CopyJob,
  type DecoderConfigMeta,
  type VideoTrackSpec,
} from './mux';
import { passLayout, recordingSink, repeatAudioJob, repeatVideoJob } from './repeat';
import { s } from './strings';
import { AUDIO_PREROLL } from './timeline';
import type { PageFrame, PagePcm } from './transcode';
import type { JobReport, Plan, SourceFacts } from './types';

interface CopyJobs {
  video?: CopyJob;
  audio?: CopyJob;
}

interface DecoderConfigs {
  video?: DecoderConfigMeta;
  audio?: DecoderConfigMeta;
}

export interface JobIO {
  onProgress?: (fraction: number) => void;
  /** The <video> fallback: the next frame from the page, or null after the last. */
  nextFrame?: () => Promise<PageFrame | null>;
  /** Sound decoded on the page, for plans whose audio comes `from: 'pcm'`. */
  pcm?: PagePcm | null;
  signal?: AbortSignal;
  /** What the job measured (the sound's level), once it is known. */
  onReport?: (report: JobReport) => void;
}

/** Runs a plan and returns the parts of the finished file (join them in a Blob). */
export async function runPlan(
  source: ByteSource,
  facts: SourceFacts,
  demuxed: Demuxed | null,
  plan: Plan,
  io: JobIO = {},
): Promise<Uint8Array[]> {
  const video = facts.video;
  const vtrack = demuxed?.video ?? null;
  const atrack = demuxed?.audio ?? null;
  const report = io.onProgress ?? (() => undefined);

  let videoSpec: VideoTrackSpec;
  if (plan.video.mode === 'copy') {
    if (
      !vtrack ||
      !video ||
      (video.family !== 'avc' && video.family !== 'hevc' && video.family !== 'av1')
    ) {
      throw new ToolError(s.noVideo);
    }
    videoSpec = {
      codec: video.family,
      width: video.width,
      height: video.height,
      matrix: plan.video.matrix,
    };
  } else {
    videoSpec = {
      codec: plan.video.codec,
      width: plan.video.width,
      height: plan.video.height,
      matrix: rotationMatrix(plan.video.rotation),
    };
  }
  let audioSpec: AudioTrackSpec | null = null;
  if (plan.audio.mode === 'copy' && facts.audio && atrack) {
    audioSpec = {
      codec: facts.audio.family === 'opus' ? 'opus' : 'aac',
      sampleRate: facts.audio.sampleRate,
      channels: facts.audio.channels,
    };
  } else if (plan.audio.mode === 'encode') {
    audioSpec = {
      codec: plan.audio.codec,
      sampleRate: plan.audio.sampleRate,
      channels: plan.audio.channels,
    };
  }

  const sink = await createSink(plan.container, videoSpec, audioSpec);
  io.signal?.throwIfAborted();
  const edits: TrackEdits = {};
  // A repeat or a boomerang: its layout comes from the file's own frames (see repeat.ts).
  const layout = passLayout(plan, vtrack?.table ?? null);
  const whole = { empty: 0, mediaTime: 0, duration: layout ? layout.total : plan.outputDuration };
  const jobs: CopyJobs = {};
  if (plan.video.mode === 'copy' && vtrack) {
    jobs.video = layout
      ? repeatVideoJob(vtrack, plan.start, layout)
      : videoCopyJob(vtrack, plan.start, plan.end);
  }
  if (plan.audio.mode === 'copy' && atrack) {
    jobs.audio =
      (layout
        ? repeatAudioJob(atrack, plan.start, layout, AUDIO_PREROLL)
        : audioCopyJob(atrack, plan.start, plan.end)) ?? undefined;
  }
  // The encoders work on one pass; the layout says how it is laid out and repeated.
  const pass: Plan = layout ? { ...plan, outputDuration: layout.pass } : plan;
  const encoding = plan.video.mode === 'encode' || plan.audio.mode === 'encode';
  const copyShare = encoding ? (jobs.video ? 0.9 : 0.05) : 1;

  if (jobs.video || jobs.audio) {
    const config: DecoderConfigs = {
      video: undefined,
    };
    if (vtrack && video) {
      config.video = {
        codec: vtrack.codec,
        description: vtrack.description ?? undefined,
        codedWidth: video.width,
        codedHeight: video.height,
      };
      if (video.colorSpace) config.video.colorSpace = video.colorSpace;
    }
    config.audio =
      atrack && facts.audio
        ? {
            codec: atrack.codec,
            description: atrack.description ?? undefined,
            sampleRate: facts.audio.sampleRate,
            numberOfChannels: facts.audio.channels,
          }
        : undefined;
    await copySamples(
      source,
      sink,
      jobs,
      config,
      { signal: io.signal, onProgress: (f) => report(f * copyShare) },
    );
    if (jobs.video) edits.video = jobs.video.timing.edit;
    if (jobs.audio) edits.audio = jobs.audio.timing.edit;
  }

  if (encoding) {
    const { encodeAudio, encodeVideo } = await import('./transcode');
    io.signal?.throwIfAborted();
    if (plan.audio.mode === 'encode') {
      const extra = { layout, onReport: io.onReport };
      if (plan.audio.from === 'pcm' || !atrack) {
        if (io.pcm) await encodeAudio({ kind: 'page', pcm: io.pcm }, pass, sink, extra);
      } else {
        await encodeAudio({ kind: 'samples', source, track: atrack, facts }, pass, sink, extra);
      }
      edits.audio = whole;
    }
    if (plan.video.mode === 'encode') {
      const share = 1 - copyShare;
      // A boomerang's backward pass reports the rest of the way.
      const forward = layout ? layout.pass / layout.unit : 1;
      const progress = (f: number) => report(copyShare + f * share * forward);
      const recorder = layout && layout.count > 1 ? recordingSink(sink) : null;
      const out = recorder ?? sink;
      const backward =
        layout?.backward && vtrack
          ? await (async () => {
              const { backwardPass } = await import('./reverse');
              return backwardPass(source, vtrack, facts, layout, (f) =>
                report(copyShare + share * (forward + f * (1 - forward))),
              );
            })()
          : undefined;
      let shift = 0;
      if (plan.source === 'element') {
        if (!io.nextFrame) throw new ToolError(s.cannotDecode, { detail: s.cannotDecodeDetail });
        shift = await encodeVideo(
          {
            kind: 'page',
            nextFrame: io.nextFrame,
            ...(video
              ? shownSize(video.width, video.height, video.rotation)
              : { width: plan.video.width, height: plan.video.height }),
          },
          pass,
          out,
          progress,
        );
      } else {
        if (!vtrack) throw new ToolError(s.cannotDecode, { detail: s.cannotDecodeDetail });
        shift = await encodeVideo(
          { kind: 'samples', source, track: vtrack, facts },
          pass,
          out,
          progress,
          { more: backward },
        );
      }
      if (recorder && layout) recorder.replay(layout.count, layout.unit);
      // Decode times start at zero; with B-frames the pictures start `shift` later.
      edits.video = shift > 0 ? { ...whole, mediaTime: whole.mediaTime + shift } : whole;
    }
  }
  io.signal?.throwIfAborted();
  const parts = sink.finish(edits);
  report(1);
  return parts;
}
