// e2e/global-setup.ts applies migrations automatically only to a database on this machine, so
// running the E2E suite with a cloud DATABASE_URL never migrates that database behind your back.
import { describe, expect, it } from 'vitest';
import { isLocalDatabaseUrl } from '../e2e/localDb';

describe('isLocalDatabaseUrl', () => {
  it.each(['postgres://postgres:postgres@localhost:55432/e2e', 'postgres://x@127.0.0.1:5432/db'])(
    '%s is local',
    (url) => expect(isLocalDatabaseUrl(url)).toBe(true),
  );

  it.each([
    'postgres://x@db.abcd.supabase.co:5432/postgres',
    'postgres://x@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
    'postgres://x@localhost.evil.com/db',
    'not a url',
    '',
  ])('%s is not local', (url) => expect(isLocalDatabaseUrl(url)).toBe(false));
});
