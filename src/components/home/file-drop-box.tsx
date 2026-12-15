import type { ReactNode } from "react";

import { m } from "#/i18n/messages";

// Technical file-kind labels, not UI copy: shown as small mono chips under the drop prompt.
const KINDS = ["PDF", "JPG", "PNG", "HEIC", "MP4", "MP3", "CSV", "JSON", "DOCX", "ZIP", "SVG"];

function DropIcon({ className, children }: { className: string; children: ReactNode }) {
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
      className={className}
    >
      {children}
    </svg>
  );
}

/**
 * The home hero's drop box. Plain prerendered markup: BOOT_SCRIPT handles the drag, the file
 * input's change and paste, then hands the files to the lazy file launcher.
 */
export function FileDropBox() {
  return (
    <div
      data-file-drop=""
      className="flex flex-col items-center gap-3.5 rounded-xl border-[1.5px] border-dashed border-input bg-muted px-6 py-7 text-center transition-colors duration-(--motion-fast) ease-out"
    >
      <span className="grid size-11 place-items-center rounded-xl border border-border bg-background text-foreground">
        <DropIcon className="size-[22px]">
          <path d="M12 3v12" />
          <path d="m7 8 5-5 5 5" />
          <path d="M5 21h14" />
        </DropIcon>
      </span>
      <p className="text-[17px] leading-snug font-semibold tracking-[-0.01em] text-balance text-foreground">
        {m.home__drop_title()}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <label className="inline-flex h-10 cursor-pointer items-center rounded-lg bg-foreground px-4 text-[14px] font-medium text-background hover:opacity-90 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring">
          {m.home__drop_choose()}
          <input type="file" multiple data-file-input="" className="sr-only" />
        </label>
        <button
          type="button"
          data-file-paste=""
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-input bg-background px-3.5 text-[14px] font-medium text-foreground hover:bg-sel"
        >
          <DropIcon className="size-4">
            <rect width="8" height="4" x="8" y="2" rx="1" />
            <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
            <path d="M9 14h6" />
            <path d="M12 11v6" />
          </DropIcon>
          {m.home__drop_paste()}
        </button>
      </div>
      <ul className="flex flex-wrap justify-center gap-1.5 font-mono text-[11.5px] text-muted-foreground">
        {KINDS.map((kind) => (
          <li key={kind} className="rounded-[5px] border border-border bg-background px-1.5 py-px">
            {kind}
          </li>
        ))}
      </ul>
      <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
        <DropIcon className="size-[15px] shrink-0">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </DropIcon>
        {m.home__drop_private()}
      </p>
    </div>
  );
}
