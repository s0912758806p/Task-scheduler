import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '../proxy';
import { REQUEST_PATH_HEADER } from '@/lib/nextPath';

const FWD = `x-middleware-request-${REQUEST_PATH_HEADER}`;

describe('proxy', () => {
  it('?lang=en on /login: 302 to the same URL without lang, sets the cookie', () => {
    const res = proxy(new NextRequest('http://localhost:3000/login?lang=en'));
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('http://localhost:3000/login');
    expect(res.headers.get('set-cookie')).toMatch(/lang=en/);
  });
  it('keeps other query params', () => {
    const res = proxy(new NextRequest('http://localhost:3000/b/x?task=1&lang=zh-TW'));
    expect(res.headers.get('location')).toBe('http://localhost:3000/b/x?task=1');
  });
  it('takes the first lang and drops every lang param', () => {
    const res = proxy(new NextRequest('http://localhost:3000/focus?lang=en&a=1&lang=zh-TW'));
    expect(res.headers.get('location')).toBe('http://localhost:3000/focus?a=1');
    expect(res.headers.get('set-cookie')).toMatch(/lang=en/);
  });
  it('ignores an unknown lang', () => {
    const res = proxy(new NextRequest('http://localhost:3000/login?lang=fr'));
    expect(res.status).toBe(200);
    expect(res.headers.get('set-cookie')).toBeNull();
  });
  it('still forwards the path header for guarded pages, but not for /login', () => {
    expect(proxy(new NextRequest('http://localhost:3000/focus?x=1')).headers.get(FWD)).toBe('/focus?x=1');
    expect(proxy(new NextRequest('http://localhost:3000/login')).headers.get(FWD)).toBeNull();
  });
});
