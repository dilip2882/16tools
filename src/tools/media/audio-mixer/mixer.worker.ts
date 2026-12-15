import { exposeWorker, transfer } from '@/lib/worker';
import { renderMix, type MixOutput, type MixProgress, type MixTrack } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  mix(tracks: MixTrack[], output: MixOutput, onProgress?: MixProgress) {
    const result = renderMix(tracks, output, onProgress);
    return transfer(result, [transferableBuffer(result.wav)]);
  },
};

export type MixerWorkerApi = typeof api;
exposeWorker(api);
