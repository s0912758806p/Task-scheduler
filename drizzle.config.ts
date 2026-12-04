// drizzle-kit config (`npm run db:generate`, `npm run db:migrate`; Vercel's build runs db:migrate).
// Migrations connect with DATABASE_URL_MIGRATE when it is set: in production that is Supabase's
// session pooler (port 5432), while DATABASE_URL is the transaction pooler (port 6543) the running
// app uses. Locally and in E2E there is one database, so DATABASE_URL alone is enough.
import { defineConfig } from 'drizzle-kit';
import { withTls } from './src/server/db/url';

/**
 * The connection string migrations use: DATABASE_URL_MIGRATE if non-empty, else DATABASE_URL, with
 * sslmode=require added for a non-local database (see withTls).
 */
export function migrationUrl(env: Record<string, string | undefined>): string {
  return withTls(env.DATABASE_URL_MIGRATE || env.DATABASE_URL || '');
}

export default defineConfig({
  schema: './src/server/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: migrationUrl(process.env) },
});
