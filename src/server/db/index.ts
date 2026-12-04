// Database access. `getDb()` lazily creates one postgres-js-backed Drizzle instance on first call
// and caches it; importing this module never throws or connects (so `next build` works without
// DATABASE_URL). `DB` is the driver-agnostic type so services run against Postgres in production
// and PGlite in tests.
// - Production (Supabase): DATABASE_URL is the transaction pooler (port 6543), which does not
//   support prepared statements, hence `prepare: false`. `max: 5` keeps each serverless instance's
//   share of the pooler small. A non-local URL without sslmode gets sslmode=require (withTls in
//   ./url), so traffic to the cloud database is always encrypted. Migrations use a separate URL
//   (see drizzle.config.ts).
// - E2E and local Docker: the same client talks to a plain Postgres directly.
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';
import { withTls } from './url';

export type DB = PgDatabase<PgQueryResultHKT, typeof schema>;

let cached: DB | undefined;

export function getDb(): DB {
  if (cached) return cached;
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  cached = drizzle(postgres(withTls(url), { prepare: false, max: 5 }), { schema });
  return cached;
}
