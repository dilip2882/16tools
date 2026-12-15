'use client';

import { FileText, RotateCcw } from 'lucide-react';
import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { selectSource } from '@/engines/pdf-pages';
import { Button } from '@/ui/Button';
import { Dropzone } from '@/ui/Dropzone';
import { useStoredState } from '@/ui/hooks';
import type { PageDesk } from './desk';
import { PageGrid, type GridSize, type PageFeatures } from './PageGrid';
import { ActionBar, SelectionBar } from './PageToolbar';
import { s } from '@/strings/ui/pdf-pages';

export interface PageWorkspaceProps {
  desk: PageDesk;
  features: PageFeatures;
  announce: (message: string) => void;
  /** Takes more files, after the limits have had their say. */
  onFiles: (files: File[]) => void;
  /** The file types the tool declares. */
  accept?: readonly string[];
  /** Called when the person starts over, after the desk has been emptied. */
  onReset: () => void;
  /** Messages about files: turned away, still opening, protected. */
  notices: ReactNode;
  children?: ReactNode;
}

/**
 * Everything a desk shows once it has pages: the files, the bars, the grid
 * and the tool's way out. It is the heavy half of the area, so `PageDesk`
 * loads it when the first file arrives, not with the page.
 */
export default function PageWorkspace(props: PageWorkspaceProps) {
  const [size, setSize] = useStoredState<GridSize>('ui/pdf-pages:size', 'md');
  const [hideRemoved, setHideRemoved] = useState(false);
  const many = props.features.manyFiles === true;
  const mark = props.features.tap === 'mark';

  /*
   * Undo and redo answer wherever the keys land, not only inside the desk:
   * Safari does not move the focus to a button that is clicked, so after a
   * click on "Delete" the keys go to the page itself. A text field keeps its
   * own undo, and so does anything outside the desk that has the focus.
   */
  const root = useRef<HTMLDivElement>(null);
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    // Inside the desk, or on something the desk is inside of: the page body, or the
    // main region, which is where Safari leaves the focus after a click on a button.
    const surface = root.current;
    if (target && surface && !surface.contains(target) && !target.contains(surface)) return;
    if (document.querySelector('dialog[open]')) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey && props.desk.canUndo) {
      event.preventDefault();
      props.desk.undo();
      props.announce(s.undone);
    } else if (((key === 'z' && event.shiftKey) || key === 'y') && props.desk.canRedo) {
      event.preventDefault();
      props.desk.redo();
      props.announce(s.redone);
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent): void => onKey(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div ref={root} className="flex flex-col gap-4" data-page-desk>
      <div className="flex flex-wrap items-center gap-2">
        <ul aria-label={s.filesGroup} className="flex min-w-0 flex-1 flex-wrap gap-2">
          {props.desk.sources.map((source) => {
            const hueStyle: CSSProperties & { '--hue'?: number } = { '--hue': source.hue };
            return (
            <li key={source.id} className="min-w-0">
              <button
                type="button"
                disabled={mark}
                title={mark ? undefined : s.selectFile(source.name)}
                onClick={() => {
                  // Copies, deletions and hidden pages make this differ from the file's page count.
                  const next = selectSource(props.desk.list, source.id, hideRemoved ? 'live' : 'all');
                  props.desk.apply(() => next);
                  props.announce(s.selectedCount(next.selected.size));
                }}
                className="flex h-9 max-w-full items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink enabled:hover:bg-sunken disabled:cursor-default pointer-coarse:h-11"
              >
                {many ? (
                  <span
                    aria-hidden="true"
                    className="cat-tint flex size-5 shrink-0 items-center justify-center rounded-xs font-mono text-2xs font-semibold"
                    style={hueStyle}
                  >
                    {source.letter}
                  </span>
                ) : (
                  <FileText aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
                )}
                <span className="truncate">{s.fileChip(source.name, source.pageCount)}</span>
              </button>
            </li>
            );
          })}
        </ul>
        <Button
          variant="ghost"
          icon={<RotateCcw aria-hidden="true" />}
          onClick={() => {
            props.desk.reset();
            props.onReset();
          }}
          className="pointer-coarse:h-11"
        >
          {s.startOver}
        </Button>
      </div>
      {many ? (
        <Dropzone accept={props.accept} multiple onFiles={props.onFiles} title={s.addAnother} compact />
      ) : null}
      {props.notices}
      <SelectionBar
        desk={props.desk}
        features={props.features}
        hideRemoved={hideRemoved}
        announce={props.announce}
        size={size}
        onSize={setSize}
        onHideRemoved={setHideRemoved}
      />
      <div className="flex flex-col rounded-lg border border-line bg-sunken">
        <ActionBar desk={props.desk} features={props.features} hideRemoved={hideRemoved} announce={props.announce} />
        <PageGrid
          desk={props.desk}
          features={props.features}
          size={size}
          hideRemoved={hideRemoved}
          announce={props.announce}
        />
      </div>
      {props.children}
    </div>
  );
}
