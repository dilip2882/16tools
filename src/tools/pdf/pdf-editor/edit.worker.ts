import {
  composePages,
  openPdf,
  rotatePages,
  savePdf,
  writeDocuments,
  type PlannedPage,
  type Rotation,
} from '#/engines/pdf-pages';
import {
  readGeometry,
  setCropBox,
  type Sides,
} from '#/engines/pdf-page-geometry';
import { displaySize } from '#/engines/pdf-stamp';
import { exposeWorker, transfer } from '#/lib/worker';
import { planCrop } from '#/tools/pdf/crop-pdf/logic';
import { addHeaderFooter } from '#/tools/pdf/pdf-header-footer/logic';
import type { Options as HeaderOptions } from '#/tools/pdf/pdf-header-footer/options';
import {
  readInfo,
  writeInfo,
  type InfoValues,
  type LoadedInfo,
} from '#/tools/pdf/pdf-metadata-editor/logic';
import type { Options as MetadataOptions } from '#/tools/pdf/pdf-metadata-editor/options';
import { watermarkPdf } from '#/tools/pdf/watermark-pdf/logic';
import type { Options as WatermarkOptions } from '#/tools/pdf/watermark-pdf/options';
import {
  editPdf,
  readFontTable,
  replacePagesWithImages,
  type PageDrawing,
  type RasterPageImage,
} from './logic';

const api = {
  /** The standard fonts' measures, read from pdf-lib without loading it into the page. */
  fonts: () => readFontTable(),
  async edit(data: Uint8Array, drawings: PageDrawing[], images: Uint8Array[]) {
    const result = await editPdf(data, drawings, images);
    return transfer(result, [result.bytes.buffer]);
  },
  async pageInfos(data: Uint8Array) {
    const document = await openPdf(data);
    return document.getPages().map((page, index) => {
      const geometry = readGeometry(page);
      const shown = displaySize({ ...geometry.visible, rotation: geometry.rotation });
      return {
        page: index + 1,
        width: shown.width,
        height: shown.height,
        rotation: geometry.rotation,
      };
    });
  },
  async replacePages(data: Uint8Array, images: RasterPageImage[]) {
    const bytes = await replacePagesWithImages(data, images);
    return transfer(bytes, [bytes.buffer]);
  },
  async rotate(data: Uint8Array, pageIndex: number, turn: Rotation) {
    const document = await openPdf(data);
    await rotatePages(document, [pageIndex], turn);
    const bytes = await savePdf(document);
    return transfer(bytes, [bytes.buffer]);
  },
  async writePlan(data: Uint8Array, fileName: string, plan: PlannedPage[]) {
    const written = await writeDocuments([{ id: 'doc', name: fileName, data }], [plan]);
    const bytes = written[0];
    if (!bytes) throw new RangeError('The page plan wrote nothing.');
    return transfer(bytes, [bytes.buffer]);
  },
  async appendPdf(data: Uint8Array, other: Uint8Array) {
    const first = await openPdf(data);
    const second = await openPdf(other);
    const composed = await composePages([
      ...first.getPages().map((_, index) => ({ document: first, index })),
      ...second.getPages().map((_, index) => ({ document: second, index })),
    ]);
    const bytes = await savePdf(composed);
    const result = { bytes, added: second.getPageCount() };
    return transfer(result, [bytes.buffer]);
  },
  async crop(data: Uint8Array, sides: Sides, indices: number[]) {
    const document = await openPdf(data);
    const pages = document.getPages();
    for (const index of indices) {
      const page = pages[index];
      if (!page) continue;
      const box = planCrop(readGeometry(page), sides, index + 1);
      await setCropBox(page, box);
    }
    const bytes = await savePdf(document);
    return transfer(bytes, [bytes.buffer]);
  },
  async headerFooter(data: Uint8Array, fileName: string, options: HeaderOptions) {
    const result = await addHeaderFooter(data, fileName, options);
    return transfer(result.data, [result.data.buffer]);
  },
  async watermark(data: Uint8Array, fileName: string, options: WatermarkOptions) {
    const result = await watermarkPdf(data, fileName, options);
    return transfer(result.data, [result.data.buffer]);
  },
  metaInfo: (data: Uint8Array): Promise<LoadedInfo> => readInfo(data),
  async metaWrite(
    data: Uint8Array,
    fileName: string,
    original: InfoValues,
    values: InfoValues,
    options: MetadataOptions,
  ) {
    const result = await writeInfo(data, fileName, original, values, options);
    return transfer(result.data, [result.data.buffer]);
  },
};

export type EditWorkerApi = typeof api;
exposeWorker(api);
