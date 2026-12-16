/**
 * Encodes one MP3, then waits to be terminated: mp3.ts starts a fresh worker
 * for every job and ends it afterwards, which gives all of the encoder's
 * memory back.
 *
 * LAME is not bundled: mp3.wasm is fetched from /vendor/mp3/ by its URL,
 * unmodified, like the other engines, so it is checked against
 * vendor-manifest.json and saved for offline use by the service worker.
 */
import { isWorkerScope } from '@/lib/guards';
import { LameError, loadLame, type LameEncoder } from './mp3-engine';
import type { Mp3WorkerMessage, Mp3WorkerRequest } from './mp3-protocol';
import { s } from '@/strings/vendor/mp3';

function post(message: Mp3WorkerMessage, transfer: Transferable[] = []): void {
  const scope: unknown = self;
  if (!isWorkerScope(scope)) throw new Error('MP3 worker is not running in a worker scope');
  scope.postMessage(message, transfer);
}

function fail(cause: unknown): void {
  const reason = cause instanceof Error ? cause.message : String(cause);
  if (cause instanceof LameError) {
    post({ type: 'failed', kind: cause.kind, code: cause.code, reason });
  } else {
    // Running out of memory surfaces as a RangeError, or as a trap inside the encoder.
    const memory = cause instanceof RangeError || /memory/i.test(reason);
    post({ type: 'failed', kind: memory ? 'memory' : 'encode', code: 0, reason });
  }
}

let encoder: Promise<LameEncoder> | null = null;

self.onmessage = (event: MessageEvent<Mp3WorkerRequest>) => {
  const request = event.data;
  if (request.type === 'start') {
    encoder = (async () => {
      let response: Response;
      try {
        response = await fetch(request.wasmUrl);
      } catch (error) {
        const status = error instanceof Error ? error.message : String(error);
        throw new LameError('start', s.notLoaded(request.wasmUrl, status));
      }
      if (!response.ok) {
        throw new LameError('start', s.notLoaded(request.wasmUrl, String(response.status)));
      }
      const lame = await loadLame(await response.arrayBuffer());
      lame.start(request.settings);
      return lame;
    })();
    encoder.then(() => post({ type: 'ready' }), fail);
    return;
  }
  // Messages are handled in order: each waits for the encoder to be ready.
  void encoder
    ?.then((lame) => {
      if (request.type === 'block') {
        lame.encode(request.samples);
        post({ type: 'encoded', samples: lame.samples });
      } else {
        const mp3 = lame.finish();
        post({ type: 'done', mp3 }, [mp3.buffer]);
      }
    })
    .catch(fail);
};
