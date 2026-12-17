'use client';

import { Sparkles } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { ToolError } from '@/lib/errors';
import {
  Button,
  Dropzone,
  EmptyState,
  ErrorNotice,
  ProgressBar,
  Spinner,
  useInputLimits,
  useToolRuntime,
} from '@/ui';
import { s } from './strings';

const Editor = lazy(() => import('./Editor'));

export default function PdfEditor() {
  const { checkFile, warnFile } = useInputLimits();
  const runtime = useToolRuntime();
  const [chosen, setChosen] = useState<{ file: File; turn: number } | null>(null);
  const [refusal, setRefusal] = useState<unknown>(null);
  const [making, setMaking] = useState(false);

  function take(files: File[]) {
    const next = files[0];
    if (!next) return;
    const tooLarge = checkFile(next);
    setRefusal(tooLarge);
    if (tooLarge) return;
    setChosen((before) => ({ file: next, turn: (before?.turn ?? 0) + 1 }));
  }

  async function trySample() {
    setMaking(true);
    try {
      const { sampleFile } = await import('./sample');
      take([await sampleFile()]);
    } catch (error) {
      setRefusal(new ToolError(s.sampleFailed, { cause: error }));
    } finally {
      setMaking(false);
    }
  }

  if (!chosen) {
    return (
      <div className="flex min-h-[560px] flex-col items-center justify-center gap-4 rounded-lg border border-line bg-surface p-6 shadow-lift lg:h-[calc(100dvh-var(--topbar-h)-7.75rem)] lg:flex-none">
        {refusal ? (
          <div className="w-full max-w-xl">
            <ErrorNotice error={refusal} />
          </div>
        ) : null}
        <div className="w-full max-w-xl">
          <Dropzone
            accept={runtime?.files?.accept}
            multiple={false}
            onFiles={take}
            title={s.dropTitle}
            hint={s.dropHint}
          />
        </div>
        <EmptyState
          title={s.emptyTitle}
          actions={
            <Button
              icon={making ? <Spinner /> : <Sparkles aria-hidden="true" />}
              disabled={making}
              onClick={() => void trySample()}
            >
              {s.trySample}
            </Button>
          }
        >
          {s.emptyText}
        </EmptyState>
      </div>
    );
  }

  return (
    <Suspense fallback={<ProgressBar value={null} label={s.loadingEditor} />}>
      <Editor
        key={chosen.turn}
        file={chosen.file}
        refusal={refusal}
        warning={warnFile(chosen.file)}
        onChooseFiles={take}
      />
    </Suspense>
  );
}
