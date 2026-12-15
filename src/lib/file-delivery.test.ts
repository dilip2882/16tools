import { expect, test } from "vite-plus/test";

import { deliverIncoming } from "./file-delivery";
import { registerFileTarget, registerTextTarget } from "./file-targets";

test("delivery gives files to the tool's file target", async () => {
  const received: File[][] = [];
  const file = new File(["x"], "photo.png", { type: "image/png" });
  const stop = registerFileTarget({
    toolId: "test/delivery-file",
    accept: [],
    multiple: true,
    paste: true,
    takeFiles: (files) => received.push(files),
  });
  try {
    await deliverIncoming("test/delivery-file", { files: [file], text: "" });
  } finally {
    stop();
  }
  expect(received).toEqual([[file]]);
});

test("delivery gives pasted text to the tool's text target", async () => {
  const texts: string[] = [];
  const stop = registerTextTarget({
    toolId: "test/delivery-text",
    takeText: (text) => texts.push(text),
  });
  try {
    await deliverIncoming("test/delivery-text", { files: [], text: '{"a":1}' });
  } finally {
    stop();
  }
  expect(texts).toEqual(['{"a":1}']);
});

test("delivery waits for a target that registers after the route changes", async () => {
  const received: File[][] = [];
  const file = new File(["x"], "report.pdf", { type: "application/pdf" });
  let stop: (() => void) | undefined;
  const timer = setTimeout(() => {
    stop = registerFileTarget({
      toolId: "test/delivery-late",
      accept: [],
      multiple: true,
      paste: true,
      takeFiles: (files) => received.push(files),
    });
  }, 20);
  try {
    await deliverIncoming("test/delivery-late", { files: [file], text: "" });
  } finally {
    clearTimeout(timer);
    stop?.();
  }
  expect(received).toEqual([[file]]);
});
