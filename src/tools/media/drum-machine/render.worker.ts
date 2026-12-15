import { encodeWav } from '@/engines/audio-buffer';
import { exposeWorker, transfer } from '@/lib/worker';
import { renderPattern, type RenderRequest } from './logic';

function transferableBuffer(view: ArrayBufferView): ArrayBuffer {
  return view.buffer instanceof ArrayBuffer
    ? view.buffer
    : new Uint8Array(view.buffer, view.byteOffset, view.byteLength).slice().buffer;
}

const api = {
  wav(request: RenderRequest): { wav: Uint8Array; limited: boolean; seconds: number } {
    const render = renderPattern(request);
    const wav = encodeWav(render.channels, request.sampleRate, { bitDepth: '16' });
    return transfer(
      {
        wav,
        limited: render.limited,
        seconds: render.channels[0].length / request.sampleRate,
      },
      [transferableBuffer(wav)],
    );
  },
};

export type RenderWorkerApi = typeof api;
exposeWorker(api);
