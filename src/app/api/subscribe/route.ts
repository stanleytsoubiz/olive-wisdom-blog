import { NextResponse } from 'next/server';
import {
  createOrRefreshPendingSubscriber,
  getTurnstileSecretKey,
  lastConfirmationSentAt,
} from '@/lib/db';
import { sendConfirmationEmail } from '@/lib/confirm-send';

/**
 * POST /api/subscribe — newsletter subscribe entry (G1 five-layer defence,
 * rebuilt 2026-12-16 to the BNotes 定版 architecture; the previous
 * send-straight-to-active version was taken offline 2026-12-15).
 *
 *   Layer 1  Cloudflare Turnstile — verified server-side BEFORE any D1
 *            write. Fail-closed: no secret configured → 503, no writes.
 *   Layer 2  Honeypot (filled `website` field → fake success, no write)
 *            + per-IP rate limit (3 attempts / 10 min, in-memory).
 *   Layer 3  DOI — the write creates a `pending` row with a 7-day confirm
 *            token; only /api/confirm activates. Resends are cooled down
 *            (15 min per address) and token-rotated.
 *   Layer 4  Global caps — enforced inside sendConfirmationEmail()
 *            (30/day, 10/hour, counted from the D1 event log).
 *   Layer 5  Webhook suppression — /api/webhooks/resend marks bounced /
 *            complained addresses `suppressed`; this route never writes
 *            them back to pending.
 *
 * Every non-error answer is the same generic pending message, so the
 * endpoint reveals nothing about which addresses are on the list.
 */

export const dynamic = 'force-dynamic';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const RESEND_COOLDOWN_MS = 15 * 60 * 1000;

const ipHits = new Map<string, number[]>();
const IP_LIMIT = 3;
const IP_WINDOW_MS = 10 * 60 * 1000;

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const hits = (ipHits.get(ip) ?? []).filter((t) => now - t < IP_WINDOW_MS);
  hits.push(now);
  ipHits.set(ip, hits);
  return hits.length > IP_LIMIT;
}

async function verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean> {
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }).toString(),
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return data?.success === true;
  } catch {
    return false;
  }
}

const genericOk = () => NextResponse.json({ ok: true, status: 'pending' });

export async function POST(request: Request) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (rateLimited(ip)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: { email?: unknown; source?: unknown; website?: unknown; turnstile_token?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  // Layer 2a — honeypot: a filled hidden field means a bot. Answer with
  // the generic success and write nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return genericOk();
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return NextResponse.json({ error: 'invalid_email' }, { status: 400 });
  }
  const source = typeof body.source === 'string' ? body.source.slice(0, 40) : 'footer';

  // Layer 1 — Turnstile, fail-closed.
  const secret = await getTurnstileSecretKey();
  if (!secret) {
    return NextResponse.json({ error: 'subscribe_unavailable' }, { status: 503 });
  }
  const token = typeof body.turnstile_token === 'string' ? body.turnstile_token : '';
  if (!token || !(await verifyTurnstile(token, secret, ip))) {
    return NextResponse.json({ error: 'turnstile_failed' }, { status: 400 });
  }

  // Layer 3 — DOI pending write.
  let outcome;
  try {
    outcome = await createOrRefreshPendingSubscriber({
      email,
      source,
      ipCountry: request.headers.get('cf-ipcountry'),
    });
  } catch (err) {
    console.error('subscribe pending write failed:', err);
    return NextResponse.json({ error: 'subscribe_failed' }, { status: 500 });
  }
  if (outcome.kind === 'already_active' || outcome.kind === 'silent') {
    return genericOk();
  }

  // Resend cooldown: a confirmation sent <15 min ago is not re-sent.
  const lastSent = await lastConfirmationSentAt(outcome.row.id);
  if (lastSent && Date.now() - new Date(lastSent).getTime() < RESEND_COOLDOWN_MS) {
    return genericOk();
  }

  // Layer 4 lives inside sendConfirmationEmail (global caps).
  const send = await sendConfirmationEmail(outcome.row);
  if (!send.sent && !send.capped && 'paused' in send && send.paused) {
    // Mail paused (2026-12-25): the pending row is the collection result;
    // no confirmation email is sent. Client offers the lead magnet on-site.
    return genericOk();
  }
  if (!send.sent && !send.capped && 'error' in send) {
    console.error('confirmation send failed:', send.error);
    return NextResponse.json({ error: 'send_failed' }, { status: 502 });
  }
  return genericOk();
}

export async function GET() {
  return NextResponse.json({ error: 'method_not_allowed' }, { status: 405 });
}
