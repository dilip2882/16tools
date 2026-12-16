import { fields } from "@/tools/code/uuid-generator/options";
import { generateUuid } from "@/tools/code/uuid-generator/logic";

import { defineRunner } from "./define";
import { clampSummary, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "uuid-generator",
  minFiles: 0,
  maxFiles: 0,

  async run({ values }) {
    const id = generateUuid(values);
    return {
      outputs: [textFile("uuids.txt", "text/plain", id)],
      summary: clampSummary(id),
    };
  },
});
