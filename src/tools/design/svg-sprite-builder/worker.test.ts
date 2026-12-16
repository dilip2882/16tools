// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { defaultValues } from '@/lib/fields';
import { spriteWorkerApi } from './sprite.worker';
import meta from './meta';
import { fields } from './options';
import { SAMPLE_ICONS } from './sample';

describe('the sprite runs in a worker', () => {
  // svgo is synchronous: hundreds of icons, or one large file, held the page still for seconds.
  it('exposes buildSprite from a worker module and declares it', async () => {
    const sprite = await spriteWorkerApi.buildSprite(SAMPLE_ICONS, defaultValues(fields));
    expect(sprite.icons.length).toBe(SAMPLE_ICONS.length);
    expect(meta.flags?.needsWorker).toBe(true);
  });
});
