import type { ModelChoice, ModelTier } from './types';

export interface ModelSpec {
  readonly id: ModelTier;
  readonly label: string;
  readonly repo: string;
  readonly revision: string;
  readonly file: string;
  readonly bytes: number;
}

/** Pinned model weights (MIT), fetched from huggingface.co at these commits. */
export const MODELS: Readonly<Record<ModelTier, ModelSpec>> = {
  lite: {
    id: 'lite',
    label: 'Lite',
    repo: 'studioludens/birefnet-lite-512',
    revision: '4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7',
    file: 'onnx/model_fp16.onnx',
    bytes: 98_484_532,
  },
  full: {
    id: 'full',
    label: 'Full',
    repo: 'naddy24/birefnet-512-webgpu',
    revision: 'ca02a86c094927479e2be583abe87f8ea73fcfda',
    file: 'onnx/model_fp16.onnx',
    bytes: 473_435_223,
  },
};

export function modelSpec(tier: ModelTier): ModelSpec {
  return MODELS[tier];
}

/** Anything other than an explicit tier means `auto`. */
export function parseModelChoice(value: string | null | undefined): ModelChoice {
  return value === 'lite' || value === 'full' ? value : 'auto';
}
