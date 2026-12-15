import { useRouter } from "@tanstack/react-router";
import { Suspense, lazy } from "react";

import { m } from "#/i18n/messages";
import type { Incoming } from "#/lib/file-inbox";
import { give } from "#/lib/file-inbox";
import type { RouteTool } from "#/lib/file-routes";
import { clearIncoming, useIncomingFiles } from "#/lib/use-incoming-files";

// The launcher is its own chunk: dropped, pasted or chosen files load it; the first home load
// does not. It imports no icons, sidebar or shared messages, so the route chunks do not split.
const FileLauncher = lazy(() => import("./file-launcher"));

const RESULT_LIMIT = 10;

export interface LauncherLabels {
  title: string;
  close: string;
  empty: string;
  privacy: string;
}

function titleFor(incoming: Incoming): string {
  const first = incoming.files[0];
  if (incoming.files.length === 1 && first) return m.home__file_title_file({ name: first.name });
  if (incoming.files.length > 1) return m.home__file_title_files({ count: incoming.files.length });
  return m.home__file_title_text();
}

function slugOf(href: string): string {
  return (
    href
      .split("/")
      .filter((part) => part !== "")
      .at(-1) ?? ""
  );
}

/**
 * Listens for files captured by BOOT_SCRIPT, then loads the launcher. Renders nothing until a
 * file arrives, so the prerendered page and its first JS stay unchanged.
 */
export function HomeFileEntry() {
  const incoming = useIncomingFiles();
  const router = useRouter();
  if (!incoming) return null;
  const labels: LauncherLabels = {
    title: titleFor(incoming),
    close: m.home__file_close(),
    empty: m.home__file_empty(),
    privacy: m.home__file_privacy(),
  };
  function choose(tool: RouteTool) {
    if (!incoming) return;
    give(incoming);
    clearIncoming();
    // Keeps the current {-$locale} param.
    void router.navigate({
      to: "/{-$locale}/tools/$slug/",
      params: (previous: Record<string, string | undefined>) => ({
        ...previous,
        slug: slugOf(tool.href),
      }),
    });
  }
  return (
    <Suspense fallback={null}>
      <FileLauncher
        incoming={incoming}
        labels={labels}
        limit={RESULT_LIMIT}
        onChoose={choose}
        onClose={clearIncoming}
      />
    </Suspense>
  );
}
