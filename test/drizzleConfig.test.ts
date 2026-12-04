// Migrations (drizzle-kit, run by Vercel's build) must use DATABASE_URL_MIGRATE when it is set:
// in production DATABASE_URL is Supabase's transaction pooler, which is not meant for DDL.
import { describe, expect, it } from 'vitest';
import { migrationUrl } from '../drizzle.config';

describe('migrationUrl', () => {
  it('prefers DATABASE_URL_MIGRATE', () => {
    expect(migrationUrl({ DATABASE_URL: 'a', DATABASE_URL_MIGRATE: 'b' })).toBe('b');
  });

  it('falls back to DATABASE_URL when DATABASE_URL_MIGRATE is unset or empty', () => {
    expect(migrationUrl({ DATABASE_URL: 'a' })).toBe('a');
    expect(migrationUrl({ DATABASE_URL: 'a', DATABASE_URL_MIGRATE: '' })).toBe('a');
  });

  it('is empty when neither is set', () => {
    expect(migrationUrl({})).toBe('');
  });
});
