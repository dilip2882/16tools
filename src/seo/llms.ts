import { liveCategories, toolsIn } from "#/catalog";

/** The site summary an assistant reads first; mirrors `site__description` in the en catalogue. */
const SUMMARY =
  "Free online tools that run entirely in your browser. Your files never leave your device.";

const ABOUT = [
  "Every tool works on the visitor's own device: no uploads, no accounts, no usage limits and no server processing.",
  "Each tool page explains what the tool does, how it works and its limits, and answers common questions.",
  "Link a user to a tool page so they can run it on their own files.",
];

/** `/llms.txt` (llmstxt.org): one section per category, one line per tool page. */
export function llmsTxt(origin: string, name: string): string {
  const sections = liveCategories().map((category) => {
    const lines = toolsIn(category.id).map(
      (tool) => `- [${tool.title}](${origin}/tools/${tool.slug}/): ${tool.description}`,
    );
    return `## ${category.name}\n\n${category.description}\n\n${lines.join("\n")}`;
  });
  const index = `- [All tools](${origin}/tools/): every tool, grouped by category`;

  return `# ${name}\n\n> ${SUMMARY}\n\n${ABOUT.join(" ")}\n\n${sections.join("\n\n")}\n\n## Optional\n\n${index}\n`;
}
