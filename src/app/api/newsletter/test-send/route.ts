import { NextResponse } from 'next/server';
import { MAIL_PAUSED } from '@/lib/mail-config';
import {
  findTestSend,
  getResendApiKey,
  getSubscriberById,
  recordTestSend,
  type SubscriberRow,
} from '@/lib/db';
import { ISSUE_001_HTML, ISSUE_001_SUBJECT, ISSUE_001_TEXT } from '@/data/newsletter-issue-001';

/**
 * POST/GET /api/newsletter/test-send?id=<subscriber uuid> — ring 3 proof.
 *
 * Sends newsletter issue 001 (the reviewed sample) through Resend to ONE
 * test subscriber, so the sending ring can be verified end to end without
 * touching the real list. Hard limits, by design:
 *  - The recipient must be a subscribers row with source = 'test' and
 *    status = 'active'. Any other row (including both real subscribers)
 *    is refused with the same neutral 404 as an unknown id.
 *  - The row's UUID is the capability, exactly like /api/unsubscribe.
 *  - One send per issue per subscriber: a recorded `test_sent` event
 *    blocks re-sends (POST answers 409 with the original Resend id).
 * POST sends and records the Resend message id as a `test_sent` event.
 * GET reports that recorded send plus Resend's current `last_event`
 * (e.g. delivered) for the same message id.
 * The API key comes from the RESEND_API_KEY Worker secret and is never
 * logged or returned.
 */

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISSUE = '001';
const FROM = '知橄生活 <newsletter@olive-wisdom.com>';
const SITE = 'https://olive-wisdom.com';

type Guard =
  | { ok: true; subscriber: SubscriberRow }
  | { ok: false; response: NextResponse };

async function guard(request: Request): Promise<Guard> {
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !UUID_RE.test(id)) {
    return { ok: false, response: NextResponse.json({ error: 'invalid' }, { status: 400 }) };
  }
  let subscriber: SubscriberRow | null;
  try {
    subscriber = await getSubscriberById(id);
  } catch (err) {
    console.error('test-send lookup failed:', err);
    return { ok: false, response: NextResponse.json({ error: 'internal' }, { status: 500 }) };
  }
  // Neutral 404 for unknown ids and for any row that is not an active test
  // row — the endpoint reveals nothing about the real list.
  if (!subscriber || subscriber.source !== 'test' || subscriber.status !== 'active') {
    return { ok: false, response: NextResponse.json({ error: 'not_found' }, { status: 404 }) };
  }
  return { ok: true, subscriber };
}

export async function POST(request: Request) {
  // Mail pause (2026-12-25, see src/lib/mail-config.ts): no sends at all,
  // including this single-recipient test path. GET status reads stay open.
  if (MAIL_PAUSED) {
    return NextResponse.json({ error: 'mail_paused' }, { status: 503 });
  }
  const g = await guard(request);
  if (!g.ok) return g.response;
  const { subscriber } = g;

  const prior = await findTestSend(subscriber.id, ISSUE);
  if (prior) {
    return NextResponse.json(
      { error: 'already_sent', resend_id: prior.resendId, sent_at: prior.sentAt },
      { status: 409 },
    );
  }

  const apiKey = await getResendApiKey();
  if (!apiKey) {
    console.error('test-send: RESEND_API_KEY is not configured');
    return NextResponse.json({ error: 'not_configured' }, { status: 500 });
  }

  const unsubscribeUrl = `${SITE}/api/unsubscribe?id=${subscriber.id}`;
  const html = ISSUE_001_HTML.replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribeUrl);
  const text = ISSUE_001_TEXT.replaceAll('{{UNSUBSCRIBE_URL}}', unsubscribeUrl);

  let res: Response;
  try {
    res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM,
        to: [subscriber.email],
        subject: ISSUE_001_SUBJECT,
        html,
        text,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    });
  } catch (err) {
    console.error('test-send: Resend request failed:', err);
    return NextResponse.json({ error: 'resend_unreachable' }, { status: 502 });
  }

  const body = (await res.json().catch(() => null)) as { id?: string } | null;
  if (!res.ok || !body?.id) {
    // Surface Resend's own error body as evidence; nothing is recorded, so
    // the send can be retried once the cause is fixed.
    console.error('test-send: Resend rejected the send:', res.status, JSON.stringify(body));
    return NextResponse.json({ error: 'resend_error', status: res.status, resend: body }, { status: 502 });
  }

  await recordTestSend(subscriber.id, ISSUE, body.id);
  return NextResponse.json(
    { ok: true, resend_id: body.id, to: subscriber.email, issue: ISSUE },
    { status: 200 },
  );
}

export async function GET(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const { subscriber } = g;

  const record = await findTestSend(subscriber.id, ISSUE);
  if (!record) {
    return NextResponse.json({ error: 'not_sent' }, { status: 404 });
  }

  const apiKey = await getResendApiKey();
  if (!apiKey) {
    return NextResponse.json({ error: 'not_configured' }, { status: 500 });
  }

  let res: Response;
  try {
    res = await fetch(`https://api.resend.com/emails/${record.resendId}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
  } catch (err) {
    console.error('test-send status: Resend request failed:', err);
    return NextResponse.json({ error: 'resend_unreachable' }, { status: 502 });
  }
  const body = (await res.json().catch(() => null)) as { last_event?: string; to?: string[] } | null;
  if (!res.ok || !body) {
    console.error('test-send status: Resend lookup failed:', res.status, JSON.stringify(body));
    return NextResponse.json({ error: 'resend_error', status: res.status, resend: body }, { status: 502 });
  }

  return NextResponse.json(
    {
      ok: true,
      resend_id: record.resendId,
      to: subscriber.email,
      issue: ISSUE,
      sent_at: record.sentAt,
      last_event: body.last_event ?? null,
    },
    { status: 200 },
  );
}
