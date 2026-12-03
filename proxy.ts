// Next.js proxy (formerly middleware). Two jobs:
// 1. `?lang=<zh-TW|en>` (first value wins; unknown values are ignored): 302 to the same URL with
//    every `lang` param removed and the `lang` cookie set (path=/, 1 year, SameSite=Lax, not
//    HttpOnly — same shape as the theme cookie). Runs on every page including /login, so a
//    shared link like /login?lang=en lands on a clean URL in that language.
// 2. For pages other than /login, copies the requested path + query into the REQUEST_PATH_HEADER
//    request header so the (app) layout guard can redirect signed-out users to
//    /login?next=<that path>. It does no auth checks itself; API routes and Next assets are
//    skipped by the matcher.
import { NextResponse, type NextRequest } from 'next/server';
import { LANG_COOKIE, parseLocale } from '@/lib/i18n/locale';
import { REQUEST_PATH_HEADER } from '@/lib/nextPath';

export function proxy(request: NextRequest) {
  const { nextUrl } = request;
  const lang = parseLocale(nextUrl.searchParams.get('lang'));
  if (lang) {
    const url = nextUrl.clone();
    url.searchParams.delete('lang');
    const res = NextResponse.redirect(url, 302);
    res.cookies.set(LANG_COOKIE, lang, { path: '/', maxAge: 31536000, sameSite: 'lax' });
    return res;
  }
  if (nextUrl.pathname === '/login') return NextResponse.next();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(REQUEST_PATH_HEADER, nextUrl.pathname + nextUrl.search);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ['/((?!api/|_next/|favicon\\.ico).*)'],
};
