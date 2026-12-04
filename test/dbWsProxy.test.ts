// DATABASE_WS_PROXY parsing (src/server/db/wsProxy.ts): unset means "use Neon as usual"; set, it
// must be a loopback host:port, because the driver then talks plain (unencrypted) WebSocket to it.
import { neonConfig } from '@neondatabase/serverless';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { configureNeon, parseWsProxy } from '@/server/db/wsProxy';

describe('parseWsProxy', () => {
  it('returns null when unset', () => {
    expect(parseWsProxy(undefined)).toBeNull();
    expect(parseWsProxy('')).toBeNull();
  });

  it('accepts loopback host:port', () => {
    expect(parseWsProxy('localhost:5433')).toBe('localhost:5433');
    expect(parseWsProxy('127.0.0.1:5433')).toBe('127.0.0.1:5433');
  });

  it.each([
    'db.example.com:5433',
    'localhost',
    'localhost:abc',
    'localhost:0',
    'localhost:70000',
    'ws://localhost:5433',
    'localhost:5433/v1',
    'localhost.evil.com:5433',
  ])('rejects %s', (value) => {
    expect(() => parseWsProxy(value)).toThrow(/DATABASE_WS_PROXY/);
  });
});

// configureNeon mutates the driver's global neonConfig; production never sets DATABASE_WS_PROXY, so
// the unset case must leave the four proxy settings exactly at the driver's defaults (TLS on).
describe('configureNeon', () => {
  const keys = ['wsProxy', 'useSecureWebSocket', 'pipelineTLS', 'pipelineConnect'] as const;
  let defaults: Record<(typeof keys)[number], unknown>;

  beforeEach(() => {
    defaults = Object.fromEntries(keys.map((k) => [k, neonConfig[k]])) as typeof defaults;
  });
  afterEach(() => {
    for (const k of keys) (neonConfig as unknown as Record<string, unknown>)[k] = defaults[k];
  });

  it('leaves the proxy settings at the driver defaults when unset (production)', () => {
    configureNeon({});
    for (const k of keys) expect(neonConfig[k]).toBe(defaults[k]);
    expect(neonConfig.useSecureWebSocket).toBe(true);
    expect(neonConfig.webSocketConstructor).toBeDefined();
  });

  it('routes through the local proxy without TLS or pipelining when set', () => {
    configureNeon({ DATABASE_WS_PROXY: 'localhost:55433' });
    const wsProxy = neonConfig.wsProxy as (host: string, port: number | string) => string;
    expect(wsProxy('localhost', 5432)).toBe('localhost:55433/v1');
    expect(neonConfig.useSecureWebSocket).toBe(false);
    expect(neonConfig.pipelineTLS).toBe(false);
    expect(neonConfig.pipelineConnect).toBe(false);
  });

  it('throws and changes nothing for a non-loopback proxy', () => {
    expect(() => configureNeon({ DATABASE_WS_PROXY: 'db.example.com:5433' })).toThrow(/DATABASE_WS_PROXY/);
    for (const k of keys) expect(neonConfig[k]).toBe(defaults[k]);
  });
});
