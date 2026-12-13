import { definePlugin } from "vite-plus/lint/plugins";

import {
  noEffectHooksRule,
  noManualMemoizationRule,
  noNetworkRule,
  noOverzealousDestructuringRule,
  noTypeAssertionRule,
} from "./rules.ts";

/** This repository's own Oxlint rules, registered and scoped in `lint/config.ts`. */
const housePlugin = definePlugin({
  meta: { name: "house" },
  rules: {
    "no-manual-memoization": noManualMemoizationRule,
    "no-type-assertion": noTypeAssertionRule,
    "no-overzealous-destructuring": noOverzealousDestructuringRule,
    "no-network": noNetworkRule,
    "no-effect-hooks": noEffectHooksRule,
  },
});

// Oxlint loads a JS plugin from its module's default export.
export default housePlugin;
