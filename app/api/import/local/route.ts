// POST /api/import/local — body { timeZone, boards, tasks } (the parsed old localStorage values
// `taskSchedulerBoards` and `taskSchedulerTasks_v3`; ≤ 2 MB, > 2,000 tasks → 413 TOO_MANY_TASKS).
// 200 { boards: Board[], taskCount, warnings: ImportWarning[] } (structured, see
// src/lib/importWarnings.ts). A 'default' board the old data did not name is called after the
// request's language (lang cookie, then Accept-Language): 「我的看板」 / "My board".
// requireWriter('import'): 5 imports per user per minute (429 RATE_LIMITED); > 100 legacy boards →
// 413 TOO_MANY_BOARDS; board / task quotas → 409.
import { z } from 'zod';
import { localeFromHeaders } from '@/lib/i18n/locale';
import { requireWriter } from '@/server/rateLimit';
import { getDb } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { importLocal } from '@/server/services/importExport';

const body = z.object({ timeZone: z.string().min(1), boards: z.unknown(), tasks: z.unknown() });

export const POST = route(async (req: Request) => {
  const user = await requireWriter('import');
  const input = body.parse(await readJson(req, 2_000_000));
  return json(await importLocal(getDb(), user.id, input, input.timeZone, localeFromHeaders(req.headers)));
});
