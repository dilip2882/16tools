import { fields } from "@/tools/security/password-generator/options";
import { generatePassword } from "@/tools/security/password-generator/logic";

import { defineRunner } from "./define";
import { clampSummary, textFile } from "./helpers";

export default defineRunner(fields, {
  slug: "password-generator",
  minFiles: 0,
  maxFiles: 0,

  async run({ values }) {
    const password = generatePassword(values);
    return {
      outputs: [textFile("passwords.txt", "text/plain", password)],
      summary: clampSummary(password),
    };
  },
});
