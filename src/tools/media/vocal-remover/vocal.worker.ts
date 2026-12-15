import type { AudioData } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { renderVocalRemoved, type RemoveOptions } from './logic';
import type { Options } from './options';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  render(audio: AudioData, options: RemoveOptions, bitDepth: Options['bitDepth']): Uint8Array {
    const wav = renderVocalRemoved(audio, options, bitDepth);
    return transfer(wav, [transferableBuffer(wav)]);
  },
};

export type VocalWorkerApi = typeof api;
exposeWorker(api);
