import { MAIL_PAUSED } from '@/lib/mail-config';
import {
  countSubscriberEventsSince,
  getResendApiKey,
  recordSubscriberEvent,
  type PendingSubscriberRow,
} from '@/lib/db';

/**
 * confirm-send.ts — the single choke point for DOI confirmation emails
 * (G1 layer 4, copied from the BNotes ratelimit deployment package).
 *
 * EVERY confirmation send goes through sendConfirmationEmail(). Before
 * Resend is called, the global volume caps are counted from D1
 * `subscriber_events` — the same table every successful send records into:
 *
 *   - UTC-day cap:  30 confirmation sends per UTC day
 *   - Hourly cap:   10 confirmation sends per rolling hour
 *
 * The counts include only real sends (`confirmation_sent`); a capped
 * attempt records `confirmation_capped` and does NOT call Resend, so the
 * counts cannot be inflated by the attempts they block. The subscriber
 * stays `pending` with its token intact — the next subscribe attempt
 * after the window resets re-sends through this same function.
 *
 * The Resend call carries Idempotency-Key `confirm/<subscriber_id>/<token>`
 * so a retried send for the same token can never deliver twice.
 */

export const CONFIRM_DAILY_CAP = 30;
export const CONFIRM_HOURLY_CAP = 10;

const FROM = '知橄生活 <newsletter@olive-wisdom.com>';
const SITE = 'https://olive-wisdom.com';

