import { NextResponse } from 'next/server';
import { subscribeEmail } from '@/lib/db';

/**
 * POST /api/subscribe — newsletter signup, written to Cloudflare D1.
 *
 * Closed-loop ring 1 (訂閱入口 → 名單入庫). Same defence shape as
 * /api/contact:
 *  1. Honeypot: the hidden `website` field is filled only by bots. Return a
 *     fake success and write nothing.
 *  2. Server-side email validation (the browser's type=email is not proof).
 *  3. Idempotent prepared-statement write via src/lib/db.ts — a repeat
 *     signup for an already-active address returns the same success shape,
 *     so the endpoint cannot be used to enumerate the list.
 * The `source` field is allow-listed so event metadata stays meaningful.
 * Error responses carry generic codes only.
 */

export const dynamic = 'force-dynamic';

const EMAIL_MAX = 254;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ALLOWED_SOURCES = new Set(['footer', 'article', 'test']);

/**
 * PAUSED 2026-12-15 — signups closed. The live form wrote straight to
 * `active` with no DOI and no Turnstile-first defence, which does not meet
 * the blueprint G1 standard (five-layer defence). The footer form is
 * removed and this endpoint refuses all posts (503, nothing written) until
 * the capture layer is rebuilt to G1 and verified end to end. Existing
 * subscriber rows are untouched. Restart = remove the flag below.
 * Record: goals/olive-wisdom-com/hidden_files/訂閱表單鏈路查證-2026-12-15.md
 */
const SUBSCRIBE_PAUSED = true;

export async function POST(request: Request) {
  if (SUBSCRIBE_PAUSED) {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }
  const data = (body ?? {}) as Record<string, unknown>;

  if (typeof data.website === 'string' && data.website.trim().length > 0) {
    return NextResponse.json({ ok: true }, { status: 200 });
  }

  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (email.length < 1 || email.length > EMAIL_MAX || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 400 });
  }

  const source =
    typeof data.source === 'string' && ALLOWED_SOURCES.has(data.source) ? data.source : 'footer';
  const ipCountry = request.headers.get('cf-ipcountry');

  try {
    await subscribeEmail({ email, source, ipCountry });
  } catch (err) {
    console.error('subscribe write failed:', err);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
