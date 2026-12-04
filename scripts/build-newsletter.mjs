#!/usr/bin/env node
/**
* build-newsletter.mjs — 知橄生活 Newsletter 自動生產管線（雙站閉環・知橄側）
*
* 從 src/data/posts-generated.json 自動彙整一期電子報：
* 1. 本週判讀案例（--case <slug> 指定；訂閱好處第一項的固定欄位）
* 2. 最新文章（依日期最新 N 篇，自動排除案例與導讀篇）
* 3. 精選導讀（--picks <slug,slug> 指定）
* 產出 email-safe HTML（table 版面＋inline CSS、品牌綠 #476533／米白 #F9F5EB）
* 與純文字版。站內連結一律帶 UTM（utm_source=newsletter&utm_medium=email
* &utm_campaign=issue-NNN），退訂連結為 {{UNSUBSCRIBE_URL}} 佔位，寄送時
* 由寄送端逐收件人代入 https://olive-wisdom.com/api/unsubscribe?id=<uuid>。
*
* 用法：
* node scripts/build-newsletter.mjs --issue 1 \
* --case coa-complete-reading-guide-olive-oil \
* --picks evoo-buying-guide-2026,evoo-sensory-evaluation-ioc-standards \
* --latest 4 --out newsletter
*
* 輸出：<out>/issue-001.html、<out>/issue-001.txt
*/
import { readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import { fileURLToPath} from 'node:url';
import { dirname, join} from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://olive-wisdom.com';

function arg(name, fallback) {
const i = process.argv.indexOf(`--${name}`);
return i >= 0 && process.argv[i + 1]? process.argv[i + 1]: fallback;
}

const issue = String(arg('issue', '1')).padStart(3, '0');
const caseSlug = arg('case', 'coa-complete-reading-guide-olive-oil');
const pickSlugs = arg('picks', 'evoo-buying-guide-2026,evoo-sensory-evaluation-ioc-standards')
.split(',')
.map((s) => s.trim())
.filter(Boolean);
const latestCount = Number(arg('latest', '4'));
const outDir = arg('out', 'newsletter');

const posts = JSON.parse(readFileSync(join(root, 'src/data/posts-generated.json'), 'utf8'));
const bySlug = new Map(posts.map((p) => [p.slug, p]));
const must = (slug) => {
const p = bySlug.get(slug);
if (!p) throw new Error(`slug not found in posts-generated.json: ${slug}`);
return p;
};

const casePost = must(caseSlug);
const picks = pickSlugs.map(must);
const used = new Set([caseSlug,...pickSlugs]);
const latest = posts.filter((p) =>!used.has(p.slug)).slice(0, latestCount);

const utm = `utm_source=newsletter&utm_medium=email&utm_campaign=issue-${issue}`;
const url = (slug) => `${SITE}/blog/${slug}?${utm}`;
const esc = (s) =>
String(s?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const GREEN = '#476533';
const CREAM = '#F9F5EB';
const INK = '#2b2b26';
const MUTED = '#6d6d63';

function articleRowHtml(p, kicker) {
return `
<tr><td style="padding:0 32px;">
<p style="margin:24px 0 6px;font-size:12px;letter-spacing:2px;color:${GREEN};font-weight:bold;">${esc(kicker)}</p>
<p style="margin:0 0 8px;font-size:19px;line-height:1.5;font-weight:bold;color:${INK};">
<a href="${url(p.slug)}" style="color:${INK};text-decoration:none;">${esc(p.title)}</a>
</p>
<p style="margin:0 0 10px;font-size:14px;line-height:1.8;color:${MUTED};">${esc(p.excerpt)}</p>
<p style="margin:0 0 4px;font-size:13px;">
<a href="${url(p.slug)}" style="color:${GREEN};font-weight:bold;text-decoration:underline;">閱讀全文 →</a>
<span style="color:${MUTED};">　約 ${p.readTime} 分鐘</span>
</p>
</td></tr>`;
}

const html = `<!DOCTYPE html>
<html lang="zh-Hant"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>知橄生活電子報 第 ${issue} 期</title></head>
<body style="margin:0;padding:0;background:#eceade;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eceade;">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border:1px solid #ddd8c4;">
<tr><td style="background:${GREEN};padding:22px 32px;">
<p style="margin:0;font-size:22px;font-weight:bold;color:${CREAM};letter-spacing:3px;">知橄生活</p>
<p style="margin:4px 0 0;font-size:12px;color:${CREAM};letter-spacing:1px;">OLIVE WISDOM 電子報 ・ 第 ${issue} 期</p>
</td></tr>
<tr><td style="padding:20px 32px 0;">
<p style="margin:0;font-size:15px;line-height:1.9;color:${INK};">這一期，我們把「看懂一瓶橄欖油」拆成三步：先用一個真實判讀案例練眼力，再看最新文章，最後是編輯精選的導讀。都是站上查得到證據的內容，不誇大、不帶貨。</p>
</td></tr>
${articleRowHtml(casePost, '本週判讀案例')}
<tr><td style="padding:8px 32px 0;"><hr style="border:none;border-top:1px solid #e4dfca;"></td></tr>
${latest.map((p) => articleRowHtml(p, '最新文章')).join('')}
<tr><td style="padding:8px 32px 0;"><hr style="border:none;border-top:1px solid #e4dfca;"></td></tr>
${picks.map((p) => articleRowHtml(p, '精選導讀')).join('')}
<tr><td style="padding:28px 32px 8px;">
<p style="margin:0;font-size:13px;line-height:1.9;color:${MUTED};">訂閱者專屬：每週判讀案例、新文先行與精選導讀、判讀工具優先使用、讀者判讀室——陸續開放中，先寄到你的信箱。</p>
</td></tr>
<tr><td style="background:${CREAM};padding:18px 32px;">
<p style="margin:0;font-size:12px;line-height:1.9;color:${MUTED};">
你收到這封信，是因為你在知橄生活訂閱了電子報。我們只寄判讀與新文，不寄廣告，也不出售名單。<br>
不想再收到？<a href="{{UNSUBSCRIBE_URL}}" style="color:${GREEN};text-decoration:underline;">一鍵退訂</a>，立即生效。<br>
知橄生活 Olive Wisdom ・ <a href="${SITE}/?${utm}" style="color:${GREEN};text-decoration:underline;">olive-wisdom.com</a>
</p>
</td></tr>
</table>
</td></tr></table>
</body></html>`;

const block = (p, kicker) =>
`${p.title}\n${p.excerpt}\n閱讀全文（約 ${p.readTime} 分鐘）：${url(p.slug)}\n`;
const txt = `知橄生活電子報 第 ${issue} 期
================================

這一期，我們把「看懂一瓶橄欖油」拆成三步：先用一個真實判讀案例練眼力，再看最新文章，最後是編輯精選的導讀。

${block(casePost, '本週判讀案例')}
--------------------------------
${latest.map((p) => block(p, '最新文章')).join('\n')}
--------------------------------
${picks.map((p) => block(p, '精選導讀')).join('\n')}
--------------------------------
訂閱者專屬：每週判讀案例、新文先行與精選導讀、判讀工具優先使用、讀者判讀室——陸續開放中。

你收到這封信，是因為你在知橄生活訂閱了電子報。我們只寄判讀與新文，不寄廣告，也不出售名單。
不想再收到？一鍵退訂（立即生效）：{{UNSUBSCRIBE_URL}}
知橄生活 Olive Wisdom ・ ${SITE}/?${utm}
`;

mkdirSync(join(root, outDir), { recursive: true});
writeFileSync(join(root, outDir, `issue-${issue}.html`), html);
writeFileSync(join(root, outDir, `issue-${issue}.txt`), txt);
console.log(
`issue-${issue}: case=${casePost.slug}; latest=${latest.map((p) => p.slug).join(',')}; picks=${picks.map((p) => p.slug).join(',')}`,
);
console.log(`wrote ${outDir}/issue-${issue}.html (${html.length} bytes) and.txt (${txt.length} bytes)`);
