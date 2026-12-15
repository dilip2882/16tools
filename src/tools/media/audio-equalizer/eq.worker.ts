import type { AudioData, WavBitDepth } from '@/engines/audio-buffer';
import type { FilterBand } from '@/engines/audio-filters';
import { exposeWorker, transfer } from '@/lib/worker';
import { renderEqualized } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  render(
    audio: AudioData,
    bands: FilterBand[],
    headroom: boolean,
    bitDepth: WavBitDepth,
  ): Uint8Array {
    const wav = renderEqualized(audio, bands, headroom, bitDepth);
    return transfer(wav, [transferableBuffer(wav)]);
  },
};

export type EqWorkerApi = typeof api;
exposeWorker(api);
