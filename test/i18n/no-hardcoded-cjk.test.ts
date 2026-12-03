// Leak gate: no Chinese/Japanese/Korean (or full-width) characters in source code outside the files
// that own Chinese text. Comments are ignored (they may be in Chinese); string literals, template
// literals and JSX text are not. A new UI string must go through the dictionaries
// (src/lib/i18n/messages), never into a component. Each allowlist entry says why it may have CJK.
// Covered: CJK punctuation, kana, CJK Ext-A + ideographs, Hangul syllables, full-width forms.
// Known limitation: the comment stripper is not a JS parser, so `//` inside a regex literal or in
// JSX text is taken as the start of a comment and the rest of that line is not scanned.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
// CJK symbols/punctuation, kana, CJK Ext-A, CJK ideographs, Hangul syllables, full-width forms.
const CJK = /[　-〿぀-ヿ㐀-䶿一-鿿가-힯＀-￯]/;

/** Files allowed to contain CJK, with the reason. Everything else must stay clean. */
const ALLOW: Record<string, string> = {
  'src/lib/i18n/messages/zh-TW.ts': 'the Traditional Chinese dictionary',
  'src/lib/i18n/samples/zh-TW.ts': 'Traditional Chinese sample tasks',
  'app/privacy/PrivacyZh.tsx': 'the Traditional Chinese privacy policy',
  'src/lib/quickAddParser.ts': 'parses Chinese quick-add keywords (明天, 下週…) on purpose',
  'src/lib/dates.ts': 'formats and parses Chinese weekday/date words on purpose',
  'src/server/services/guests.ts': 'GUEST_NAME stays 訪客 in the database (existing data)',
  'src/server/services/boards.ts': 'DEFAULT_BOARD_NAMES holds the default board name per language (我的看板 / My board); existing boards keep 我的看板 in the database',
};

const SCAN_ROOTS = ['app', 'src'];
const SCAN_FILES = ['proxy.ts'];

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

/**
 * The source with comments blanked, line by line (line numbers preserved). Understands '…', "…",
 * `…${…}…`, // and block comments, so `//` inside a string (a URL) is not a comment. Single and
 * double quoted strings end at the line break (so an apostrophe in JSX text cannot swallow the file).
 */
export function stripComments(src: string): string[] {
  type Ctx = { kind: 'code'; depth: number } | { kind: 'tpl' };
  const stack: Ctx[] = [{ kind: 'code', depth: 0 }];
  let quote: "'" | '"' | null = null;
  let block = false;
  const lines: string[] = [];
  for (const line of src.split('\n')) {
    let out = '';
    quote = null; // ' and " never span lines
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      const n = line[i + 1];
      const top = stack[stack.length - 1];
      if (block) {
        if (c === '*' && n === '/') {
          block = false;
          i++;
        }
        continue;
      }
      if (quote) {
        out += c;
        if (c === '\\') {
          if (n !== undefined) out += n;
          i++;
        } else if (c === quote) quote = null;
        continue;
      }
      if (top.kind === 'tpl') {
        out += c;
        if (c === '\\') {
          if (n !== undefined) out += n;
          i++;
        } else if (c === '`') stack.pop();
        else if (c === '$' && n === '{') {
          out += n;
          i++;
          stack.push({ kind: 'code', depth: 0 });
        }
        continue;
      }
      // code
      if (c === '/' && n === '/') break; // rest of the line is a comment
      if (c === '/' && n === '*') {
        block = true;
        i++;
        continue;
      }
      if (c === "'" || c === '"') quote = c;
      else if (c === '`') stack.push({ kind: 'tpl' });
      else if (c === '{') top.depth++;
      else if (c === '}') {
        if (top.depth === 0 && stack.length > 1) stack.pop(); // end of ${ … }
        else top.depth--;
      }
      out += c;
    }
    lines.push(out);
  }
  return lines;
}

export function findCjk(src: string): number[] {
  return stripComments(src).flatMap((l, i) => (CJK.test(l) ? [i + 1] : []));
}

describe('stripComments / findCjk (self-test)', () => {
  it('reports CJK in a string literal', () => {
    expect(findCjk(`const a = '你好';`)).toEqual([1]);
  });
  it('ignores CJK that is only in comments', () => {
    expect(findCjk(`// 你好\n/* 你好\n再見 */\nconst a = 1; // 你好\n{/* 你好 */}`)).toEqual([]);
  });
  it('does not treat // inside a string as a comment (URL, then CJK)', () => {
    expect(findCjk(`const u = 'https://example.com/你好';`)).toEqual([1]);
    expect(findCjk(`const u = 'https://example.com'; const s = '你好';`)).toEqual([1]);
  });
  it('reports CJK in template literals, including inside ${ }', () => {
    expect(findCjk('const a = `x ${y} 你好`;')).toEqual([1]);
    expect(findCjk('const a = `x ${f({ k: 1 }) + "你好"}`;')).toEqual([1]);
    expect(findCjk('const a = `// 你好`;')).toEqual([1]);
  });
  it('reports kana, Hangul and CJK Extension A', () => {
    expect(findCjk(`const a = 'ひらがな';`)).toEqual([1]);
    expect(findCjk(`const a = 'カタカナ';`)).toEqual([1]);
    expect(findCjk(`const a = '한글';`)).toEqual([1]);
    expect(findCjk(`const a = '\u3400㐀';`)).toEqual([1]);
  });
  it('reports full-width punctuation', () => {
    expect(findCjk(`const a = 'a，b';`)).toEqual([1]);
  });
  it('a trailing comment after code is dropped, a string before it is kept', () => {
    expect(findCjk(`const a = 'x'; // 「最後更新」`)).toEqual([]);
    expect(findCjk(`const a = '你'; // note`)).toEqual([1]);
  });
});

describe('no hard-coded CJK outside the allowlist', () => {
  const files = [
    ...SCAN_ROOTS.flatMap((r) => listFiles(join(ROOT, r))),
    ...SCAN_FILES.map((f) => join(ROOT, f)),
  ].map((p) => relative(ROOT, p).split('\\').join('/'));

  it('scans enough files (a wrong glob must fail, not pass)', () => {
    expect(files.length).toBeGreaterThanOrEqual(60);
  });

  it('every allowlisted file exists and really contains CJK (drop stale entries)', () => {
    for (const f of Object.keys(ALLOW)) {
      expect(files, `${f} is not scanned`).toContain(f);
      expect(findCjk(readFileSync(join(ROOT, f), 'utf8')).length, `${f} no longer needs its allowlist entry`).toBeGreaterThan(0);
    }
  });

  it('has no CJK in code', () => {
    const leaks: string[] = [];
    for (const f of files) {
      if (f in ALLOW) continue;
      for (const line of findCjk(readFileSync(join(ROOT, f), 'utf8'))) leaks.push(`${f}:${line}`);
    }
    expect(leaks, `CJK text in code (move it into src/lib/i18n/messages):\n${leaks.join('\n')}`).toEqual([]);
  });
});
