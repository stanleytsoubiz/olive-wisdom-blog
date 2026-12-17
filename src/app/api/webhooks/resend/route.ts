import { NextResponse } from 'next/server';
import { getResendWebhookSecret, suppressSubscriberByEmail } from '@/lib/db';

/**
 * POST /api/webhooks/resend — Resend event webhook (G1 layer 5:
 * webhook suppression).
 *
 * Resend signs webhooks with Svix. The signature is verified against the
 * RESEND_WEBHOOK_SECRET Worker secret before anything is trusted:
 *   signed content = `${svix-id}.${svix-timestamp}.${raw body}`
 *   key            = base64decode(secret without the `whsec_` prefix)
 *   signature      = HMAC-SHA256, base64, carried as `v1,<sig>` entries in
 *                    the `svix-signature` header; timestamp tolerance 5 min.
 *
 * Handled events:
 *   email.bounced    → subscriber marked `suppressed`
 *   email.complained → subscriber marked `suppressed`
 * Everything else is acknowledged and ignored. Fail-closed: no secret
 * configured → 503; bad signature → 400.
 */

export const dynamic = 'force-dynamic';

const TOLERANCE_SEC = 5 * 60;

function base64Decode(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function base64Encode(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

async function verifySvix(
  secret: string,
  id: string,
  timestamp: string,
  signatureHeader: string,
  body: string,
): Promise<boolean> {
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > TOLERANCE_SEC) return false;
  const keyBytes = base64Decode(secret.replace(/^whsec_/, ''));
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signed = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, signed));
  const expected = base64Encode(mac);
  return signatureHeader
    .split(' ')
    .map((part) => part.trim())
    .filter((part) => part.startsWith('v1,'))
    .some((part) => part.slice(3) === expected);
}

interface ResendEvent {
  type?: string;
  data?: {
    email_id?: string;
    to?: string[] | string;
    bounce?: { type?: string; message?: string };
  };
}

export async function POST(request: Request) {
  const secret = await getResendWebhookSecret();
  if (!secret) {
    return NextResponse.json({ error: 'webhook_not_configured' }, { status: 503 });
  }
  const id = request.headers.get('svix-id');
  const timestamp = request.headers.get('svix-timestamp');
  const signature = request.headers.get('svix-signature');
  const body = await request.text();
  if (!id || !timestamp || !signature || !(await verifySvix(secret, id, timestamp, signature, body))) {
    return NextResponse.json({ error: 'invalid_signature' }, { status: 400 });
  }

  let event: ResendEvent;
  try {
    event = JSON.parse(body) as ResendEvent;
  } catch {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }

  const type = event.type ?? '';
  if (type === 'email.bounced' || type === 'email.complained') {
    const to = Array.isArray(event.data?.to) ? event.data?.to[0] : event.data?.to;
    if (to) {
      await suppressSubscriberByEmail(to.toLowerCase(), type === 'email.bounced' ? 'bounced' : 'complained', {
        resend_email_id: event.data?.email_id ?? null,
        bounce_type: event.data?.bounce?.type ?? null,
        via: 'resend_webhook',
      });
    }
  }
  return NextResponse.json({ ok: true });
}

export async function GET() {
  return NextResponse.json({ error: 'method_not_allowed' }, { status: 405 });
}
