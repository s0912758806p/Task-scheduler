// API error carried from services/handlers to the route wrapper (`route()` in ./http turns it into
// a `{ error: { code, message, details? } }` response with `status`). `code` must be one of
// API_ERROR_CODES (src/lib/apiErrorCodes.ts), so a typo fails `tsc`; `message` is short English
// for developers and logs, not UI copy (the UI is to word errors by `code`). Must stay free of
// server-only imports: src/lib (e.g. legacy.ts) throws it and the client reads `ApiErrorBody`.
import type { ApiErrorCode } from '@/lib/apiErrorCodes';

/** JSON body of every API error response (spec §7). */
export interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ApiErrorCode,
    message: string,
    public details?: unknown,
    /** Extra response headers (e.g. Retry-After on 429). */
    public headers?: Record<string, string>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
