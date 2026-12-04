import { NextResponse } from 'next/server';
import { unsubscribeById, type UnsubscribeOutcome } from '@/lib/db';

/**
 * GET/POST /api/unsubscribe?id=<subscriber uuid> — newsletter unsubscribe.
 *
 * Closed-loop ring 5 (退訂環節). Every newsletter email carries a
 * per-subscriber link to this endpoint (the UUID is the bearer token).
 * GET renders a small Traditional-Chinese confirmation page; POST exists
 * for RFC 8058 one-click unsubscribe from mail clients and answers JSON.
 * Unknown ids get a neutral page — the endpoint confirms nothing about
 * which addresses are on the list.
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

async function handle(id: string | null): Promise<UnsubscribeOutcome | 'invalid'> {
  if (!id || !UUID_RE.test(id)) return 'invalid';
  try {
    return await unsubscribeById(id);
  } catch (err) {
    console.error('unsubscribe write failed:', err);
    return 'invalid';
  }
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  const outcome = await handle(id);
  const html =
    outcome === 'unsubscribed' || outcome === 'already_unsubscribed'
      ? page('已完成退訂', '你已退訂知橄生活電子報，不會再收到判讀信。謝謝你這段時間的閱讀；站上的文章隨時歡迎回來看看。')
      : page('連結無法使用', '這個退訂連結無效或已處理過。若你仍收到我們的信件，請透過站上的聯絡頁面告訴我們，我們會立即處理。');
  return new NextResponse(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export async function POST(request: Request) {
  const id = new URL(request.url).searchParams.get('id');
  const outcome = await handle(id);
  if (outcome === 'invalid') {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  return NextResponse.json({ ok: true }, { status: 200 });
}
