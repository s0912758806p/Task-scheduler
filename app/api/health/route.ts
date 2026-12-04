// GET /api/health — public health check that touches the database. Runs `select 1`; answers
// 200 { ok: true } when it succeeds and 503 { ok: false } on any failure (including DATABASE_URL
// unset). The body never carries error detail and nothing is logged here, since anyone can call it.
// Never cached. The daily uptime check (.github/workflows/daily-uptime.yml) probes it, which is
// also meant to keep the free Supabase project from pausing for inactivity (not yet confirmed).
// Not wrapped in route(): that would turn a failure into a logged 500.
import { sql } from 'drizzle-orm';
import { getDb } from '@/server/db';

function reply(ok: boolean): Response {
  return Response.json({ ok }, { status: ok ? 200 : 503, headers: { 'Cache-Control': 'no-store' } });
}

export async function GET(): Promise<Response> {
  try {
    await getDb().execute(sql`select 1`);
    return reply(true);
  } catch {
    return reply(false);
  }
}
