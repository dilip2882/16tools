import type { Backend, Task, TranscriptSegment } from "./types";

export type WorkerFailureKind = "model" | "runtime";

export interface WorkerRunRequest {
  type: "run";
  modelId: string;
  revision: string;
  backend: Backend;
  /** null lets the model choose; the English model always sends null. */
  language: string | null;
  task: Task | null;
  /** 16 kHz mono samples, transferred to the worker. */
  audio: Float32Array<ArrayBuffer>;
}

export type WorkerMessage =
  | {
      type: "progress";
      stage: "downloading" | "loading" | "running";
      loaded?: number;
      total?: number;
    }
  | {
      type: "done";
      text: string;
      segments: TranscriptSegment[];
      duration: number;
    }
  | { type: "failed"; kind: WorkerFailureKind; reason: string };
