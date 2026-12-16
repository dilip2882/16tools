import { readoutText } from "@/lib/summary";
import { fields } from "@/tools/text/word-counter/options";
import { wordCounterReadout } from "@/tools/text/word-counter/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "word-counter",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const report = readoutText(wordCounterReadout(text, input.values));
    return {
      outputs: [textFile("word-counter-report.txt", "text/plain", report)],
      summary: clampSummary(report),
    };
  },
});
