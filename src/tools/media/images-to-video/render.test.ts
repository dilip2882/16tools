// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as ImageCanvas from '@/engines/image-canvas';
import type * as VideoRender from '@/engines/video-render';
import { defaultValues } from '@/lib/fields';
import { fields, type Options } from './options';
import { makeSlideshow } from './render';

const decodeBitmapMock = vi.fn<typeof ImageCanvas.decodeBitmap>();
const renderVideoMock = vi.fn<typeof VideoRender.renderVideo>();

const base: Options = defaultValues(fields);
const file = () => new File([new Uint8Array(4)], 'slide.jpg', { type: 'image/jpeg' });
const result: VideoRender.RenderResult = {
  blob: new Blob(),
  report: {
    method: 'encode',
    container: 'mp4',
    mimeType: 'video/mp4',
    extension: 'mp4',
    videoCodec: 'avc',
    audioCodec: null,
    sound: false,
    width: 1920,
    height: 1080,
    frameRate: 30,
    frames: 1,
    seconds: 1 / 30,
    bytes: 0,
    notes: [],
  },
};
const fakeFrame = (): CanvasRenderingContext2D => {
  const frame: Pick<
    CanvasRenderingContext2D,
    'globalAlpha' | 'fillStyle' | 'fillRect' | 'drawImage'
  > = {
    globalAlpha: 1,
    fillStyle: 'black',
    fillRect: vi.fn(),
    drawImage: vi.fn(),
  };
  // SAFETY: test double for a canvas context; only the drawing calls the render makes are used.
  return frame as CanvasRenderingContext2D;
};
const engines = { decodeBitmap: decodeBitmapMock, renderVideo: renderVideoMock };

beforeEach(() => {
  decodeBitmapMock.mockReset();
  renderVideoMock.mockReset();
});

describe('makeSlideshow cancellation', () => {
  it('forwards the AbortSignal to decodeBitmap and preserves AbortError', async () => {
    const controller = new AbortController();
    const abortError = new DOMException('Aborted', 'AbortError');
    decodeBitmapMock.mockImplementation(async (_blob: Blob, opts?: { signal?: AbortSignal }) => {
      expect(opts?.signal).toBe(controller.signal);
      controller.abort(abortError);
      throw abortError;
    });
    renderVideoMock.mockImplementation(async (request) => {
      await request.draw(fakeFrame(), 0, 0);
      return result;
    });

    await expect(
      makeSlideshow([file()], null, base, {
        signal: controller.signal,
        onStage: vi.fn(),
        onProgress: vi.fn(),
      }, engines),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(decodeBitmapMock).toHaveBeenCalledTimes(1);
    expect(decodeBitmapMock).toHaveBeenCalledWith(expect.any(File), { signal: controller.signal });
  });

  it('closes any decoded ImageBitmap immediately if aborted before drawing', async () => {
    const controller = new AbortController();
    const close = vi.fn();
    decodeBitmapMock.mockImplementation(async () => {
      controller.abort(new DOMException('Aborted', 'AbortError'));
      // SAFETY: test double for a decoded bitmap; only width, height and close are read.
      return { width: 100, height: 100, close: (): void => { close(); } } as ImageBitmap;
    });
    renderVideoMock.mockImplementation(async (request) => {
      await request.draw(fakeFrame(), 0, 0);
      return result;
    });

    await expect(
      makeSlideshow([file()], null, base, {
        signal: controller.signal,
        onStage: vi.fn(),
        onProgress: vi.fn(),
      }, engines),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('does not call decodeBitmap when already aborted before drawCard runs', async () => {
    const controller = new AbortController();
    controller.abort(new DOMException('Aborted', 'AbortError'));
    renderVideoMock.mockImplementation(async (request) => {
      await request.draw(fakeFrame(), 0, 0);
      return result;
    });

    await expect(
      makeSlideshow([file()], null, base, {
        signal: controller.signal,
        onStage: vi.fn(),
        onProgress: vi.fn(),
      }, engines),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(decodeBitmapMock).not.toHaveBeenCalled();
  });
});
