'use client';

import { RefreshCw } from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ToolError } from '@/lib/errors';
import {
  Button,
  CopyButton,
  ErrorNotice,
  Pane,
  Readout,
  ToolLayout,
  useLiveResult,
  useUnmount,
  useWindowEvent,
} from '@/ui';
import { collect, parseAgent } from './collect';
import { browserReadout, readoutText, type ParsedAgent, type Snapshot } from './logic';
import { s } from './strings';

type State = { snapshot: Snapshot } | { error: unknown };

/** Tools render only in the browser, so the first read can happen during the first render. */
function read(): State {
  try {
    return { snapshot: collect() };
  } catch {
    return { error: new ToolError(s.readFailed) };
  }
}

export default function BrowserInfo() {
  const [state, setState] = useState<State>(read);

  const refresh = useCallback(() => setState(read()), []);
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Window size, orientation and connection change while the page is open.
  const later = () => {
    clearTimeout(debounce.current);
    debounce.current = setTimeout(refresh, 200);
  };
  useWindowEvent('resize', later);
  useWindowEvent('online', later);
  useWindowEvent('offline', later);
  useUnmount(() => clearTimeout(debounce.current));

  const userAgent = 'snapshot' in state ? state.snapshot.userAgent : '';
  const { outcome: agentOutcome } = useLiveResult(
    userAgent,
    async (ua) => (ua ? parseAgent(ua) : null),
    0,
  );
  const agent: ParsedAgent | null = agentOutcome?.ok ? agentOutcome.value : null;

  const readout = useMemo(
    () => ('snapshot' in state ? browserReadout(state.snapshot, agent) : null),
    [state, agent],
  );

  return (
    <ToolLayout>
      <Pane
        title={s.title}
        actions={
          <div className="flex items-center gap-1">
            <CopyButton
              text={() => (readout ? readoutText(readout) : '')}
              label={s.copyReport}
              what={s.report}
              size="sm"
              variant="ghost"
              disabled={!readout}
            />
            <Button
              size="sm"
              variant="ghost"
              icon={<RefreshCw aria-hidden="true" />}
              onClick={refresh}
            >
              {s.refresh}
            </Button>
          </div>
        }
      >
        {readout ? (
          <Readout data={readout} />
        ) : (
          <ErrorNotice error={'error' in state ? state.error : null} />
        )}
      </Pane>
    </ToolLayout>
  );
}
