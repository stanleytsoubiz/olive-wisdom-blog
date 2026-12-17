import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

/**
 * HTTP → HTTPS canonical redirect (added 2026-12-16, full-gap refine wave).
 *
 * The zone-level "Always Use HTTPS" toggle is not available to the API
 * tokens this project deploys with, and plain http://olive-wisdom.com/
 * answered 200 — an SEO/GEO canonical leak (duplicate scheme versions of
 * every page). The redirect lives in code instead: production hostnames
 * arriving over http are 301'd to the identical https URL. Preview and
 * local hosts are untouched.
 */
const PROD_HOSTS = new Set(['olive-wisdom.com', 'www.olive-wisdom.com']);

export function middleware(request: NextRequest) {
  const host = request.headers.get('host') ?? '';
  if (PROD_HOSTS.has(host) && request.nextUrl.protocol === 'http:') {
    const url = request.nextUrl.clone();
    url.protocol = 'https:';
    return NextResponse.redirect(url, 301);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
