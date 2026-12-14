import { formatXml } from '@/engines/xml-markup';
import { charCount } from '@/lib/text';
import type { Options } from './options';
import { s } from './strings';

const INDENTS = { '2': '  ', '4': '    ', tab: '\t' } as const;

export interface Transform { output: string; summary: string }

export function transform(input: string, options: Options): Transform {
  const { output, stats } = formatXml(input, {
    mode: options.mode,
    indent: INDENTS[options.indent],
    keepComments: options.keepComments,
  });
  const summary =
    options.mode === 'minify'
      ? s.minified(charCount(input), charCount(output))
      : s.formatted(stats.elements, stats.maxDepth);
  return { output, summary };
}
