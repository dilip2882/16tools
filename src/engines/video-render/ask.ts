import type { ProbeAnswers, ProbeCandidates } from './probe-plan';
import { isFunction } from '@/lib/guards';

function isAudioContextClass(value: unknown): value is typeof AudioContext {
  return isFunction(value);
}

const yes = async (check: () => Promise<{ supported?: boolean }>) => {
  try {
    return (await check()).supported === true;
  } catch {
    return false;
  }
};

/**
 * Asks this browser about each candidate. It uses nothing from outside itself, so a browser test
 * can hand it to `page.evaluate` and get the very answers the tool gets.
 */
export async function askEncodersInPage(candidates: ProbeCandidates): Promise<ProbeAnswers> {
  const canVideo = (typeof VideoEncoder !== 'undefined' && isFunction(VideoEncoder)) && (typeof VideoFrame !== 'undefined' && isFunction(VideoFrame));
  const video: boolean[] = [];
  for (const { config } of candidates.video) {
    video.push(canVideo ? await yes(() => VideoEncoder.isConfigSupported(config)) : false);
  }
  const canAudio = (typeof AudioEncoder !== 'undefined' && isFunction(AudioEncoder)) && (typeof AudioData !== 'undefined' && isFunction(AudioData));
  const audio: boolean[] = [];
  for (const { config } of candidates.audio) {
    audio.push(canAudio ? await yes(() => AudioEncoder.isConfigSupported(config)) : false);
  }
  const canvasRecorder =
    typeof document !== 'undefined' &&
    (typeof MediaRecorder !== 'undefined' && isFunction(MediaRecorder)) &&
    isFunction(document.createElement('canvas').captureStream);
  const legacy = Object.getOwnPropertyDescriptor(globalThis, 'webkitAudioContext')?.value;
  const Context =
    typeof AudioContext !== 'undefined' && isFunction(AudioContext)
      ? AudioContext
      : isAudioContextClass(legacy)
        ? legacy
        : undefined;
  const audioStream =
    isFunction(Context) && 'createMediaStreamDestination' in Context.prototype;
  const accepts = (type: string) => {
    try {
      return canvasRecorder && MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  };
  return {
    video,
    audio,
    canvasRecorder,
    audioStream,
    recorder: {
      silent: candidates.recorder.silent.map(accepts),
      withSound: candidates.recorder.withSound.map(accepts),
    },
  };
}
