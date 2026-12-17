/** Shared shapes of the background-removal engine. */

/** 8-bit sRGB channels. */
export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type ModelTier = 'lite' | 'full';
export type ModelChoice = 'auto' | ModelTier;
export type Backend = 'webgpu' | 'wasm';

export type RemovalStage = 'downloading' | 'loading' | 'running' | 'done';

export interface RemovalProgress {
  stage: RemovalStage;
  model: ModelTier;
  backend: Backend;
  /** Bytes received so far while downloading the weights. */
  loaded?: number;
  /** Total bytes when known. */
  total?: number;
}

export interface RemovalResult {
  blob: Blob;
  width: number;
  height: number;
  model: ModelTier;
  backend: Backend;
}

export type { HardwareAdapter, HardwareInfo } from '#/engines/transformers-runtime';

/** One attempt in the fallback ladder. */
export interface RunPlan {
  readonly model: ModelTier;
  readonly backend: Backend;
}

export interface RemoveBackgroundOptions {
  /** `auto` picks the best plan for this device. Default `auto`. */
  model?: ModelChoice;
  /** Flatten the cut-out onto this colour; null keeps transparency. Default null. */
  background?: Rgb | null;
  signal?: AbortSignal;
  onProgress?: (event: RemovalProgress) => void;
}
