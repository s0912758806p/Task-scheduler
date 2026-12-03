// Helpers for App Router API handlers.
// - json(): JSON Response with a status (default 200).
// - route(): wraps a handler so thrown errors become the spec §7 error body:
//   ApiError → its status/code/message/details (plus its headers, e.g. Retry-After); ZodError → 400
//   VALIDATION_ERROR "Invalid input" with the zod issues as details; anything else → 500
//   INTERNAL_ERROR "Internal server error" (logged with console.error, the original message is
//   never sent to the client). Every message is short English for developers and logs, not UI copy.
//   Before the handler runs, a state-changing request (anything but GET / HEAD / OPTIONS) from a
//   browser on another origin is refused with 403 CROSS_ORIGIN: `Sec-Fetch-Site` other than
//   same-origin / none, or an `Origin` whose host differs from the request's host. Requests
//   carrying neither header (curl, server-to-server) pass — they cannot ride a victim's cookie.
//   500s are logged without the error's query parameters (see logError).
// - readJson(): reads a request body as JSON, streaming so an oversized body is rejected with
//   413 PAYLOAD_TOO_LARGE once it passes maxBytes (UTF-8 bytes). A Content-Type other than
//   application/json (or *+json) → 415 UNSUPPORTED_MEDIA_TYPE, so a cross-site HTML form or a
//   no-preflight text/plain fetch cannot submit JSON. Empty or invalid JSON → 400 INVALID_JSON.
import { ZodError } from 'zod';
import { ApiError, type ApiErrorBody } from './errors';

/** Default request body limit; the import endpoints pass their own 2 MB limit. */
export const DEFAULT_MAX_BODY_BYTES = 1024 * 1024;

export function json<T>(data: T, status = 200): Response {
  return Response.json(data, { status });
}

function errorResponse(
  status: number,
  error: ApiErrorBody['error'],
  headers?: Record<string, string>,
): Response {
  return Response.json({ error } satisfies ApiErrorBody, { status, headers });
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Throws 403 CROSS_ORIGIN for a state-changing browser request that did not come from this site. */
export function assertSameOrigin(req: Request): void {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return;
  const crossOrigin = () => new ApiError(403, 'CROSS_ORIGIN', 'Cross-origin request refused');
  const site = req.headers.get('sec-fetch-site');
  if (site !== null && site !== 'same-origin' && site !== 'none') throw crossOrigin();
  const origin = req.headers.get('origin');
  if (origin === null) return;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw crossOrigin(); // includes the literal "null" origin of sandboxed frames / file: pages
  }
  const hosts = [new URL(req.url).host, req.headers.get('x-forwarded-host'), req.headers.get('host')];
  if (!hosts.includes(originHost)) throw crossOrigin();
}

/**
 * Logs an unexpected error without the bound query parameters drivers put in the message
 * (Drizzle: "Failed query: …\nparams: …"), which may contain task titles or other user data.
 */
export function logError(err: unknown): void {
  if (!(err instanceof Error)) {
    console.error('Unexpected non-Error thrown:', typeof err);
    return;
  }
  const strip = (m: string) => m.split('\nparams:')[0];
  const cause = err.cause as { code?: unknown; message?: unknown } | undefined;
  console.error(`${err.name}: ${strip(err.message)}`, {
    ...(cause?.code !== undefined && { causeCode: String(cause.code) }),
    ...(typeof cause?.message === 'string' && { cause: strip(cause.message) }),
    stack: err.stack?.split('\n').filter((l) => l.startsWith('    at ')).slice(0, 5).join('\n'),
  });
}

export function route<A extends unknown[]>(
  fn: (...args: A) => Promise<Response>,
): (...args: A) => Promise<Response> {
  return async (...args: A) => {
    try {
      if (args[0] instanceof Request) assertSameOrigin(args[0]);
      return await fn(...args);
    } catch (err) {
      if (err instanceof ApiError) {
        return errorResponse(err.status, {
          code: err.code,
          message: err.message,
          ...(err.details !== undefined && { details: err.details }),
        }, err.headers);
      }
      if (err instanceof ZodError) {
        return errorResponse(400, {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input',
          details: err.issues,
        });
      }
      logError(err);
      return errorResponse(500, { code: 'INTERNAL_ERROR', message: 'Internal server error' });
    }
  };
}

function tooLarge(): ApiError {
  return new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
}

async function readText(req: Request, maxBytes: number): Promise<string> {
  const declared = Number(req.headers.get('content-length'));
  if (declared > maxBytes) throw tooLarge();
  if (!req.body) return '';

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function readJson(
  req: Request,
  maxBytes: number = DEFAULT_MAX_BODY_BYTES,
): Promise<unknown> {
  const type = (req.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  if (type !== 'application/json' && !/^application\/[a-z0-9.+-]+\+json$/.test(type)) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Request body must be JSON (Content-Type: application/json)');
  }
  const text = await readText(req, maxBytes);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ApiError(400, 'INVALID_JSON', 'Invalid JSON');
  }
}
