import { fields } from "@/tools/data/csv-json-converter/options";
import { convertCsvJson } from "@/tools/data/csv-json-converter/logic";

import { defineRunner } from "./define";
import { clampSummary, readInputText, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "csv-json-converter",
  minFiles: 0,
  maxFiles: 1,

  async run(input) {
    const text = await readInputText(input);
    input.signal.throwIfAborted();
    const { output } = await convertCsvJson(text, input.values);
    const csvToJson = input.values.direction === "csv-to-json";
    return {
      outputs: [
        textFile(
          csvToJson ? "data.json" : "data.csv",
          csvToJson ? "application/json" : "text/csv",
          output,
        ),
      ],
      summary: clampSummary(output),
    };
  },
});
