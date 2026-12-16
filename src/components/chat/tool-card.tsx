import type { FileHandle, FileShelf } from "#/agent/files";
import type { AgentToolTarget } from "#/agent/loop";
import { m } from "#/i18n/messages";

export type ToolEntryStatus = "running" | "done" | "error" | "opened" | "stopped";

export interface ToolEntry {
  kind: "tool";
  id: string;
  name: string;
  title: string;
  argsSummary: string;
  status: ToolEntryStatus;
  summary?: string;
  error?: string;
  outputs?: FileHandle[];
  target?: AgentToolTarget;
  fileIds?: string[];
  progress?: number;
  progressLabel?: string;
}

export interface ToolStepCardProps {
  item: ToolEntry;
  shelf: FileShelf;
  onOpenTool: (item: ToolEntry) => void;
}

const CHECK_PATH = "m5 12 4 4 10-10";
const CROSS_PATH = "M18 6 6 18M6 6l12 12";
const MINUS_PATH = "M5 12h14";
const DOWNLOAD_PATH = "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3";

function Glyph({ className, d, width = 1.75 }: { className: string; d: string; width?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d={d} />
    </svg>
  );
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function CardProgress({ value, label }: { value?: number; label: string }) {
  const clamped = value === undefined ? undefined : Math.min(1, Math.max(0, value));
  const percent = clamped === undefined ? undefined : Math.round(clamped * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
    >
      {percent === undefined ? (
        <div className="h-full w-1/2 animate-pulse rounded-full bg-primary" />
      ) : (
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-(--motion-base)"
          style={{ width: `${percent}%` }}
        />
      )}
    </div>
  );
}

function statusLabel(status: ToolEntryStatus): string {
  switch (status) {
    case "running":
      return m.chat__tool_running();
    case "done":
      return m.chat__tool_done();
    case "error":
      return m.chat__tool_failed();
    case "opened":
      return m.chat__tool_opened();
    case "stopped":
      return m.chat__tool_stopped();
  }
}

function StatusMark({ status }: { status: ToolEntryStatus }) {
  if (status === "running") {
    return (
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent-text">
        <span
          aria-hidden="true"
          className="inline-block size-3.5 animate-spin rounded-full border-2 border-line-strong border-t-accent-text"
        />
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-danger-soft text-danger">
        <Glyph className="size-3" d={CROSS_PATH} width={2.5} />
      </span>
    );
  }
  if (status === "stopped") {
    return (
      <span className="grid size-5 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Glyph className="size-3" d={MINUS_PATH} width={2.5} />
      </span>
    );
  }
  return (
    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
      <Glyph className="size-3" d={CHECK_PATH} width={2.5} />
    </span>
  );
}

export function ToolStepCard({ item, shelf, onOpenTool }: ToolStepCardProps) {
  const openTarget = item.target;
  const showOpen =
    item.name === "open_tool" && openTarget !== undefined && item.status === "opened";
  const summaryText =
    item.status === "error"
      ? undefined
      : (item.summary ?? (item.status === "stopped" ? m.chat__stopped() : undefined));

  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-background px-3.5 py-3">
      <StatusMark status={item.status} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-[14.5px] font-semibold text-foreground">{item.title}</span>
          <span className="sr-only">{statusLabel(item.status)}</span>
          {item.argsSummary.length > 0 ? (
            <span className="min-w-0 font-mono text-[12px] text-muted-foreground [overflow-wrap:anywhere]">
              {item.argsSummary}
            </span>
          ) : null}
        </div>

        {item.status === "running" ? (
          <div className="mt-2">
            <CardProgress
              value={item.progress}
              label={m.chat__tool_progress({ title: item.title })}
            />
            {item.progressLabel ? (
              <p className="mt-1 text-[12px] text-muted-foreground">{item.progressLabel}</p>
            ) : null}
          </div>
        ) : null}

        {item.status === "error" ? (
          <p role="alert" className="mt-1 text-[13px] text-danger [overflow-wrap:anywhere]">
            {item.error ?? item.summary ?? m.chat__tool_failed()}
          </p>
        ) : null}
        {summaryText ? (
          <p className="mt-1 text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
            {summaryText}
          </p>
        ) : null}

        {item.outputs && item.outputs.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {item.outputs.map((handle) => {
              const stored = shelf.get(handle.id);
              if (!stored) return null;
              return (
                <button
                  key={handle.id}
                  type="button"
                  aria-label={m.chat__download_file({ name: handle.name })}
                  onClick={() => saveBlob(stored.blob, handle.name)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[13px] font-medium text-foreground hover:bg-muted max-sm:min-h-11 pointer-coarse:min-h-11"
                >
                  <Glyph className="size-3.5" d={DOWNLOAD_PATH} />
                  {m.chat__download()}
                </button>
              );
            })}
          </div>
        ) : null}

        {showOpen && openTarget ? (
          <a
            href={`/tools/${openTarget.slug}/`}
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              ) {
                return;
              }
              event.preventDefault();
              onOpenTool(item);
            }}
            className="mt-2 inline-flex text-[13px] font-medium text-primary hover:underline"
          >
            {m.chat__open_tool({ name: item.title })}
          </a>
        ) : null}
      </div>
    </div>
  );
}