export type ConfirmationSendResult =
  | { sent: true; resendId: string | null }
  | { sent: false; capped: true }
  | { sent: false; capped: false; paused: true }
  | { sent: false; capped: false; error: string };

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function confirmationEmail(confirmUrl: string): { subject: string; html: string; text: string } {
  const subject = '請確認訂閱知橄生活電子報';
  const text = [
    '你好，',
    '',
    '謝謝你訂閱知橄生活電子報。請在 7 天內點擊下面的連結，確認你的訂閱：',
    '',
    confirmUrl,
    '',
    '確認後，你會先收到一封歡迎信，之後陸續收到每週判讀案例與新文通知。',
    '',
    '如果這不是你本人訂閱的，請忽略這封信，不需要任何動作，也不會再收到後續信件。',
    '',
    '— 知橄生活 Olive Wisdom',
    SITE,
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#F9F5EB;font-family:-apple-system,'PingFang TC','Microsoft JhengHei',sans-serif;color:#2b2b26;">
<main style="max-width:560px;margin:0 auto;padding:40px 28px;">
<p style="margin:0 0 6px;font-size:19px;font-weight:bold;letter-spacing:3px;color:#476533;">知橄生活</p>
<p style="margin:0 0 24px;font-size:12px;letter-spacing:2px;color:#8a8464;">OLIVE WISDOM</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.5;">請確認你的訂閱</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.9;">謝謝你訂閱知橄生活電子報。請在 7 天內點擊下方按鈕，確認你的訂閱：</p>
<p style="margin:24px 0;"><a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#476533;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 28px;border-radius:8px;">確認訂閱</a></p>
<p style="margin:0 0 16px;font-size:13px;line-height:1.8;color:#5c584a;">按鈕無法點擊時，請複製這條連結到瀏覽器開啟：<br><a href="${escapeHtml(confirmUrl)}" style="color:#476533;word-break:break-all;">${escapeHtml(confirmUrl)}</a></p>
<p style="margin:0;font-size:13px;line-height:1.8;color:#5c584a;">確認後，你會先收到一封歡迎信。如果這不是你本人訂閱的，請忽略這封信，不需要任何動作。</p>
<p style="margin:28px 0 0;font-size:13px;color:#8a8464;">— 知橄生活 Olive Wisdom<br><a href="${SITE}" style="color:#476533;">olive-wisdom.com</a></p>
</main></body></html>`;
  return { subject, html, text };
}

export async function sendConfirmationEmail(row: PendingSubscriberRow): Promise<ConfirmationSendResult> {
  // Mail pause (2026-12-25, see src/lib/mail-config.ts): collect-only mode.
  // The pending row and its token stay intact; nothing calls Resend.
  if (MAIL_PAUSED) {
    await recordSubscriberEvent(row.id, 'confirmation_paused', { reason: 'mail_paused' });
    return { sent: false, capped: false, paused: true };
  }
  const apiKey = await getResendApiKey();
  if (!apiKey) return { sent: false, capped: false, error: 'resend_not_configured' };

  // ── Global caps (layer 4), counted from the D1 event log ──
  const now = new Date();
  const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();
  const hourStart = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const [sentToday, sentHour] = await Promise.all([
    countSubscriberEventsSince(['confirmation_sent'], utcDayStart),
    countSubscriberEventsSince(['confirmation_sent'], hourStart),
  ]);
  if (sentToday >= CONFIRM_DAILY_CAP || sentHour >= CONFIRM_HOURLY_CAP) {
    await recordSubscriberEvent(row.id, 'confirmation_capped', {
      sent_today: sentToday,
      sent_hour: sentHour,
      daily_cap: CONFIRM_DAILY_CAP,
      hourly_cap: CONFIRM_HOURLY_CAP,
    });
    return { sent: false, capped: true };
  }

  const confirmUrl = `${SITE}/api/confirm/?token=${encodeURIComponent(row.confirmToken)}`;
  const { subject, html, text } = confirmationEmail(confirmUrl);

  let resendId: string | null = null;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `confirm/${row.id}/${row.confirmToken}`,
      },
      body: JSON.stringify({ from: FROM, to: [row.email], subject, html, text }),
    });
    const data = (await res.json().catch(() => null)) as { id?: string; message?: string } | null;
    if (!res.ok) {
      return { sent: false, capped: false, error: data?.message ?? `resend_http_${res.status}` };
    }
    resendId = data?.id ?? null;
  } catch (err) {
    return { sent: false, capped: false, error: err instanceof Error ? err.message : 'resend_fetch_failed' };
  }

  await recordSubscriberEvent(row.id, 'confirmation_sent', {
    resend_id: resendId,
    provider: 'resend',
    resubscribe: row.isResubscribe || undefined,
  });
  return { sent: true, resendId };
}

/** The welcome email, sent once right after a successful confirmation.
 *  Carries the RFC 8058 one-click unsubscribe headers every newsletter
 *  send on this site uses. Failures are recorded but never block the
 *  confirmation itself. */
export async function sendWelcomeEmail(subscriber: { id: string; email: string }): Promise<void> {
  // Mail pause (2026-12-25): confirmation still activates the row, but no
  // welcome email is sent while MAIL_PAUSED is on.
  if (MAIL_PAUSED) {
    await recordSubscriberEvent(subscriber.id, 'welcome_paused', { reason: 'mail_paused' });
    return;
  }
  const apiKey = await getResendApiKey();
  if (!apiKey) return;
  const unsubscribeUrl = `${SITE}/api/unsubscribe/?id=${subscriber.id}`;
  const coaUrl = `${SITE}/blog/coa-complete-reading-guide-olive-oil/`;
  const subject = '歡迎加入知橄生活：先從一張檢驗報告讀起';
  const text = [
    '你好，',
    '',
    '你的訂閱已確認完成，歡迎加入知橄生活。',
    '',
    '我們只做一件事：把橄欖油的檢驗數據與研究證據，翻譯成你買油、用油時真正用得上的判讀。',
    '',
    `第一步，建議先讀這篇——如何讀懂一張橄欖油檢驗報告（CoA）：`,
    coaUrl,
    '',
    '之後你會陸續收到每週判讀案例與新文先行通知。',
    '',
    '— 知橄生活 Olive Wisdom',
    SITE,
    '',
    `退訂：${unsubscribeUrl}`,
  ].join('\n');
  const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#F9F5EB;font-family:-apple-system,'PingFang TC','Microsoft JhengHei',sans-serif;color:#2b2b26;">
<main style="max-width:560px;margin:0 auto;padding:40px 28px;">
<p style="margin:0 0 6px;font-size:19px;font-weight:bold;letter-spacing:3px;color:#476533;">知橄生活</p>
<p style="margin:0 0 24px;font-size:12px;letter-spacing:2px;color:#8a8464;">OLIVE WISDOM</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.5;">歡迎加入知橄生活</h1>
<p style="margin:0 0 16px;font-size:15px;line-height:1.9;">你的訂閱已確認完成。我們只做一件事：把橄欖油的檢驗數據與研究證據，翻譯成你買油、用油時真正用得上的判讀。</p>
<p style="margin:0 0 16px;font-size:15px;line-height:1.9;">第一步，建議先讀這篇：</p>
<p style="margin:24px 0;"><a href="${coaUrl}" style="display:inline-block;background:#476533;color:#ffffff;text-decoration:none;font-size:15px;font-weight:bold;padding:12px 28px;border-radius:8px;">如何讀懂一張橄欖油檢驗報告（CoA）</a></p>
<p style="margin:0;font-size:13px;line-height:1.8;color:#5c584a;">之後你會陸續收到每週判讀案例與新文先行通知。</p>
<p style="margin:28px 0 0;font-size:13px;color:#8a8464;">— 知橄生活 Olive Wisdom<br><a href="${SITE}" style="color:#476533;">olive-wisdom.com</a></p>
<p style="margin:20px 0 0;font-size:12px;color:#8a8464;">不想再收到？<a href="${unsubscribeUrl}" style="color:#476533;">一鍵退訂</a></p>
</main></body></html>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `welcome/${subscriber.id}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [subscriber.email],
        subject,
        html,
        text,
        headers: {
          'List-Unsubscribe': `<${unsubscribeUrl}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        },
      }),
    });
    const data = (await res.json().catch(() => null)) as { id?: string } | null;
    await recordSubscriberEvent(subscriber.id, 'welcome_sent', {
      resend_id: res.ok ? (data?.id ?? null) : null,
      provider: 'resend',
      http_status: res.status,
    });
  } catch (err) {
    await recordSubscriberEvent(subscriber.id, 'welcome_failed', {
      error: err instanceof Error ? err.message : 'fetch_failed',
    });
  }
}
