'use client';

import { useState } from 'react';
import { isHoneypotFilled, checkThrottle } from '@/lib/form-guard';
import { trackSubscribe } from '@/components/GoogleAnalytics';

/**
 * SubscribeForm — 頁尾訂閱入口（雙站閉環第一環：訂閱入口 → 名單入庫 D1）。
 *
 * Rendered in the global footer, so it shows on every page. Posts to the
 * same-origin /api/subscribe route, which validates server-side and writes
 * to Cloudflare D1 (see src/app/api/subscribe/route.ts and src/lib/db.ts).
 *
 * 文案口徑（誠實原則）：電子報尚未開寄、判讀工具與讀者判讀室尚未上線，
 * 一律用「將可獲得／優先」表述，不宣稱已可用。
 */
export default function SubscribeForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  // Honeypot — see src/lib/form-guard.ts. Humans never see or fill this.
  const [website, setWebsite] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Honeypot filled → bot. Fake success, write nothing.
    if (isHoneypotFilled(website)) {
      setStatus('success');
      setMsg('已加入訂閱名單，謝謝你。');
      setEmail('');
      return;
    }
    if (!checkThrottle('subscribe')) {
      setStatus('error');
      setMsg('送出太頻繁，請稍後再試。');
      return;
    }
    setStatus('loading');
    try {
      const res = await fetch('/api/subscribe/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim().toLowerCase(), source: 'footer', website }),
      });
      if (res.ok) {
        // GA4 conversion event (generate_lead via the olive:subscribe
        // listener in GoogleAnalytics.tsx). Only on a real server-confirmed
        // success — the honeypot fake-success path above must not fire it.
        trackSubscribe('footer');
        setStatus('success');
        setMsg('已加入訂閱名單，謝謝你。');
        setEmail('');
      } else {
        setStatus('error');
        setMsg('訂閱失敗，請確認信箱格式，或稍後再試。');
      }
    } catch {
      setStatus('error');
      setMsg('網路錯誤，請稍後再試。');
    }
  };

  return (
    <div>
      <p className="text-white font-semibold text-sm mb-3">訂閱知橄判讀信</p>
      <p className="text-xs text-olive-300 mb-3 leading-relaxed">
        訂閱後，你將陸續獲得：
      </p>
      <ul className="text-xs text-olive-300 leading-relaxed space-y-1.5 mb-4">
        <li>・每週判讀案例，用檢驗數據拆解一瓶油</li>
        <li>・新文先行通知與精選導讀</li>
        <li>・CoA 判讀器、判讀指南完整版的優先使用資格</li>
        <li>・讀者判讀室開放時的優先參與名額</li>
      </ul>
      {status === 'success' ? (
        <div className="rounded-lg bg-olive-800 border border-olive-700 px-4 py-3">
          <p className="text-sm text-white font-medium">✅ {msg}</p>
          <p className="text-xs text-olive-300 mt-1 leading-relaxed">
            電子報正式開寄後，你會是第一批收到的讀者。
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2">
          {/* Honeypot — hidden from humans (see src/lib/form-guard.ts) */}
          <input
            type="text"
            name="website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            autoComplete="off"
            tabIndex={-1}
            aria-hidden="true"
            className="absolute opacity-0 pointer-events-none h-0 w-0"
          />
          <label htmlFor="footer-subscribe-email" className="sr-only">
            電子信箱
          </label>
          <input
            id="footer-subscribe-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="your@email.com"
            className="w-full rounded-lg bg-olive-800 border border-olive-700 px-3 py-2.5 text-sm text-white placeholder:text-olive-400 focus:outline-none focus:ring-2 focus:ring-gold-400"
          />
          {status === 'error' && <p className="text-xs text-red-300">{msg}</p>}
          <button
            type="submit"
            disabled={status === 'loading'}
            className="w-full rounded-lg bg-gold-500 hover:bg-gold-400 text-olive-950 text-sm font-semibold py-2.5 transition-colors disabled:opacity-60"
          >
            {status === 'loading' ? '訂閱中...' : '訂閱'}
          </button>
        </form>
      )}
      <p className="text-[11px] text-olive-400 leading-relaxed mt-3">
        只寄判讀信，不濫寄、不出售個資；每封信都能一鍵退訂。
      </p>
    </div>
  );
}
