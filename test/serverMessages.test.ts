// Source scan: every `new ApiError(` / `new APIError(` call in the server code (src/server, plus
// src/lib/legacy.ts and src/lib/validation.ts, which also throw) carries an English message — no
// CJK characters — since the client shows text by `code` only (spec 2026-12-03-english-ui §6).
// Comments are stripped first; a call's arguments may span lines; an UPPER_CASE constant used in
// the call (e.g. a shared message) is checked through its `const X = …;` initializer in the same
// file. Finding fewer than 15 calls fails the test, so a broken scanner cannot pass silently.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

/** Removes // and /* *\/ comments, leaving string and template literals intact. */
function stripComments(src: string): string {
  let out = '';
  let quote: string | null = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quote) {
      out += c;
      if (c === '\\') out += src[++i] ?? '';
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') i++;
      out += '\n';
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      i = end === -1 ? src.length : end + 1;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') quote = c;
    out += c;
  }
  return out;
}

/** Text of each `new ApiError(…)` / `new APIError(…)` call, from `new` to its closing paren. */
function findCalls(src: string): string[] {
  const calls: string[] = [];
  const re = /new\s+(?:ApiError|APIError)\s*\(/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let depth = 0;
    let quote: string | null = null;
    let i = m.index + m[0].length - 1;
    for (; i < src.length; i++) {
      const c = src[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') quote = c;
      else if (c === '(') depth++;
      else if (c === ')' && --depth === 0) break;
    }
    calls.push(src.slice(m.index, i + 1));
  }
  return calls;
}

const files = [
  ...walk(join(ROOT, 'src/server')),
  join(ROOT, 'src/lib/legacy.ts'),
  join(ROOT, 'src/lib/validation.ts'),
];

const scanned = files.flatMap((file) => {
  const src = stripComments(readFileSync(file, 'utf8'));
  return findCalls(src).map((call) => {
    // Pull in UPPER_CASE constants the call refers to, e.g. a shared message.
    const consts = [...new Set(call.match(/\b[A-Z][A-Z0-9_]{2,}\b/g) ?? [])].flatMap((name) => {
      const decl = new RegExp(`const\\s+${name}\\s*(?::[^=]+)?=([\\s\\S]*?);`).exec(src);
      return decl ? [decl[1]] : [];
    });
    return { file: relative(ROOT, file), text: [call, ...consts].join('\n') };
  });
});

describe('server error messages', () => {
  it('finds the ApiError / APIError calls (scanner sanity check)', () => {
    expect(scanned.length).toBeGreaterThanOrEqual(15);
  });

  it('never put CJK text in an ApiError / APIError message', () => {
    const offenders = scanned.filter((c) => CJK.test(c.text)).map((c) => `${c.file}: ${c.text}`);
    expect(offenders).toEqual([]);
  });

  it('scanner helpers: comments stripped, multi-line calls captured whole', () => {
    const src = "// new ApiError(1, 'X', '中')\nconst u = 'https://x'; throw new ApiError(\n  400,\n  'A',\n  `b (${f(1)})`,\n);";
    const calls = findCalls(stripComments(src));
    expect(calls).toEqual(["new ApiError(\n  400,\n  'A',\n  `b (${f(1)})`,\n)"]);
  });
});
