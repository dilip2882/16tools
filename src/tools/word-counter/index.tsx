import { useId, useState } from "react";

import { m } from "#/i18n/messages";

import { countText } from "./count";

export default function WordCounter() {
  const [text, setText] = useState("");
  const id = useId();
  const stats = countText(text);

  return (
    <div className="grid gap-4">
      <label htmlFor={id} className="text-sm font-medium">
        {m.word_counter__input_label()}
      </label>
      <textarea
        id={id}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={10}
        className="w-full rounded-md border border-neutral-300 p-3 font-mono text-sm"
      />
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            [m.word_counter__words(), stats.words],
            [m.word_counter__characters(), stats.characters],
            [m.word_counter__sentences(), stats.sentences],
            [
              m.word_counter__reading_time(),
              m.word_counter__minutes({ count: stats.readingMinutes }),
            ],
          ] as const
        ).map(([label, value]) => (
          <div key={label} className="rounded-md border border-neutral-200 p-3">
            <dt className="text-xs text-neutral-500">{label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
