import type { Fields } from "@/lib/fields";

/**
 * Every tool's `options.ts`, mapped lazily. Only the chat chunk imports this map, so tool
 * pages and the shared route chunks gain nothing from the agent schema loader.
 */
const OPTION_FIELDS = import.meta.glob<Fields>("/src/tools/*/*/options.ts", { import: "fields" });

/** Loads the option fields of tool `category/slug`, or undefined when it has no options.ts. */
export async function loadToolFields(id: string): Promise<Fields | undefined> {
  const load = OPTION_FIELDS[`/src/tools/${id}/options.ts`];
  return load ? await load() : undefined;
}
