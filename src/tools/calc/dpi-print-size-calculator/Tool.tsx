'use client';

import { useRef, useState } from 'react';
import { decodeImage } from '@/engines/image-canvas';
import { formatNumber } from '@/lib/format';
import { CalculatorShell } from '@/shells';
import {
  Dropzone,
  ErrorNotice,
  Notice,
  useInputLimits,
  useToolRuntime,
  type FieldState,
} from '@/ui';
import { calculate } from './logic';
import { fields } from './options';
import { s } from './strings';

/** Reads only an image's pixel size and puts it in the form. */
function ImageSize({ state }: { state: FieldState<typeof fields> }) {
  const runtime = useToolRuntime();
  const { checkFile } = useInputLimits();
  const [error, setError] = useState<unknown>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const latest = useRef(0);

  async function take(files: File[]) {
    const file = files[0];
    if (!file) return;
    const turn = ++latest.current;
    setLoaded(null);
    const refusal = checkFile(file);
    if (refusal) {
      setError(refusal);
      return;
    }
    try {
      // A phone may open a very large photo at a reduced size; the print size needs the real one.
      const image = await decodeImage(file, {
        allowReduced: true,
        maxPixels: Number.POSITIVE_INFINITY,
      });
      image.close();
      const { width, height } = image.reducedFrom ?? image;
      if (turn !== latest.current) return;
      setError(null);
      const patch: Parameters<typeof state.patch>[0] = {
        pixelWidth: width,
        pixelHeight: height,
      };
      if (state.values.mode === 'pixels') patch.mode = 'size';
      state.patch(patch);
      setLoaded(s.loadedImage(file.name, formatNumber(width, 0), formatNumber(height, 0)));
    } catch (error) {
      if (turn === latest.current) setError(error);
    }
  }

  return (
    <div className="space-y-3">
      <Dropzone
        compact
        multiple={false}
        accept={runtime?.files?.accept}
        title={s.fromImage}
        hint={s.dropHint}
        onFiles={(files) => void take(files)}
      />
      {error ? <ErrorNotice error={error} /> : null}
      {loaded ? <Notice role="status">{loaded}</Notice> : null}
    </div>
  );
}

export default function DpiPrintSizeCalculator() {
  return (
    <CalculatorShell
      fields={fields}
      formTitle={s.formTitle}
      resultTitle={s.resultTitle}
      compute={calculate}
      formExtra={(state) => <ImageSize state={state} />}
    />
  );
}
