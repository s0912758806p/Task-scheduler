// Every `code` an API error body can carry (`{ error: { code, message, details? } }`, see
// src/server/errors.ts). ApiError's constructor only accepts these, so a mistyped code fails
// `tsc`. The UI is to word errors by code; the server's `message` is English, for developers and
// logs only. VALIDATION_ERROR (zod) and INTERNAL_ERROR (500) are added by route() in
// src/server/http.ts. Better Auth's own codes (/api/auth/*) are not listed here.
export const API_ERROR_CODES = [
  'BOARD_LIMIT_REACHED',
  'CROSS_ORIGIN',
  'DEPENDENCY_CYCLE',
  'DUPLICATE_ID',
  'INVALID_DEPENDENCY',
  'INVALID_IMPORT_FILE',
  'INVALID_JSON',
  'INVALID_POSITION',
  'INVALID_TIME_ZONE',
  'LAST_BOARD',
  'NOT_FOUND',
  'PAYLOAD_TOO_LARGE',
  'RATE_LIMITED',
  'TASK_BLOCKED',
  'TASK_LIMIT_REACHED',
  'TOO_MANY_BOARDS',
  'TOO_MANY_TASKS',
  'UNAUTHENTICATED',
  'UNSUPPORTED_MEDIA_TYPE',
  'VALIDATION_ERROR',
  'INTERNAL_ERROR',
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];
