import {
  coerceValue,
  type Field,
  type Fields,
  type FieldValue,
  type FieldValues,
  startingValues,
} from "@/lib/fields";
import { isBoolean, isNumber, isString } from "@/lib/guards";
import type { JsonValue } from "@/lib/json-value";
import { fieldValueProblem } from "@/lib/tool";

/** One option field as a flat JSON Schema property. */
export interface SchemaProperty {
  type: "boolean" | "number" | "string";
  description: string;
  default: FieldValue;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  multipleOf?: number;
  maxLength?: number;
  pattern?: string;
}

/** Flat argument schema for a host tool: every option is a named property with a default. */
export interface FlatJsonSchema {
  type: "object";
  properties: Record<string, SchemaProperty>;
  additionalProperties: false;
}

export type ParsedToolArguments<F extends Fields> =
  | { values: FieldValues<F> }
  | { problems: string[] };

const COLOR_PATTERN = "^#[0-9a-fA-F]{6}$";

function sentence(text: string): string {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function describeField(definition: Field): string {
  const parts: string[] = [definition.label];
  if (definition.kind === "number" && definition.unit) parts.push(`Unit: ${definition.unit}`);
  if (definition.kind === "select") {
    const choices = definition.options
      .map((option) => `${option.value} = ${option.label}`)
      .join("; ");
    if (choices) parts.push(`Choices: ${choices}`);
  }
  if (definition.help) parts.push(definition.help);
  if (definition.when) parts.push("Only applies when the other option settings call for it.");
  return parts.map(sentence).join(" ");
}

function fieldProperty(definition: Field): SchemaProperty {
  const description = describeField(definition);
  switch (definition.kind) {
    case "toggle":
      return { type: "boolean", description, default: definition.default };
    case "select":
      return {
        type: "string",
        description,
        default: definition.default,
        enum: definition.options.map((option) => option.value),
      };
    case "number": {
      const property: SchemaProperty = {
        type: "number",
        description,
        default: definition.default,
      };
      if (definition.min !== undefined) property.minimum = definition.min;
      if (definition.max !== undefined) property.maximum = definition.max;
      if (definition.step !== undefined) property.multipleOf = definition.step;
      return property;
    }
    case "text": {
      const property: SchemaProperty = { type: "string", description, default: definition.default };
      if (definition.maxLength !== undefined) property.maxLength = definition.maxLength;
      return property;
    }
    case "color":
      return {
        type: "string",
        description,
        default: definition.default,
        pattern: COLOR_PATTERN,
      };
  }
}

/** Turns a tool's declarative option fields into one flat JSON Schema object. */
export function fieldsToJsonSchema(fields: Fields): FlatJsonSchema {
  const properties: Record<string, SchemaProperty> = {};
  for (const [key, definition] of Object.entries(fields)) {
    properties[key] = fieldProperty(definition);
  }
  return { type: "object", properties, additionalProperties: false };
}

function showJson(value: JsonValue): string {
  return JSON.stringify(value) ?? "null";
}

function toBoolean(raw: JsonValue): boolean | undefined {
  if (isBoolean(raw)) return raw;
  if (raw === "1" || raw === "true") return true;
  if (raw === "0" || raw === "false") return false;
  return undefined;
}

function readScalar(
  definition: Field,
  key: string,
  raw: JsonValue,
): { value: FieldValue } | { problem: string } {
  switch (definition.kind) {
    case "toggle": {
      const flag = toBoolean(raw);
      return flag === undefined
        ? { problem: `Option "${key}" must be true or false (got ${showJson(raw)}).` }
        : { value: flag };
    }
    case "number": {
      const numeric = isNumber(raw) ? raw : isString(raw) ? Number.parseFloat(raw) : Number.NaN;
      if (!Number.isFinite(numeric)) {
        return { problem: `Option "${key}" must be a number (got ${showJson(raw)}).` };
      }
      const problem = fieldValueProblem(definition, numeric);
      return problem
        ? { problem: `Option "${key}" ${problem} (got ${showJson(raw)}).` }
        : { value: numeric };
    }
    case "select": {
      if (!isString(raw)) {
        return { problem: `Option "${key}" must be a string (got ${showJson(raw)}).` };
      }
      const problem = fieldValueProblem(definition, raw);
      return problem
        ? { problem: `Option "${key}" ${problem} (got ${showJson(raw)}).` }
        : { value: raw };
    }
    case "text": {
      if (!isString(raw)) {
        return { problem: `Option "${key}" must be text (got ${showJson(raw)}).` };
      }
      const problem = fieldValueProblem(definition, raw);
      return problem ? { problem: `Option "${key}" ${problem}.` } : { value: raw };
    }
    case "color": {
      if (!isString(raw)) {
        return { problem: `Option "${key}" must be a color written as #rrggbb.` };
      }
      const problem = fieldValueProblem(definition, raw);
      return problem
        ? { problem: `Option "${key}" ${problem} (got ${showJson(raw)}).` }
        : { value: coerceValue(definition, raw) };
    }
  }
}

/**
 * Validates and coerces a model's JSON arguments against a tool's option fields. Unknown keys,
 * wrong types, bad choices and out-of-range numbers become model-readable problems; omitted
 * options take their defaults.
 */
export function parseToolArguments<F extends Fields>(
  fields: F,
  args: Record<string, JsonValue>,
): ParsedToolArguments<F> {
  const accepted: Record<string, FieldValue> = {};
  const problems: string[] = [];
  const keys = Object.keys(fields);
  for (const [key, raw] of Object.entries(args)) {
    const definition = fields[key];
    if (!definition || !Object.hasOwn(fields, key)) {
      problems.push(
        keys.length > 0
          ? `Unknown option "${key}". Valid options: ${keys.join(", ")}.`
          : `Unknown option "${key}". This tool takes no options.`,
      );
      continue;
    }
    const result = readScalar(definition, key, raw);
    if ("problem" in result) problems.push(result.problem);
    else accepted[key] = result.value;
  }
  if (problems.length > 0) return { problems };
  return { values: startingValues(fields, accepted) };
}
