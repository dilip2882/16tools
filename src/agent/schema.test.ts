import { describe, expect, test } from "vite-plus/test";

import { field, type Fields, type FieldValues } from "@/lib/fields";
import { fields as compressFields } from "@/tools/pdf/compress-pdf/options";
import { fields as dummyFields } from "@/tools/files/dummy-file-generator/options";
import { fields as wordFields } from "@/tools/text/word-counter/options";

import { fieldsToJsonSchema, parseToolArguments } from "./schema";

const stylingFields = {
  ink: field.color("Ink", "#112233", { help: "Colour of the stroke." }),
} satisfies Fields;

describe("fieldsToJsonSchema", () => {
  test("compress-pdf schema snapshot", () => {
    expect(fieldsToJsonSchema(compressFields)).toMatchInlineSnapshot(`
      {
        "additionalProperties": false,
        "properties": {
          "dpi": {
            "default": 150,
            "description": "Resolution. Unit: DPI. Pixels per inch kept at the size each image is drawn on the page. Only applies when the other option settings call for it.",
            "maximum": 300,
            "minimum": 50,
            "multipleOf": 10,
            "type": "number",
          },
          "level": {
            "default": "balanced",
            "description": "Compression. Choices: lossless = Lossless: structure only; light = Light: images at 200 DPI; balanced = Balanced: images at 150 DPI; strong = Strong: images at 100 DPI; custom = Custom. Only applies when the other option settings call for it.",
            "enum": [
              "lossless",
              "light",
              "balanced",
              "strong",
              "custom",
            ],
            "type": "string",
          },
          "mergeDuplicates": {
            "default": true,
            "description": "Store identical data once. Repeated fonts, images and page content are kept as a single copy. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
          "method": {
            "default": "optimize",
            "description": "Method. Choices: optimize = Optimize; flatten = Flatten pages.",
            "enum": [
              "optimize",
              "flatten",
            ],
            "type": "string",
          },
          "quality": {
            "default": 70,
            "description": "JPEG quality. Unit: %. Only applies when the other option settings call for it.",
            "maximum": 95,
            "minimum": 10,
            "multipleOf": 1,
            "type": "number",
          },
          "removeAttachments": {
            "default": false,
            "description": "Remove attached files. Files attached to the PDF are deleted along with their icons. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
          "removeJavaScript": {
            "default": false,
            "description": "Remove JavaScript. Form calculations, validation and scripted buttons stop working. Plain links keep working. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
          "removeMetadata": {
            "default": false,
            "description": "Remove document metadata. Title, author, subject, keywords, dates and XMP data are deleted. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
          "removePrivateData": {
            "default": false,
            "description": "Remove editing data. Private data some programs (such as Illustrator) keep for re-editing is deleted. Pages look the same. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
          "removeThumbnails": {
            "default": true,
            "description": "Remove page thumbnails. Readers draw their own, so nothing visible changes. Only applies when the other option settings call for it.",
            "type": "boolean",
          },
        },
        "type": "object",
      }
    `);
  });

  test("dummy-file-generator schema snapshot", () => {
    expect(fieldsToJsonSchema(dummyFields)).toMatchInlineSnapshot(`
      {
        "additionalProperties": false,
        "properties": {
          "amount": {
            "default": 10,
            "description": "Size.",
            "minimum": 0,
            "type": "number",
          },
          "fill": {
            "default": "zeros",
            "description": "Fill with. Choices: zeros = Zeros; random = Random bytes; text = Repeated text.",
            "enum": [
              "zeros",
              "random",
              "text",
            ],
            "type": "string",
          },
          "name": {
            "default": "",
            "description": "File name.",
            "maxLength": 200,
            "type": "string",
          },
          "pattern": {
            "default": "The quick brown fox jumps over the lazy dog.
      ",
            "description": "Text to repeat. Written as UTF-8 and repeated until the size is reached; the last copy may be cut. Only applies when the other option settings call for it.",
            "maxLength": 4096,
            "type": "string",
          },
          "unit": {
            "default": "MiB",
            "description": "Unit. Choices: B = bytes; KB = KB (1,000 bytes); KiB = KiB (1,024 bytes); MB = MB (1,000,000 bytes); MiB = MiB (1,048,576 bytes); GB = GB (10⁹ bytes); GiB = GiB (2³⁰ bytes).",
            "enum": [
              "B",
              "KB",
              "KiB",
              "MB",
              "MiB",
              "GB",
              "GiB",
            ],
            "type": "string",
          },
        },
        "type": "object",
      }
    `);
  });

  test("word-counter schema snapshot", () => {
    expect(fieldsToJsonSchema(wordFields)).toMatchInlineSnapshot(`
      {
        "additionalProperties": false,
        "properties": {
          "includeCommon": {
            "default": false,
            "description": "Include common words in the frequency table.",
            "type": "boolean",
          },
        },
        "type": "object",
      }
    `);
  });

  test("colour fields carry the hex pattern and default", () => {
    const ink = fieldsToJsonSchema(stylingFields).properties.ink;
    expect(ink).toEqual({
      type: "string",
      description: "Ink. Colour of the stroke.",
      default: "#112233",
      pattern: "^#[0-9a-fA-F]{6}$",
    });
  });

  test("a conditional field stays in the schema and says when it applies", () => {
    const level = fieldsToJsonSchema(compressFields).properties.level;
    expect(level?.description).toContain(
      "Only applies when the other option settings call for it.",
    );
  });
});

describe("parseToolArguments", () => {
  test("returns defaults with valid arguments applied", () => {
    const result = parseToolArguments(compressFields, { method: "flatten", dpi: 200 });
    const expected: FieldValues<typeof compressFields> = {
      method: "flatten",
      level: "balanced",
      dpi: 200,
      quality: 70,
      removeThumbnails: true,
      mergeDuplicates: true,
      removeMetadata: false,
      removePrivateData: false,
      removeAttachments: false,
      removeJavaScript: false,
    };
    expect(result).toEqual({ values: expected });
  });

  test("coerces string numbers, string booleans and uppercase colours", () => {
    const result = parseToolArguments(compressFields, { dpi: "200", removeMetadata: "true" });
    expect(result).toEqual({
      values: expect.objectContaining({ dpi: 200, removeMetadata: true }),
    });
    const colour = parseToolArguments(stylingFields, { ink: "#AABBCC" });
    expect(colour).toEqual({ values: { ink: "#aabbcc" } });
  });

  test("rejects an unknown option with the valid names", () => {
    const result = parseToolArguments(compressFields, { nope: true });
    expect(result).toEqual({
      problems: [
        `Unknown option "nope". Valid options: ${Object.keys(compressFields).join(", ")}.`,
      ],
    });
  });

  test("rejects out-of-range and invalid choice values", () => {
    expect(parseToolArguments(compressFields, { dpi: 999 })).toEqual({
      problems: ['Option "dpi" must be at most 300 (got 999).'],
    });
    expect(parseToolArguments(compressFields, { level: "bogus" })).toEqual({
      problems: [
        'Option "level" must be one of: lossless, light, balanced, strong, custom (got "bogus").',
      ],
    });
  });

  test("rejects a tool with no options being given one", () => {
    const empty: Fields = {};
    expect(parseToolArguments(empty, { anything: 1 })).toEqual({
      problems: ['Unknown option "anything". This tool takes no options.'],
    });
  });
});
