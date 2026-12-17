import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cx } from "#/lib/cx";
import { IconButton, Pane } from "#/ui";
import { historyEntries, type History } from "./logic";
import { s } from "./strings";

export interface HistoryPanelProps {
  history: History;
  onJump: (index: number) => void;
}

export function HistoryPanel(props: HistoryPanelProps) {
  const [open, setOpen] = useState(true);
  const entries = historyEntries(props.history).toReversed();
  return (
    <Pane
      title={s.historyTitle}
      className="min-h-0 shrink-0 rounded-none! border-x-0! border-t-0! shadow-none!"
      flush
      bodyClassName="max-h-24 overflow-y-auto"
      actions={
        <IconButton
          label={open ? s.historyCollapse : s.historyExpand}
          icon={open ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
          aria-expanded={open}
          onClick={() => setOpen((before) => !before)}
        />
      }
    >
      {open ? (
        <ol className="flex flex-col gap-0.5 p-2">
          {entries.map((entry) => (
            <li key={entry.index}>
              <button
                type="button"
                aria-current={entry.current ? "step" : undefined}
                onClick={() => props.onJump(entry.index)}
                className={cx(
                  "flex min-h-8 w-full items-center rounded-md px-2 py-1 text-left text-[13px] hover:bg-sunken max-sm:min-h-11 pointer-coarse:min-h-11",
                  entry.current
                    ? "bg-accent-soft font-medium text-accent-text"
                    : entry.future
                      ? "text-ink-faint"
                      : "text-ink-soft",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
              </button>
            </li>
          ))}
        </ol>
      ) : null}
    </Pane>
  );
}
