// UI language resolution. Two locales: zh-TW (default) and en. Precedence for a request:
// ?lang= query → `lang` cookie → Accept-Language → zh-TW. Pure helpers shared by the proxy,
// the server layout (reads headers) and the client (writes the cookie).
export type Locale = 'zh-TW' | 'en';

export const LOCALES: readonly Locale[] = ['zh-TW', 'en'];

export const LANG_COOKIE = 'lang';

export function parseLocale(v: string | null | undefined): Locale | null {
  return v === 'zh-TW' || v === 'en' ? v : null;
}

/**
 * Accept-Language: highest q first (ties keep header order); first zh* → zh-TW, en* → en.
 * Neither present: a non-empty header that is not just `*` → en, otherwise zh-TW.
 */
function fromAcceptLanguage(header: string | null | undefined): Locale {
  const items = (header ?? '')
    .split(',')
    .map((part, index) => {
      const [tag, ...params] = part.trim().split(';');
      const qParam = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      const q = qParam ? Number(qParam.slice(2)) : 1;
      return { tag: tag.trim().toLowerCase(), q: Number.isNaN(q) ? 0 : q, index };
    })
    .filter((i) => i.tag !== '' && i.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const { tag } of items) {
    if (tag.startsWith('zh')) return 'zh-TW';
    if (tag.startsWith('en')) return 'en';
  }
  return items.some((i) => i.tag !== '*') ? 'en' : 'zh-TW';
}

export function resolveLocale(input: {
  query?: string | null;
  cookie?: string | null;
  acceptLanguage?: string | null;
}): Locale {
  return (
    parseLocale(input.query) ?? parseLocale(input.cookie) ?? fromAcceptLanguage(input.acceptLanguage)
  );
}

function cookieValue(cookieHeader: string | null, name: string): string | null {
  for (const part of (cookieHeader ?? '').split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}

/** Locale for a server request: `lang` cookie, then Accept-Language (no query). */
export function localeFromHeaders(h: Headers): Locale {
  return resolveLocale({
    cookie: cookieValue(h.get('cookie'), LANG_COOKIE),
    acceptLanguage: h.get('accept-language'),
  });
}

export function htmlLang(l: Locale): 'zh-Hant' | 'en' {
  return l === 'en' ? 'en' : 'zh-Hant';
}
