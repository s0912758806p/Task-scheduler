import { describe, expect, it } from 'vitest';
import { en, getMessages, zhTW } from '@/lib/i18n/messages';

const CJK = /[　-〿一-鿿＀-￯]/;

type Tree = { [k: string]: unknown };

function walk(a: unknown, b: unknown, path: string, visit: (path: string, a: unknown, b: unknown) => void) {
  if (a !== null && typeof a === 'object') {
    const ao = a as Tree;
    const bo = (b ?? {}) as Tree;
    expect(Object.keys(bo).sort(), `keys at ${path || '<root>'}`).toEqual(Object.keys(ao).sort());
    for (const k of Object.keys(ao)) walk(ao[k], bo[k], path ? `${path}.${k}` : k, visit);
  } else visit(path, a, b);
}

describe('messages', () => {
  it('en and zhTW have identical key sets, matching function arity', () => {
    walk(zhTW, en, '', (path, z, e) => {
      expect(typeof e, path).toBe(typeof z);
      if (typeof z === 'function') expect((e as () => string).length, path).toBe((z as () => string).length);
    });
  });

  it('en contains no CJK text (except the two language-switch labels)', () => {
    walk(en, en, '', (path, v) => {
      // The language-switch labels name the other language in its own script (from zh-TW.ts).
      if (path === 'common.switchLanguage' || path === 'palette.switchLanguage') return;
      const s = typeof v === 'function' ? (v as (...a: number[]) => string)(1, 2, 3) : v;
      expect(typeof s, path).toBe('string');
      expect(CJK.test(s as string), `${path}: ${s}`).toBe(false);
    });
  });

  it('getMessages picks the dictionary by locale', () => {
    expect(getMessages('zh-TW')).toBe(zhTW);
    expect(getMessages('en')).toBe(en);
  });
});
