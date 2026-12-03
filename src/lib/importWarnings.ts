// Structured warnings returned by the two imports (POST /api/boards/:id/import and
// POST /api/import/local, field `warnings`). The server never words them; the client turns
// `code` (+ `limit`) into text (dictionary `importWarnings`). `row` is 1-based. Normalisation
// warnings count against the whole uploaded file / old localStorage task array. CYCLE_DROPPED counts
// among the rows that survived normalisation (skipped rows are not counted); in the legacy
// multi-board import that is within the group of rows of the one board being imported, so its
// `row` is not comparable with the other warnings' `row` there.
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
