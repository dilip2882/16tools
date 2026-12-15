import { isToolError } from '@/lib/errors';
import { exposeWorker, transfer } from '@/lib/worker';
import { workbookToCsv, type CsvFile } from './logic';
import type { Options } from './options';

export interface ConvertOutcome {
  files: CsvFile[];
  /** A ToolError loses its detail crossing out of a worker, so it travels as data. */
  failure?: { message: string; detail?: string };
}

const api = {
  /** Reads the workbook here, so a large one never blocks the page and Cancel can end it. */
  async convert(file: Blob, name: string, options: Options): Promise<ConvertOutcome> {
    try {
      const files = await workbookToCsv(new Uint8Array(await file.arrayBuffer()), name, options);
      return transfer(
        { files },
        files.map((entry) => {
          const { buffer } = entry.bytes;
          if (!(buffer instanceof ArrayBuffer)) throw new Error('CSV bytes are not an ArrayBuffer');
          return buffer;
        }),
      );
    } catch (error) {
      if (!isToolError(error)) throw error;
      return { files: [], failure: { message: error.message, detail: error.detail } };
    }
  },
};

export type ConvertWorkerApi = typeof api;

exposeWorker(api);
