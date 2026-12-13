import { liveCategories, toolsIn, type LiveCategory, type ToolEntry } from "#/catalog";
import kitCopy from "#/catalog/kit-copy.json" with { type: "json" };
import type { ToolCopy } from "#/catalog/types";

/** The site summary an assistant reads first; mirrors `site__description` in the en catalogue. */
const SUMMARY =
  "Free online tools that run entirely in your browser. Your files never leave your device.";

const ABOUT = [
  "Every tool works on the visitor's own device: no uploads, no accounts, no usage limits and no server processing.",
  "Each tool page explains what the tool does, how it works and its limits, and answers common questions.",
  "Link a user to a tool page so they can run it on their own files.",
];

const COPIES = new Map<string, ToolCopy>(Object.entries(kitCopy));

/** The per-tool copy from the generated `kit-copy.json`, keyed by slug. */
function copyFor(slug: string): ToolCopy {
  const copy = COPIES.get(slug);
  if (!copy) throw new Error(`kit-copy.json has no copy for tool "${slug}"`);
  return copy;
}

/** The intro's paragraphs, so a multi-paragraph intro stays multi-paragraph in Markdown. */
function paragraphs(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .join("\n\n");
}

/** The sections every tool's copy renders as: Description, Intro, How it works, Limits, FAQ. */
function toolCopySections(copy: ToolCopy): string {
  const blocks = [
    `## Description\n\n${copy.description}`,
    `## Intro\n\n${paragraphs(copy.intro)}`,
    `## How it works\n\n${copy.howItWorks.map((step) => `- ${step}`).join("\n")}`,
  ];
  if (copy.limits) {
    blocks.push(
      `## Limits\n\n${Object.entries(copy.limits)
        .map(([key, value]) => `- ${key}: ${value}`)
        .join("\n")}`,
    );
  }
  blocks.push(`## FAQ\n\n${copy.faq.map((item) => `### ${item.q}\n\n${item.a}`).join("\n\n")}`);
  return blocks.join("\n\n");
}

/** One tool's full copy in `/llms-full.txt`: a `### title` heading, then its sections. */
function toolCopySection(tool: ToolEntry): string {
  return `### ${tool.title}\n\n${toolCopySections(copyFor(tool.slug))}`;
}

/** The `- [title](url): description` lines for a category's tools. */
function toolLines(category: LiveCategory, origin: string): string[] {
  return toolsIn(category.id).map(
    (tool) => `- [${tool.title}](${origin}/tools/${tool.slug}/): ${tool.description}`,
  );
}

/** A category block: the heading, the category description and the tool list. */
function categoryBlock(category: LiveCategory, origin: string): string {
  return `## ${category.name}\n\n${category.description}\n\n${toolLines(category, origin).join("\n")}`;
}

/** The lead of every llms file: the site name, the summary and the about. */
function lead(name: string): string {
  return `# ${name}\n\n> ${SUMMARY}\n\n${ABOUT.join(" ")}\n\n`;
}

/** The Optional lines every llms file ends with. */
function optionalLines(origin: string): string[] {
  return [
    `- [All tools](${origin}/tools/): every tool, grouped by category`,
    `- [llms-full.txt](${origin}/llms-full.txt): every tool's full copy, in Markdown, grouped by category`,
  ];
}

/** `/llms.txt` (llmstxt.org): one section per category, one line per tool page. */
export function llmsTxt(origin: string, name: string): string {
  const sections = liveCategories().map((category) => categoryBlock(category, origin));

  return `${lead(name)}${sections.join("\n\n")}\n\n## Optional\n\n${optionalLines(origin).join("\n")}\n`;
}

/** `/llms-full.txt`: llms.txt plus every tool's full copy, grouped by category. */
export function llmsFullTxt(origin: string, name: string): string {
  const sections = liveCategories().map((category) => {
    const list = categoryBlock(category, origin);
    const copies = toolsIn(category.id).map((tool) => toolCopySection(tool));
    return [list, copies.join("\n\n")].join("\n\n");
  });

  return `${lead(name)}${sections.join("\n\n")}\n\n## Optional\n\n${optionalLines(origin).join("\n")}\n`;
}

/** `/tools/<slug>/index.md`: the title, the canonical URL line, then the tool's copy sections. */
export function toolMarkdown(origin: string, tool: ToolEntry): string {
  return `# ${tool.title}\n\nCanonical URL: ${origin}/tools/${tool.slug}/\n\n${toolCopySections(copyFor(tool.slug))}\n`;
}
