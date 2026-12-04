// DATABASE_WS_PROXY parsing (src/server/db/wsProxy.ts): unset means "use Neon as usual"; set, it
// must be a loopback host:port, because the driver then talks plain (unencrypted) WebSocket to it.
import { describe, expect, it } from 'vitest';
import { parseWsProxy } from '@/server/db/wsProxy';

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
