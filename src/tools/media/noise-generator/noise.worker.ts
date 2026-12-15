import { encodeWav } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { renderNoise, seededRandom, type ExportRequest } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  wav(request: ExportRequest): Uint8Array {
    const wav = encodeWav(renderNoise(request, seededRandom()), request.sampleRate, {
      bitDepth: '16',
    });
    return transfer(wav, [transferableBuffer(wav)]);
  },
};

export type NoiseWorkerApi = typeof api;
exposeWorker(api);
