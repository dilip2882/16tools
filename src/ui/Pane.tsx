import type { ReactNode } from 'react';
import { cx } from '@/lib/cx';

export interface PaneProps {
  /** Short title in the pane's header bar. Also its accessible name. */
  title: string;
  /** Buttons on the right of the header. */
  actions?: ReactNode;
  /** Status line under the body: counts, sizes, hints. */
  footer?: ReactNode;
  /** Remove body padding so a textarea, table or canvas can sit edge to edge. */
  flush?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * The basic container of a tool: a bordered surface with a compact header bar
 * and an optional status line, like a panel in an editor.
 */
export function Pane(props: PaneProps) {
  return (
    <section
      aria-label={props.title}
      className={cx(
        'flex min-w-0 flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-lift',
        props.className,
      )}
    >
      <header className="flex min-h-10 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 border-b border-line bg-sunken/60 py-1 pr-1.5 pl-3">
        <h3 className="label-caps min-w-0 truncate">{props.title}</h3>
        {props.actions ? <div className="ml-auto flex flex-wrap items-center justify-end gap-0.5">{props.actions}</div> : null}
      </header>
      <div className={cx('min-h-0 flex-1', !props.flush && 'p-4', props.bodyClassName)}>{props.children}</div>
      {props.footer ? (
        <footer className="flex min-h-8 flex-wrap items-center gap-x-4 gap-y-1 border-t border-line px-3 py-1.5 font-mono text-2xs text-ink-faint tabular">
          {props.footer}
        </footer>
      ) : null}
    </section>
  );
}

/** A plain bordered surface for grouping controls. */
export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cx('rounded-lg border border-line bg-surface p-4 shadow-lift', className)}>
      {children}
    </div>
  );
}

/**
 * The outer wrapper every shell uses. Gives tools consistent vertical rhythm, and on wide screens
 * grows to the tool page's workspace height so a shell's panes can stretch to fill it.
 */
export function ToolLayout({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div data-tool-layout="" className={cx('flex flex-col gap-4 lg:flex-1', className)}>
      {children}
    </div>
  );
}
