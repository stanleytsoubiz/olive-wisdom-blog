import { NextResponse } from 'next/server';
import { getTurnstileSiteKey } from '@/lib/db';
import { LEAD_MAGNET_URL, MAIL_PAUSED } from '@/lib/mail-config';

/**
 * GET /api/subscribe-config — public subscribe configuration for the
 * footer form. The Turnstile site key is public by design; serving it from
 * the Worker env keeps the form self-gating: no key configured → the form
 * renders the 籌備中 notice instead of an unprotected signup box (the G1
 * hard gate: a public form never goes live before its bot defence).
 */

export const dynamic = 'force-dynamic';

export async function GET() {
  const siteKey = await getTurnstileSiteKey();
  return NextResponse.json({
    enabled: Boolean(siteKey),
    turnstileSiteKey: siteKey ?? null,
    mailPaused: MAIL_PAUSED,
    leadMagnetUrl: LEAD_MAGNET_URL,
  });
}
