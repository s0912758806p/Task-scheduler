// POST /api/boards/:id/import — body { timeZone, file } (≤ 2 MB; > 2,000 tasks → 413
// TOO_MANY_TASKS). Replaces only this board's tasks (old ones are soft-deleted).
// 200 { imported: id[], replaced: id[], warnings: ImportWarning[] } (structured { code, row, limit? },
// see src/lib/importWarnings.ts).
// requireWriter('import'): 5 imports per user per minute (429 RATE_LIMITED); task quota → 409.
import { z } from 'zod';
import { requireWriter } from '@/server/rateLimit';
import { getDb } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { importBoard } from '@/server/services/importExport';

type Ctx = { params: Promise<{ id: string }> };
const body = z.object({ timeZone: z.string().min(1), file: z.unknown() });

export const POST = route(async (req: Request, { params }: Ctx) => {
  const user = await requireWriter('import');
  const { id } = await params;
  const input = body.parse(await readJson(req, 2_000_000));
  return json(await importBoard(getDb(), user.id, id, input.file, input.timeZone));
});
