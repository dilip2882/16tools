import { isFunction } from '@/lib/guards';

/** What the browser reports about the audio output. */
export interface OutputFacts {
  /** Samples a second the output runs at: it carries only frequencies below half of this. */
  sampleRate: number;
  /** The most channels the output takes, as the browser is told (0 when it is not told). */
  maxChannelCount: number;
}

type AudioContextConstructor = new () => AudioContext;

function isAudioContextConstructor(value: unknown): value is AudioContextConstructor {
  return isFunction(value);
}

/** The browser's audio context constructor, including Safari's older prefixed one. */
export function audioContextConstructor(): AudioContextConstructor | undefined {
  const legacy = Object.getOwnPropertyDescriptor(globalThis, 'webkitAudioContext')?.value;
  return globalThis.AudioContext ?? (isAudioContextConstructor(legacy) ? legacy : undefined);
}

/**
 * Reads the output's sample rate and channel count from a context opened and
 * closed at once. Call it inside the press that starts a sound, as
 * `playSynth` opens a context of its own. Null where the browser has no Web
 * Audio, so that the tool can say so in its own words.
 */
export function probeOutput(): OutputFacts | null {
  const Context = audioContextConstructor();
  if (!Context) return null;
  let context: AudioContext;
  try {
    context = new Context();
  } catch {
    return null;
  }
  try {
    return {
      sampleRate: context.sampleRate,
      maxChannelCount: context.destination.maxChannelCount,
    };
  } catch {
    return null;
  } finally {
    void Promise.resolve(context.close()).catch(() => undefined);
  }
}
