import type { ComponentType } from "react";

import type { ToolMeta } from "#/lib/tool";

import type { CategoryLoaders } from "./index";

export const loaders: CategoryLoaders = {
  tools: import.meta.glob<{ default: ComponentType }>("/src/tools/social/*/Tool.tsx"),
  metas: import.meta.glob<ToolMeta>("/src/tools/social/*/meta.ts", { import: "default" }),
};
