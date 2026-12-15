import { encodeWav, type AudioData, type WavOutput } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { runChain, type ChainReport, type EffectStep } from './chain';

export interface WorkerRender { wav: Uint8Array; report: ChainReport; source?: AudioData }

const api = {
  /**
   * Runs the chain and writes the WAV. With `returnSource` the input's
   * channels are handed back too, so the caller can keep using them.
   */
  render(
    audio: AudioData,
    chain: EffectStep[],
    output: WavOutput,
    returnSource: boolean,
    onProgress?: (fraction: number) => void,
  ): WorkerRender {
    let reported = -1;
    const { audio: result, report } = runChain(audio, chain, {
      onProgress: onProgress
        ? (fraction) => {
            // Each report is a message to the page: one per percent is plenty.
            if (fraction - reported < 0.01 && fraction < 1) return;
            reported = fraction;
            onProgress(fraction * 0.97);
          }
        : undefined,
    });
    const wav = encodeWav(result.channels, result.sampleRate, { bitDepth: output.bitDepth });
    const buffers = new Set<ArrayBuffer>([wav.buffer]);
    if (returnSource) {
      for (const channel of audio.channels) {
        if (channel.buffer instanceof ArrayBuffer) buffers.add(channel.buffer);
      }
    }
    return transfer({ wav, report, source: returnSource ? audio : undefined }, [...buffers]);
  },
};

export type EffectsWorkerApi = typeof api;
exposeWorker(api);
