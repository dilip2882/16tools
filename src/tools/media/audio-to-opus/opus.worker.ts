import type { AudioData as Pcm } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { encodeOpus, type EncodeResult, type Report } from './encode';
import type { EncodeSettings } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  async encode(audio: Pcm, settings: EncodeSettings, report: Report): Promise<EncodeResult> {
    const result = await encodeOpus(audio, settings, report);
    return transfer(result, [transferableBuffer(result.bytes)]);
  },
};

export type OpusWorkerApi = typeof api;
exposeWorker(api);
