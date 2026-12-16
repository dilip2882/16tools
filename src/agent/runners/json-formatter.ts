import { fields } from "@/tools/code/json-formatter/options";
import { formatJson } from "@/tools/code/json-formatter/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "json-formatter",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const { output } = formatJson(text, input.values);
    const name = input.values.indent === "min" ? "minified.json" : "formatted.json";
    return {
      outputs: [textFile(name, "application/json", output)],
      summary: clampSummary(output),
    };
  },
});
