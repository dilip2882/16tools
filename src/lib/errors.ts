import { s } from '@/strings/errors';
import { isString } from '@/lib/guards';

/**
 * An error whose message is written for the person using the tool.
 *
 * Throw this from `logic.ts` for expected failures ("That is not valid JSON",
 * "This PDF is password protected"). Shells show the message as-is. Any other
 * error is treated as a bug and shown with a generic lead-in.
 */
export class ToolError extends Error {
  /** Optional extra line, e.g. where in the input the problem is. */
  readonly detail?: string;
  /**
   * The same run may well work if tried again unchanged (an engine that could not be downloaded
   * while offline). Where the shell can rerun, the message carries a "Try again" button.
   */
  readonly retry?: boolean;

  constructor(
    message: string,
    options: { detail?: string; cause?: unknown; retry?: boolean } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'ToolError';
    this.detail = options.detail;
    if (options.retry) this.retry = true;
  }
}

/** Whether an error says that trying the same run again may work. */
export function canRetry(cause: unknown): boolean {
  return isToolError(cause) && cause.retry === true;
}

export function isToolError(error: unknown): error is ToolError {
  return error instanceof Error && error.name === 'ToolError';
}

/** True for the errors produced by AbortController and by `throwIfAborted`. */
export function isAbortError(error: unknown): error is Error {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError');
}

export function abortError(message = s.cancelled): Error {
  return new DOMException(message, 'AbortError');
}

/** Throws an AbortError if the signal has fired. Call between chunks of work. */
export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) throw abortError();
}

export interface ErrorDescription { message: string; detail?: string; expected: boolean }

/** Turns anything thrown into text that is safe and useful to show. */
export function describeError(cause: unknown): ErrorDescription {
  if (isToolError(cause)) return { message: cause.message, detail: cause.detail, expected: true };
  if (cause instanceof Error) {
    return {
      message: s.unexpected,
      detail: cause.message || cause.name,
      expected: false,
    };
  }
  return {
    message: s.unexpected,
    detail: isString(cause) ? cause : undefined,
    expected: false,
  };
}
