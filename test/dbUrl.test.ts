// Connection-string helpers (src/server/db/url.ts).
// - isLocalDatabaseUrl: e2e/global-setup.ts migrates automatically only a database on this machine.
// - withTls: postgres-js connects without TLS by default (the Neon driver always used wss), so any
//   non-local database without an explicit sslmode gets sslmode=require — otherwise query results
//   (emails, session tokens, tasks) would cross the internet in plain text.
import { describe, expect, it } from 'vitest';
import { isLocalDatabaseUrl, withTls } from '@/server/db/url';

const POOLER = 'postgres://postgres.abcd:pw@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres';

describe('isLocalDatabaseUrl', () => {
  it.each(['postgres://postgres:postgres@localhost:55432/e2e', 'postgres://x@127.0.0.1:5432/db'])(
    '%s is local',
    (url) => expect(isLocalDatabaseUrl(url)).toBe(true),
  );

  it.each([
    'postgres://x@db.abcd.supabase.co:5432/postgres',
    POOLER,
    'postgres://x@localhost.evil.com/db',
    'not a url',
    '',
  ])('%s is not local', (url) => expect(isLocalDatabaseUrl(url)).toBe(false));
});

describe('withTls', () => {
  it('adds sslmode=require to a cloud database', () => {
    expect(withTls(POOLER)).toBe(`${POOLER}?sslmode=require`);
  });

  it('appends to an existing query string', () => {
    expect(withTls(`${POOLER}?application_name=app`)).toBe(`${POOLER}?application_name=app&sslmode=require`);
  });

  it('keeps an sslmode the URL already sets', () => {
    expect(withTls(`${POOLER}?sslmode=verify-full`)).toBe(`${POOLER}?sslmode=verify-full`);
  });

  it('leaves a local database alone', () => {
    const local = 'postgres://postgres:postgres@localhost:55432/e2e';
    expect(withTls(local)).toBe(local);
  });

  it('leaves empty and unparseable input alone', () => {
    expect(withTls('')).toBe('');
    expect(withTls('not a url')).toBe('not a url');
  });
});
