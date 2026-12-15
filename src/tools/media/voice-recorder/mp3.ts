import { bytesToBlob } from '@/lib/files';
import { mp3Bitrate } from './logic';

export interface Mp3Engines {
  decodeAudio: (
    blob: Blob,
    options?: { signal?: AbortSignal },
  ) => Promise<{ sampleRate: number; channels: Float32Array[] }>;
  downmixToStereo: (audio: {
    sampleRate: number;
    channels: Float32Array[];
  }) => { sampleRate: number; channels: Float32Array[] };
  encodeMp3: (options: {
    channels: readonly Float32Array[];
    sampleRate: number;
    bitrateKbps: number;
    signal?: AbortSignal;
    onProgress?: (fraction: number) => void;
  }) => Promise<Uint8Array>;
}

/**
 * A recording as an MP3 file: decoded by the browser, then encoded by LAME in
 * its own worker. Both the decoder and the encoder are loaded here, on the
 * first conversion, so a page that only records carries neither. `onProgress`
 * is called with the share encoded, 0 to 1. Throws the engines' ToolErrors:
 * when the browser cannot decode what it recorded, and when the encoder could
 * not be fetched (offline, before the first MP3).
 */
export async function recordingToMp3(
  recording: Blob,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (fraction: number) => void } = {},
  engines?: Mp3Engines,
): Promise<Blob> {
  const { decodeAudio, downmixToStereo } = engines
    ? { decodeAudio: engines.decodeAudio, downmixToStereo: engines.downmixToStereo }
    : await import('@/engines/audio-buffer');
  signal?.throwIfAborted();
  const decoded = await decodeAudio(recording, { signal });
  // MP3 holds one or two channels: anything wider is folded down first.
  const audio = decoded.channels.length > 2 ? downmixToStereo(decoded) : decoded;
  const { encodeMp3 } = engines
    ? { encodeMp3: engines.encodeMp3 }
    : await import('@/lib/vendor/mp3');
  signal?.throwIfAborted();
  onProgress?.(0);
  const mp3 = await encodeMp3({
    channels: audio.channels,
    sampleRate: audio.sampleRate,
    bitrateKbps: mp3Bitrate(audio.channels.length),
    signal,
    onProgress,
  });
  return bytesToBlob(mp3, 'audio/mpeg');
}
