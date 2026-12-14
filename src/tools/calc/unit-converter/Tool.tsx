'use client';

import { CalculatorShell } from '@/shells';
import { QUANTITIES, unitConverterReadout, type QuantityId } from './logic';
import { s } from './strings';
import { fields } from './options';

function isQuantityId(value: string): value is QuantityId {
  return QUANTITIES.some((quantity) => quantity.id === value);
}

export default function UnitConverter() {
  return (
    <CalculatorShell
      fields={fields}
      formTitle={s.convert}
      resultTitle={s.conversions}
      compute={(values) => {
        const kind: QuantityId = isQuantityId(values.kind) ? values.kind : 'length';
        return unitConverterReadout(values.value, kind, values[kind]);
      }}
    />
  );
}
