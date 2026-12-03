// Structured warnings returned by the two imports (POST /api/boards/:id/import and
// POST /api/import/local, field `warnings`). The server never words them; the client turns
// `code` (+ `limit`) into text. `row` is 1-based: the row's place in the uploaded file / the old
// localStorage task array (for CYCLE_DROPPED, among the rows that survived normalisation).
// `limit` is present only on the *_TRUNCATED codes (the cap that was applied).
export type ImportWarningCode =
  | 'INVALID_ROW' // not an object → skipped
  | 'MISSING_TITLE' // blank or missing title → skipped
  | 'TITLE_TRUNCATED'
  | 'DESCRIPTION_TRUNCATED'
  | 'INVALID_STATUS' // → todo
  | 'INVALID_PRIORITY' // → 2 (medium)
  | 'INVALID_DUE_DATE' // → cleared
  | 'SUBTASKS_TRUNCATED'
  | 'TAGS_TRUNCATED'
  | 'DEPENDENCIES_TRUNCATED'
  | 'CYCLE_DROPPED'; // a dependency edge that closed a cycle was removed

export interface ImportWarning {
  code: ImportWarningCode;
  row: number;
  limit?: number;
}
