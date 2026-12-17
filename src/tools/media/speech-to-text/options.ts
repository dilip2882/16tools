import { languageOptions } from "#/engines/speech-to-text";
import { field, type Fields, type FieldValues } from "#/lib/fields";
import { s } from "./strings";

const modelOptions = { english: s.modelEnglish, multilingual: s.modelMultilingual } as const;
const taskOptions = { transcribe: s.taskTranscribe, translate: s.taskTranslate } as const;

export const fields = {
  model: field.segmented(s.model, modelOptions, "english", { help: s.modelHelp }),
  language: field.select(s.language, languageOptions(), "auto", {
    help: s.languageHelp,
    when: (values) => values.model === "multilingual",
  }),
  task: field.segmented(s.task, taskOptions, "transcribe", {
    help: s.taskHelp,
    when: (values) => values.model === "multilingual",
  }),
} satisfies Fields;

export type Options = FieldValues<typeof fields>;
