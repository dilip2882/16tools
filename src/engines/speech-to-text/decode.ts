import { ToolError, throwIfAborted } from "#/lib/errors";
import { isFunction } from "#/lib/guards";
import { SAMPLE_RATE } from "./constants";
import { s } from "./strings";

type AudioContextClass = new () => AudioContext;
type OfflineContextClass = new (
  numberOfChannels: number,
  length: number,
  sampleRate: number,
) => OfflineAudioContext;

function isAudioContextClass(value: unknown): value is AudioContextClass {
  return isFunction(value);
}

function isOfflineContextClass(value: unknown): value is OfflineContextClass {
  return isFunction(value);
}

function audioContextClass(): AudioContextClass | null {
  const legacy = Object.getOwnPropertyDescriptor(globalThis, "webkitAudioContext")?.value;
  return globalThis.AudioContext ?? (isAudioContextClass(legacy) ? legacy : null);
}

function offlineContextClass(): OfflineContextClass | null {
  const legacy = Object.getOwnPropertyDescriptor(globalThis, "webkitOfflineAudioContext")?.value;
  return globalThis.OfflineAudioContext ?? (isOfflineContextClass(legacy) ? legacy : null);
}

/** Safari's older callback-only decodeAudioData, settled by whichever answer arrives first. */
function decodeWith(context: BaseAudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const result: Promise<AudioBuffer> | undefined = context.decodeAudioData(
      data,
      resolve,
      reject,
    );
    if (result) void result.then(resolve, reject);
  });
}

/**
 * Decodes an audio file or a video's soundtrack on the main thread with the browser's decoder,
 * then downmixes it to mono and resamples to 16 kHz with an OfflineAudioContext for Whisper.
 */
export async function decodeAudioFile(
  input: Blob,
  options: { signal?: AbortSignal } = {},
): Promise<Float32Array<ArrayBuffer>> {
  const { signal } = options;
  throwIfAborted(signal);
  const AudioCtx = audioContextClass();
  const OfflineCtx = offlineContextClass();
  if (!AudioCtx || !OfflineCtx) throw new ToolError(s.noWebAudio);

  const data = await input.arrayBuffer();
  throwIfAborted(signal);
  const context = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await decodeWith(context, data);
  } catch (error) {
    throwIfAborted(signal);
    throw new ToolError(s.cannotDecode, { detail: s.cannotDecodeDetail, cause: error });
  } finally {
    await context.close().catch(() => undefined);
  }
  throwIfAborted(signal);
  if (decoded.length === 0 || decoded.numberOfChannels === 0) throw new ToolError(s.noAudio);

  const length = Math.max(1, Math.ceil(decoded.duration * SAMPLE_RATE));
  const offline = new OfflineCtx(1, length, SAMPLE_RATE);
  const source = offline.createBufferSource();
  source.buffer = decoded;
  source.connect(offline.destination);
  source.start();
  let rendered: AudioBuffer;
  try {
    rendered = await offline.startRendering();
  } catch (error) {
    throwIfAborted(signal);
    throw new ToolError(s.cannotDecode, { detail: s.cannotDecodeDetail, cause: error });
  }
  throwIfAborted(signal);
  const channel = rendered.getChannelData(0);
  if (channel.length === 0) throw new ToolError(s.noAudio);
  return channel.slice();
}
