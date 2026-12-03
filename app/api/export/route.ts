// GET /api/export — the signed-in user's whole account as one JSON download
// (`task-scheduler-YYYY-MM-DD.json`, the server's UTC date): account { name, email, image? } plus
// one v2 board file per board (see exportAccount). A user with no board yet gets the default one
// named for the request's language (localeFromHeaders). Signed out → 401.
import { localeFromHeaders } from '@/lib/i18n/locale';
import { requireUser } from '@/server/auth';
import { getDb } from '@/server/db';
import { route } from '@/server/http';
import { exportAccount } from '@/server/services/importExport';

export const GET = route(async (req: Request) => {
  const user = await requireUser();
  const file = await exportAccount(getDb(), user, localeFromHeaders(req.headers));
  return new Response(JSON.stringify(file, null, 2), {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="task-scheduler-${file.exportedAt.slice(0, 10)}.json"`,
    },
  });
});
