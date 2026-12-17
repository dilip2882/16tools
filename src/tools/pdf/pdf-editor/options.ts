import { field, type Fields } from "#/lib/fields";
import { COMMAND_REFERENCE } from "./commands";
import { s } from "./strings";

export const fields = {
  operations: field.text(s.operationsLabel, "[]", {
    multiline: true,
    mono: true,
    help: s.operationsHelp(COMMAND_REFERENCE),
  }),
} satisfies Fields;
