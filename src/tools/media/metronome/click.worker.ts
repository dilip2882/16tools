import { encodeWav } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { renderClickTrack, type TrackRequest } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  wav(request: TrackRequest): Uint8Array {
    const wav = encodeWav([renderClickTrack(request)], request.sampleRate, { bitDepth: '16' });
    return transfer(wav, [transferableBuffer(wav)]);
  },
};

export type ClickWorkerApi = typeof api;
exposeWorker(api);
