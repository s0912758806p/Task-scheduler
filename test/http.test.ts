import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { ApiError } from '@/server/errors';
import { assertSameOrigin, json, logError, readJson, route } from '@/server/http';

function postRequest(body: string, contentType = 'application/json'): Request {
  return new Request('http://localhost/api/x', { method: 'POST', body, headers: { 'content-type': contentType } });
}

function writeRequest(method: string, headers: Record<string, string>): Request {
  return new Request('https://app.example.com/api/x', { method, headers });
}

describe('json', () => {
  it('serialises data with the given status and a JSON content type', async () => {
    const res = json({ ok: true }, 201);
    expect(res.status).toBe(201);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(await res.json()).toEqual({ ok: true });
  });

  it('defaults to 200', () => {
    expect(json([]).status).toBe(200);
  });
});

describe('route', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('passes successful responses and arguments through', async () => {
    const handler = route(async (a: number, b: number) => json({ sum: a + b }));
    const res = await handler(2, 3);
    expect(await res.json()).toEqual({ sum: 5 });
  });

  it('maps ApiError to its status and error body', async () => {
    const res = await route(async () => {
      throw new ApiError(404, 'NOT_FOUND', 'Not found');
    })();
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } });
  });

  it('includes ApiError details when present', async () => {
    const res = await route(async () => {
      throw new ApiError(409, 'TASK_BLOCKED', 'Blocked', { blockedBy: ['a'] });
    })();
    expect(await res.json()).toEqual({
      error: { code: 'TASK_BLOCKED', message: 'Blocked', details: { blockedBy: ['a'] } },
    });
  });

  it('maps ZodError to 400 VALIDATION_ERROR with the issues as details', async () => {
    const res = await route(async () => {
      z.object({ name: z.string() }).parse({ name: 1 });
      return json(null);
    })();
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Invalid input');
    expect(body.error.details).toEqual([expect.objectContaining({ path: ['name'] })]);
  });

  it('maps unknown errors to 500 without leaking the message, and logs them', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await route(async () => {
      throw new Error('db password is hunter2');
    })();
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text).error).toEqual({ code: 'INTERNAL_ERROR', message: 'Internal server error' });
    expect(text).not.toContain('hunter2');
    expect(log).toHaveBeenCalledOnce();
  });
});

describe('readJson', () => {
  it('parses a JSON body', async () => {
    expect(await readJson(postRequest('{"a":[1,2]}'))).toEqual({ a: [1, 2] });
  });

  it('rejects bodies larger than maxBytes with 413 PAYLOAD_TOO_LARGE', async () => {
    const err = await readJson(postRequest(JSON.stringify({ s: 'x'.repeat(100) })), 50).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 413, code: 'PAYLOAD_TOO_LARGE' });
  });

  it('counts bytes, not characters', async () => {
    // 20 CJK characters = 60 UTF-8 bytes (+ 2 quotes).
    const err = await readJson(postRequest(JSON.stringify('任'.repeat(20))), 40).catch(
      (e: unknown) => e,
    );
    expect(err).toMatchObject({ status: 413 });
  });

  it.each([['not json'], ['']])('rejects %j with 400 INVALID_JSON', async (body) => {
    const err = await readJson(postRequest(body)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 400, code: 'INVALID_JSON' });
  });
});

describe('readJson content type', () => {
  it.each(['application/json', 'application/json; charset=utf-8', 'application/merge-patch+json'])(
    'accepts %s',
    async (type) => {
      await expect(readJson(postRequest('{"a":1}', type))).resolves.toEqual({ a: 1 });
    },
  );

  it.each(['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', ''])(
    'rejects "%s" with 415 UNSUPPORTED_MEDIA_TYPE',
    async (type) => {
      const req = new Request('http://localhost/api/x', {
        method: 'POST',
        body: '{"a":1}',
        headers: type ? { 'content-type': type } : {},
      });
      if (!type) req.headers.delete('content-type'); // a string body otherwise defaults to text/plain
      await expect(readJson(req)).rejects.toMatchObject({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' });
    },
  );
});

describe('assertSameOrigin', () => {
  it('lets safe methods through whatever their origin', () => {
    expect(() => assertSameOrigin(writeRequest('GET', { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }))).not.toThrow();
  });

  it.each([
    [{ origin: 'https://app.example.com', 'sec-fetch-site': 'same-origin' }],
    [{ origin: 'https://app.example.com' }],
    [{}], // curl / server-to-server: no browser headers, no ambient cookie risk
  ])('accepts a same-origin or non-browser write %#', (headers) => {
    expect(() => assertSameOrigin(writeRequest('POST', headers))).not.toThrow();
  });

  it.each([
    [{ origin: 'https://evil.example' }],
    [{ origin: 'https://sub.app.example.com' }],
    [{ origin: 'null' }],
    [{ 'sec-fetch-site': 'cross-site' }],
    [{ 'sec-fetch-site': 'same-site', origin: 'https://app.example.com' }],
  ])('refuses a cross-origin write with 403 CROSS_ORIGIN %#', (headers) => {
    expect(() => assertSameOrigin(writeRequest('DELETE', headers))).toThrowError(
      expect.objectContaining({ status: 403, code: 'CROSS_ORIGIN' }),
    );
  });

  it('route() answers 403 before running the handler', async () => {
    const handler = vi.fn(async (req: Request) => json({ method: req.method }));
    const res = await route(handler)(writeRequest('PATCH', { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
  });
});

describe('logError', () => {
  afterEach(() => vi.restoreAllMocks());

  it('drops query parameters from the message, the cause and the stack', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const err = new Error('Failed query: insert into "tasks" ("title") values ($1)\nparams: 我的秘密任務', {
      cause: { code: '23505', message: 'duplicate key\nparams: 我的秘密任務' },
    });
    logError(err);
    const logged = JSON.stringify(spy.mock.calls);
    expect(logged).not.toContain('我的秘密任務');
    expect(logged).toContain('Failed query: insert into');
    expect(logged).toContain('23505');
  });
});
