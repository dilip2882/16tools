import { fields } from "@/tools/text/markdown-to-html/options";
import { convertMarkdown } from "@/tools/text/markdown-to-html/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "markdown-to-html",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const { output } = await convertMarkdown(text, input.values, input.signal);
    const name = input.values.output === "document" ? "document.html" : "fragment.html";
    return {
      outputs: [textFile(name, "text/html", output)],
      summary: clampSummary(output),
    };
  },
});
