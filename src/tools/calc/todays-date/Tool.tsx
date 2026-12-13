'use client';

import { useMemo, useState } from 'react';
import {
  Pane,
  Readout,
  ToolLayout,
  useDocumentEvent,
  useInterval,
  useRecurringTimeout,
  useWindowEvent,
} from '@/ui';
import { dayKey, msUntilNextDay, todayFacts, todayReadout } from './logic';
import { s } from './strings';

/*
 * The tool takes no input, so it is a readout composed from the kit. It wakes at local
 * midnight, and also checks every half minute and whenever the tab comes back into view:
 * background tabs have their timers held back, and the device clock or time zone can change.
 */

const CHECK_EVERY_MS = 30_000;

function useDeviceDay(): number {
  const [day, setDay] = useState(() => ({ at: Date.now(), key: dayKey() }));
  const [armNonce, setArmNonce] = useState(0);

  const check = () => {
    const at = Date.now();
    const key = dayKey(at);
    setDay((previous) => (previous.key === key ? previous : { at, key }));
  };

  // Background tabs hold timers back and the clock or time zone can change; re-check and
  // re-arm the midnight timer whenever the tab is visible or focused again.
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    check();
    setArmNonce((nonce) => nonce + 1);
  };

  useRecurringTimeout(check, () => msUntilNextDay() + 50, true, armNonce);
  useInterval(check, CHECK_EVERY_MS);
  useDocumentEvent('visibilitychange', onVisible);
  useWindowEvent('focus', onVisible);

  return day.at;
}

export default function TodaysDate() {
  const now = useDeviceDay();
  const readout = useMemo(() => todayReadout(todayFacts(now)), [now]);
  return (
    <ToolLayout>
      <Pane title={s.title}>
        <Readout data={readout} />
      </Pane>
    </ToolLayout>
  );
}
