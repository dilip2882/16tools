'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { Readout as ReadoutData } from '@/lib/readout';
import { Button, ErrorNotice, Pane, Readout, Spinner, ToolLayout } from '@/ui';
import { collectSignals } from './collect';
import { fingerprintReadout } from './logic';
import { s } from './strings';

export default function BrowserFingerprintViewer() {
  const [readout, setReadout] = useState<ReadoutData | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(true);
  const mounted = useRef(true);
  const runToken = useRef(0);

  const settle = (work: Promise<ReadoutData>) => {
    const token = ++runToken.current;
    work
      .then((value) => {
        if (!mounted.current || runToken.current !== token) return;
        setReadout(value);
        setError(null);
      })
      .catch((error: unknown) => {
        if (!mounted.current || runToken.current !== token) return;
        setError(error);
      })
      .finally(() => {
        if (!mounted.current || runToken.current !== token) return;
        setBusy(false);
      });
  };

  const readOnMount = useEffectEvent(() => settle(collectSignals().then(fingerprintReadout)));

  useEffect(() => {
    mounted.current = true;
    readOnMount();
    return () => {
      mounted.current = false;
      runToken.current += 1;
    };
  }, []);

  function read() {
    setBusy(true);
    setError(null);
    settle(collectSignals().then(fingerprintReadout));
  }

  return (
    <ToolLayout>
      <Pane
        title={s.paneTitle}
        actions={
          <Button size="sm" variant="ghost" onClick={read} disabled={busy}>
            {s.refresh}
          </Button>
        }
      >
        {busy && !readout ? (
          <p className="flex items-center gap-2 text-sm text-ink-soft" role="status">
            <Spinner />
            {s.reading}
          </p>
        ) : null}
        {error ? <ErrorNotice error={error} /> : null}
        {readout ? <Readout data={readout} /> : null}
      </Pane>
    </ToolLayout>
  );
}
