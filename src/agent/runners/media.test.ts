import { describe, expect, test } from "vite-plus/test";

import { findHostTool } from "@/agent/registry";

import { hasRunner, loadRunner, RUNNER_SLUGS } from "./index";

const MEDIA_RUNNERS = {
  "audio-to-mp3": { minFiles: 1, maxFiles: 500 },
  "extract-audio-from-video": { minFiles: 1, maxFiles: 500 },
  "audio-trimmer": { minFiles: 1, maxFiles: 1 },
  "audio-volume": { minFiles: 1, maxFiles: 500 },
  "normalize-audio": { minFiles: 1, maxFiles: 500 },
  "reverse-audio": { minFiles: 1, maxFiles: 500 },
  "audio-joiner": { minFiles: 2, maxFiles: 100 },
  "mute-video": { minFiles: 1, maxFiles: 500 },
  "video-converter": { minFiles: 1, maxFiles: 1 },
  "trim-video": { minFiles: 1, maxFiles: 1 },
  "compress-video": { minFiles: 1, maxFiles: 1 },
  "video-speed-changer": { minFiles: 1, maxFiles: 1 },
} satisfies Record<string, { minFiles: number; maxFiles: number }>;

describe("media runners", () => {
  test("register real host tools with their slugs and file limits", async () => {
    for (const [slug, range] of Object.entries(MEDIA_RUNNERS)) {
      const tool = findHostTool(slug);
      expect(tool, slug).not.toBeNull();
      expect(tool?.slug).toBe(slug);
      expect(RUNNER_SLUGS).toContain(slug);
      expect(hasRunner(slug)).toBe(true);
      const runner = await loadRunner(slug);
      expect(runner).not.toBeNull();
      expect(runner?.slug).toBe(slug);
      expect(runner?.minFiles).toBe(range.minFiles);
      expect(runner?.maxFiles).toBe(range.maxFiles);
    }
  });
});
