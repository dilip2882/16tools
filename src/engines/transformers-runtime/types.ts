/** The parts of a WebGPU adapter the device choice looks at. */
export interface HardwareAdapter {
  readonly isFallbackAdapter?: boolean;
  readonly features: readonly string[];
  readonly maxBufferSize: number;
  readonly maxStorageBufferBindingSize: number;
}

/** What the device probe reports to the pure planner. */
export interface HardwareInfo {
  readonly hasWebGpu: boolean;
  readonly userAgent: string;
  /** Reported GiB, or null when the browser does not say. */
  readonly deviceMemoryGb: number | null;
  readonly hardwareConcurrency: number;
  readonly maxTouchPoints: number;
  readonly adapter: HardwareAdapter | null;
}
