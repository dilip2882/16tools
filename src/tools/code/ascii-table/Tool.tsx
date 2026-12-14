'use client';

import { useDeferredValue, useState } from 'react';
import { Pane, Readout, TextInput, ToolLayout } from '@/ui';
import { asciiReadout } from './logic';
import { s } from './strings';

export default function AsciiTable() {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const readout = asciiReadout(deferred);

  return (
    <ToolLayout>
      <Pane title={s.search}>
        <TextInput
          label={s.search}
          hideLabel
          type="search"
          mono
          maxLength={64}
          value={query}
          onChange={setQuery}
          placeholder={s.searchPlaceholder}
          hint={s.searchHint}
        />
      </Pane>
      <Pane title={s.table}>
        <Readout data={readout} />
      </Pane>
    </ToolLayout>
  );
}
