import { NextResponse } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import { confirmSubscriberByToken } from '@/lib/db';
import { sendWelcomeEmail } from '@/lib/confirm-send';

/**
 * GET /api/confirm?token=<uuid> — DOI activation (G1 layer 3).
 *
 * The token is the bearer capability mailed by sendConfirmationEmail().
 * A valid pending token flips the row to `active`, clears the token, and
 * triggers the welcome email in the background. Every failure renders the
 * same neutral page — the endpoint confirms nothing about the list.
 */

export const dynamic = 'force-dynamic';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function page(title: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}｜知橄生活</title></head>
<body style="margin:0;background:#F9F5EB;font-family:-apple-system,'PingFang TC','Microsoft JhengHei',sans-serif;color:#2b2b26;">
<main style="max-width:520px;margin:12vh auto;padding:40px 32px;background:#ffffff;border:1px solid #ddd8c4;border-radius:8px;text-align:center;">
<p style="margin:0 0 8px;font-size:20px;font-weight:bold;letter-spacing:3px;color:#476533;">知橄生活</p>
<h1 style="margin:0 0 16px;font-size:22px;">${title}</h1>
<p style="margin:0;font-size:15px;line-height:1.9;">${message}</p>
<p style="margin:24px 0 0;font-size:14px;"><a href="https://olive-wisdom.com/" style="color:#476533;">回知橄生活首頁</a></p>
</main></body></html>`;
}

function htmlResponse(html: string): NextResponse {
  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get('token');
  if (!token || !UUID_RE.test(token)) {
    return htmlResponse(page('連結無法使用', '這個確認連結無效或已處理過。若你還沒完成訂閱，請回知橄生活網站重新訂閱一次。'));
  }
  let outcome;
  try {
    outcome = await confirmSubscriberByToken(token);
  } catch (err) {
    console.error('confirm write failed:', err);
    return htmlResponse(page('連結無法使用', '這個確認連結無效或已處理過。若你還沒完成訂閱，請回知橄生活網站重新訂閱一次。'));
  }
  if (outcome.kind === 'confirmed') {
    // Welcome email in the background; the page answers immediately.
    try {
      const { ctx } = await getCloudflareContext({ async: true });
      ctx.waitUntil(sendWelcomeEmail({ id: outcome.id, email: outcome.email }));
    } catch {
      // No execution context (should not happen in production): send inline.
      await sendWelcomeEmail({ id: outcome.id, email: outcome.email });
    }
    return htmlResponse(
      page('訂閱完成，歡迎加入', '你的訂閱已確認完成。歡迎信正在寄出的路上，之後你會陸續收到每週判讀案例與新文先行通知。'),
    );
  }
  if (outcome.kind === 'already_active') {
    return htmlResponse(page('你已經完成訂閱', '這個信箱已經是訂閱狀態，不需要重複確認。歡迎信與判讀信會陸續寄到你的信箱。'));
  }
  if (outcome.kind === 'expired') {
    return htmlResponse(page('確認連結已過期', '這個確認連結已超過 7 天有效期。請回知橄生活網站重新訂閱一次，我們會再寄一封新的確認信。'));
  }
  return htmlResponse(page('連結無法使用', '這個確認連結無效或已處理過。若你還沒完成訂閱，請回知橄生活網站重新訂閱一次。'));
}
