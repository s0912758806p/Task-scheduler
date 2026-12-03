// /api/boards — GET: own boards by position with openCount (bare array); POST {name}: 201 + board.
// Writes go through requireWriter() (per-user rate limit, 429 RATE_LIMITED); createBoard enforces the board quota.
import { boardCreate } from '@/lib/validation';
import { requireUser } from '@/server/auth';
import { requireWriter } from '@/server/rateLimit';
import { getDb } from '@/server/db';
import { json, readJson, route } from '@/server/http';
import { createBoard, listBoards } from '@/server/services/boards';

export const GET = route(async () => {
  const user = await requireUser();
  return json(await listBoards(getDb(), user.id));
});

export const POST = route(async (req: Request) => {
  const user = await requireWriter();
  const input = boardCreate.parse(await readJson(req));
  return json(await createBoard(getDb(), user.id, input), 201);
});
