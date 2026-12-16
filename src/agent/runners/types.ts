/** One file a runner takes or produces. */
export interface RunnerFile {
  name: string;
  type: string;
  blob: Blob;
}

export interface RunnerInput<V> {
  values: V;
  files: RunnerFile[];
  text?: string;
  signal: AbortSignal;
  onProgress?: (fraction: number, label?: string) => void;
}

export interface RunnerResult {
  outputs: RunnerFile[];
  /** Short plain text for the model: sizes, counts, or the computed text result (capped). */
  summary: string;
}

export interface Runner<V> {
  slug: string;
  minFiles: number;
  maxFiles: number;
  run(input: RunnerInput<V>): Promise<RunnerResult>;
}
