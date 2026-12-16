import { fields } from "@/tools/code/base64/options";
import { convertBase64 } from "@/tools/code/base64/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "base64",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const { output } = convertBase64(text, input.values);
    const name = input.values.mode === "encode" ? "encoded.txt" : "decoded.txt";
    return {
      outputs: [textFile(name, "text/plain", output)],
      summary: clampSummary(output),
    };
  },
});
