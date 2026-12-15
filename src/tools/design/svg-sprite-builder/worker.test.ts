import { describe, expect, it, vi } from 'vitest';
import { defaultValues } from '@/lib/fields';
import type { SpriteWorkerApi } from './sprite.worker';
import meta from './meta';
import { fields } from './options';
import { SAMPLE_ICONS } from './sample';

interface Exposed {
  api: SpriteWorkerApi | undefined;
}

const exposed = vi.hoisted(() => {
  const state: Exposed = { api: undefined };
  return state;
});

vi.mock('@/lib/worker', () => ({
  exposeWorker: (api: SpriteWorkerApi) => {
    exposed.api = api;
  },
}));

describe('the sprite runs in a worker', () => {
  // svgo is synchronous: hundreds of icons, or one large file, held the page still for seconds.
  it('exposes buildSprite from a worker module and declares it', async () => {
    await import('./sprite.worker');
    const api = exposed.api;
    if (!api) throw new Error('expected the worker API');
    const sprite = await api.buildSprite(SAMPLE_ICONS, defaultValues(fields));
    expect(sprite.icons.length).toBe(SAMPLE_ICONS.length);
    expect(meta.flags?.needsWorker).toBe(true);
  });
});
