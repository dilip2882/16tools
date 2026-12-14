'use client';

import { createKeyCache } from '@/engines/password-encryption';
import { FileConverterShell } from '@/shells';
import { useUnmount } from '@/ui';
import { convert } from './logic';
import { fields } from './options';
import { s } from './strings';

// Several files encrypted with one password share one slow key derivation.
const keys = createKeyCache();

export default function EncryptFile() {
  useUnmount(() => keys.clear());

  return (
    <FileConverterShell
      fields={fields}
      actionLabel={s.action}
      zipName={s.zipName}
      dropTitle={s.dropTitle}
      dropHint={s.dropHint}
      convert={(file, options, { signal, progress }) => {
        progress(null, s.derivingKey);
        return convert(file, options, {
          keys,
          signal,
          onProgress: (fraction) => progress(fraction, s.progress(Math.round(fraction * 100))),
        });
      }}
    />
  );
}
