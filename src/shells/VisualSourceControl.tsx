'use client';

import { ImageUp, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { isAbortError } from '@/lib/errors';
import { s } from '@/strings/shells/visual';
import { Dropzone, FileName, IconButton, preloadResultBar, useInputLimits } from '@/ui';

export interface VisualSourceConfig {
  accept?: readonly string[];
  required?: boolean;
  title?: string;
  hint?: string;
  decode?: (file: File, options?: { signal?: AbortSignal }) => Promise<ImageBitmap>;
}

export interface VisualSourceControlProps {
  source: VisualSourceConfig;
  accept: readonly string[];
  bitmap: ImageBitmap | null;
  sourceName: string;
  pendingFile: File | null;
  onPendingConsumed: () => void;
  onReady: (ready: boolean) => void;
  onLoaded: (bitmap: ImageBitmap, name: string, warning: string | null) => void;
  onClear: () => void;
  onFailure: (cause: unknown) => void;
}

/** Upload dropzone and loaded-file card for VisualShell tools that take a source image. */
export default function VisualSourceControl(props: VisualSourceControlProps) {
  const { checkFile, warnFile } = useInputLimits();
  const loadAbort = useRef<AbortController | null>(null);
  const reportReady = useEffectEvent(props.onReady);

  useEffect(() => {
    reportReady(true);
    return () => {
      reportReady(false);
      loadAbort.current?.abort();
      loadAbort.current = null;
    };
  }, []);

  async function loadSource(file: File | undefined, fromPending = false) {
    if (!file) return;
    // Decided from the size alone: a file over the tool's limit is never decoded.
    const tooLarge = checkFile(file);
    if (tooLarge) {
      if (fromPending) props.onPendingConsumed();
      props.onFailure(tooLarge);
      return;
    }
    loadAbort.current?.abort();
    const controller = new AbortController();
    loadAbort.current = controller;
    try {
      const decode = props.source.decode ?? (await import('@/lib/files')).decodeImage;
      controller.signal.throwIfAborted();
      const decoded = await decode(file, { signal: controller.signal });
      if (controller.signal.aborted) {
        decoded.close();
        return;
      }
      if (fromPending) props.onPendingConsumed();
      props.onLoaded(decoded, file.name, warnFile(file));
      // An image is in: a result is likely, so the bar that will hold it is fetched now.
      preloadResultBar();
    } catch (error) {
      if (!controller.signal.aborted && !isAbortError(error)) {
        if (fromPending) props.onPendingConsumed();
        props.onFailure(error);
      }
    } finally {
      if (loadAbort.current === controller) loadAbort.current = null;
    }
  }

  const runPending = useEffectEvent((file: File) => {
    void loadSource(file, true);
  });

  useEffect(() => {
    if (props.pendingFile) runPending(props.pendingFile);
  }, [props.pendingFile]);

  if (props.bitmap) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2.5">
        <ImageUp aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
        <div className="min-w-0 flex-1">
          <FileName name={props.sourceName} className="text-sm font-medium text-ink" />
          <p className="font-mono text-xs text-ink-faint tabular">
            {s.pixels(props.bitmap.width, props.bitmap.height)}
          </p>
        </div>
        <IconButton
          label={s.removeImage}
          icon={<X aria-hidden="true" />}
          onClick={() => {
            loadAbort.current?.abort();
            loadAbort.current = null;
            props.onClear();
          }}
        />
      </div>
    );
  }

  return (
    <Dropzone
      accept={props.accept}
      multiple={false}
      compact
      title={props.source.title ?? s.chooseImage}
      hint={props.source.hint}
      onFiles={([file]) => void loadSource(file)}
    />
  );
}
