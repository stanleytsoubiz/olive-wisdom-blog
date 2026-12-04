import { NextResponse } from 'next/server';
import { insertContactMessage } from '@/lib/db';

/**
 * POST /api/contact — contact form submissions, written to Cloudflare D1.
 *
 * Replaces the old browser -> Supabase PostgREST direct write (anon key).
 * Server-side defences, in order:
 *  1. Honeypot: the hidden `website` field is filled only by bots. Return a
 *     fake success and write nothing, so bots cannot tell they were caught.
 *  2. Field validation with hard length caps (the old flow relied on the
 *     browser's `required` attribute only).
 *  3. Prepared-statement insert via src/lib/db.ts.
 * Error responses carry generic codes only — no internal details leak.
 */

export const dynamic = 'force-dynamic';

const NAME_MAX = 100;
const EMAIL_MAX = 254;
const MESSAGE_MAX = 5000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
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

  const name = typeof data.name === 'string' ? data.name.trim() : '';
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : '';
  const message = typeof data.message === 'string' ? data.message.trim() : '';

  if (
    name.length < 1 ||
    name.length > NAME_MAX ||
    email.length < 1 ||
    email.length > EMAIL_MAX ||
    !EMAIL_RE.test(email) ||
    message.length < 1 ||
    message.length > MESSAGE_MAX
  ) {
    return NextResponse.json({ error: 'validation_failed' }, { status: 400 });
  }

  try {
    await insertContactMessage({ name, email, message });
  } catch (err) {
    console.error('contact insert failed:', err);
    return NextResponse.json({ error: 'internal' }, { status: 500 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
