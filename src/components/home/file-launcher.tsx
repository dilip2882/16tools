import { useId, useRef } from "react";

import routes from "#/catalog/file-routes.json";
import type { Incoming } from "#/lib/file-inbox";
import type { RouteTool } from "#/lib/file-routes";
import { rankIncoming } from "#/lib/file-rank";

import type { LauncherLabels } from "./home-file-entry";

export interface FileLauncherProps {
  incoming: Incoming;
  labels: LauncherLabels;
  limit: number;
  onChoose: (tool: RouteTool) => void;
  onClose: () => void;
}

function CloseIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4"
    >
      <path d="M18 6 6 18" />
      <path d="m6 6 12 12" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground"
    >
      <path d="m9 18 6-6-6-6" />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-3.5 shrink-0"
    >
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

/**
 * The dialog shown on the home page once a file or text is given: the tools that open it, ranked.
 * Loaded on demand as its own chunk; choosing a tool hands the files to the page the route opens.
 */
export default function FileLauncher(props: FileLauncherProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const finishedRef = useRef(false);
  const ranked = rankIncoming(props.incoming, routes).slice(0, props.limit);

  function attachDialog(node: HTMLDialogElement | null) {
    dialogRef.current = node;
    if (!node || node.open) return;
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
    node.showModal();
  }

  function restoreFocus() {
    const opener = openerRef.current;
    if (opener?.isConnected) {
      opener.focus();
      return;
    }
    const input = document.querySelector("[data-file-input]");
    if (input instanceof HTMLElement) input.focus();
  }

  function finish() {
    if (finishedRef.current) return;
    finishedRef.current = true;
    restoreFocus();
    props.onClose();
  }

  return (
    <dialog
      ref={attachDialog}
      data-file-launcher=""
      aria-labelledby={headingId}
      onClose={finish}
      className="m-auto max-h-[min(36rem,calc(100dvh-4rem))] w-[min(36rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-background p-0 text-foreground shadow-xl open:flex open:flex-col"
    >
      <header className="flex items-center gap-3 border-b border-border px-4 py-3 sm:px-5">
        <h2
          id={headingId}
          className="min-w-0 flex-1 truncate text-[15px] font-semibold text-foreground sm:text-[16px]"
        >
          {props.labels.title}
        </h2>
        <button
          type="button"
          aria-label={props.labels.close}
          onClick={() => dialogRef.current?.close()}
          className="-mr-1 inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <CloseIcon />
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {ranked.length === 0 ? (
          <p className="px-3 py-8 text-center text-[14px] text-muted-foreground">
            {props.labels.empty}
          </p>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {ranked.map((tool) => (
              <li key={tool.href}>
                <button
                  type="button"
                  onClick={() => props.onChoose(tool)}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14.5px] font-medium text-foreground">
                      {tool.title}
                    </span>
                    <span className="block truncate text-[13px] text-muted-foreground">
                      {tool.action}
                    </span>
                  </span>
                  <ArrowIcon />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <footer className="flex items-center gap-1.5 border-t border-border bg-muted px-4 py-2.5 text-[12.5px] text-muted-foreground sm:px-5">
        <LockIcon />
        <p>{props.labels.privacy}</p>
      </footer>
    </dialog>
  );
}
