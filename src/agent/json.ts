import { isRecord } from "@/lib/guards";
import { isJsonValue, type JsonValue } from "@/lib/json-value";

export function parseJson(text: string): JsonValue | null {
  let parsed: JsonValue;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  return isJsonValue(parsed) ? parsed : null;
}

export function jsonText(value: JsonValue): string {
  return JSON.stringify(value) ?? "null";
}

export function isJsonRecord(value: JsonValue | undefined): value is Record<string, JsonValue> {
  return isRecord<Record<string, JsonValue>>(value);
}

export function isJsonArray(value: JsonValue | undefined): value is JsonValue[] {
  return Array.isArray(value);
}

export function jsonProp(value: JsonValue | undefined, key: string): JsonValue | undefined {
  return isJsonRecord(value) ? value[key] : undefined;
}
