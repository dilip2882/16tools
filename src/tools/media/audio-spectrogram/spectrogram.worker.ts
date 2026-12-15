import { exposeWorker, transfer } from '@/lib/worker';
import { analyse, type Analysis } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  analyse(audio: { sampleRate: number; channels: Float32Array[] }): Analysis {
    const result = analyse(audio);
    const buffers = Object.values(result.grids).map((grid) => transferableBuffer(grid.data));
    return transfer(result, buffers);
  },
};

export type SpectrogramWorkerApi = typeof api;
exposeWorker(api);
