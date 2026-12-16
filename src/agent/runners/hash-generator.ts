import { readoutText } from "@/lib/summary";
import { byteLength } from "@/lib/text";
import { fields } from "@/tools/security/hash-generator/options";
import {
  createMultiHasher,
  hashReadout,
  hashText,
  type Digests,
} from "@/tools/security/hash-generator/logic";

import { defineRunner } from "./define";
import { clampSummary, textFile } from "./helpers";
import type { RunnerFile } from "./types";

const CHUNK_BYTES = 1024 * 1024;

async function hashFile(
  file: RunnerFile,
  signal: AbortSignal,
  onProgress?: (fraction: number, label?: string) => void,
): Promise<Digests> {
  const hasher = createMultiHasher();
  const total = file.blob.size;
  for (let offset = 0; offset < total; offset += CHUNK_BYTES) {
    signal.throwIfAborted();
    const slice = file.blob.slice(offset, offset + CHUNK_BYTES);
    const chunk = new Uint8Array(await slice.arrayBuffer());
    hasher.add(chunk);
    onProgress?.(Math.min(1, (offset + chunk.length) / total), "Hashing file");
  }
  signal.throwIfAborted();
  return hasher.finish();
}

export default defineRunner(fields, {
  slug: "hash-generator",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const [file] = input.files;
    let digests: Digests;
    let size: number;
    if (file) {
      digests = await hashFile(file, input.signal, input.onProgress);
      size = file.blob.size;
    } else {
      const text = input.text ?? "";
      input.signal.throwIfAborted();
      digests = hashText(text);
      size = byteLength(text);
    }
    const report = readoutText(hashReadout(digests, size, input.values));
    return {
      outputs: [textFile("hash-generator-report.txt", "text/plain", report)],
      summary: clampSummary(report),
    };
  },
});
