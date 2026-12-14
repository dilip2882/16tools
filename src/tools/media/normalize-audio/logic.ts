import type { AudioOp, WavOutput } from '@/engines/audio-buffer';
import { ToolError } from '@/lib/errors';
import { baseName } from '@/lib/files';
import { code } from '@/lib/strings';
import type { Options } from './options';
import { s } from './strings';

export interface Plan { ops: AudioOp[]; output: WavOutput }

/** The engine steps and WAV settings the options stand for. */
export function plan(options: Options): Plan {
  const target = options.target;
  if (!(target >= -60 && target <= 0)) throw new ToolError(s.badTarget);
  return { ops: [{ op: 'normalize', peakDb: target }], output: { bitDepth: options.bitDepth } };
}

export function outputName(name: string): string {
  return code`${baseName(name) || 'audio'}-normalized.wav`;
}
