import type { Backend, ModelTier } from './types';

export type WorkerFailureKind = 'model' | 'runtime';

export interface WorkerRunRequest {
  type: 'run';
  tier: ModelTier;
  modelId: string;
  revision: string;
  backend: Backend;
  /** ImageNet-normalised CHW floats at 512 × 512; transferred to the worker. */
  input: Float32Array<ArrayBuffer>;
}

export type WorkerMessage =
  | {
      type: 'progress';
      stage: 'downloading' | 'loading' | 'running';
      loaded?: number;
      total?: number;
    }
  | { type: 'done'; logits: Float32Array<ArrayBuffer> }
  | { type: 'failed'; kind: WorkerFailureKind; reason: string };
