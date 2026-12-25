'use client';

import { useEffect, useRef, useState } from 'react';
import { isHoneypotFilled, checkThrottle } from '@/lib/form-guard';
import { trackSubscribe } from '@/components/GoogleAnalytics';

/**
 * SubscribeForm — 頁尾訂閱入口（G1 五層防禦前端，2026-12-16 重建）。
 *
 * Rendered in the global footer, so it shows on every page. The form is
 * self-gating: it first asks /api/subscribe-config whether a Turnstile
 * site key is configured. Without one it renders the 籌備中 notice — a
 * public form never goes live before its bot defence (G1 hard gate).
 * With one, it renders the Cloudflare Turnstile widget (layer 1) and
 * posts {email, website(honeypot), turnstile_token} to /api/subscribe,
 * which writes a DOI `pending` row (layer 3) — success copy therefore
 * tells the reader to click the confirmation link in their inbox.
 *
 * 文案口徑（誠實原則）：電子報尚未正式開寄、判讀工具與讀者判讀室尚未上線，
 * 一律用「將可獲得／優先」表述，不宣稱已可用。
 */

interface TurnstileApi {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  reset: (widgetId?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

export default function SubscribeForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [msg, setMsg] = useState('');
  // Honeypot — see src/lib/form-guard.ts. Humans never see or fill this.
  const [website, setWebsite] = useState('');
  // Subscribe config gate: null = still loading, false = not configured.
  const [enabled, setEnabled] = useState<boolean | null>(null);
  // Mail pause (2026-12-25): driven by /api/subscribe-config (mail-config.ts).
  const [mailPaused, setMailPaused] = useState(false);
  const [leadMagnetUrl, setLeadMagnetUrl] = useState('/lead-magnet/olive-wisdom-quick-card.pdf');
  const [tsToken, setTsToken] = useState('');
  const widgetRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/subscribe-config/', { cache: 'no-store' });
        const cfg = (await res.json()) as { enabled?: boolean; turnstileSiteKey?: string | null; mailPaused?: boolean; leadMagnetUrl?: string };
        if (cfg.mailPaused) setMailPaused(true);
        if (cfg.leadMagnetUrl) setLeadMagnetUrl(cfg.leadMagnetUrl);
        if (cancelled) return;
        if (!cfg.enabled || !cfg.turnstileSiteKey) {
          setEnabled(false);
          return;
        }
        setEnabled(true);
        const sitekey = cfg.turnstileSiteKey;
        const renderWidget = () => {
          if (cancelled || !window.turnstile || !widgetRef.current || widgetIdRef.current) return;
          widgetIdRef.current = window.turnstile.render(widgetRef.current, {
            sitekey,
            callback: (token: string) => setTsToken(token),
            'expired-callback': () => setTsToken(''),
            'error-callback': () => setTsToken(''),
          });
        };
        if (window.turnstile) {
          renderWidget();
        } else {
          const script = document.createElement('script');
          script.src = TURNSTILE_SCRIPT;
          script.async = true;
          script.defer = true;
          script.onload = renderWidget;
          document.head.appendChild(script);
        }
      } catch {
        if (!cancelled) setEnabled(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const resetWidget = () => {
    setTsToken('');
    try {
      window.turnstile?.reset(widgetIdRef.current ?? undefined);
    } catch {
      // Widget already gone; the next submit will surface a fresh error.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    // Honeypot filled → bot. Fake success, write nothing.
    if (isHoneypotFilled(website)) {
      setStatus('success');
      setMsg('確認信已寄出，請到你的信箱點擊確認連結，完成訂閱。');
      setEmail('');
      return;
    }
    if (!checkThrottle('subscribe')) {
      setStatus('error');
      setMsg('送出太頻繁，請稍後再試。');
      return;
    }
    if (!tsToken) {
      setStatus('error');
      setMsg('請先完成上方的人機驗證，再送出訂閱。');
      return;
    }
    setStatus('loading');
    try {
      const res = await fetch('/api/subscribe/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          source: 'footer',
          website,
          turnstile_token: tsToken,
        }),
      });
      if (res.ok) {
        // GA4 conversion event (generate_lead via the olive:subscribe
        // listener in GoogleAnalytics.tsx). Only on a real server-confirmed
        // success — the honeypot fake-success path above must not fire it.
        trackSubscribe('footer');
        setStatus('success');
        setMsg(
          mailPaused
            ? '已收到你的訂閱，先為你保留名額。'
            : '確認信已寄出，請到你的信箱點擊確認連結，完成訂閱。',
        );
        setEmail('');
      } else {
        resetWidget();
        setStatus('error');
        setMsg(
          res.status === 429
            ? '送出太頻繁，請稍後再試。'
            : '訂閱失敗，請確認信箱格式，或稍後再試。',
        );
      }
    } catch {
      resetWidget();
      setStatus('error');
      setMsg('網路錯誤，請稍後再試。');
    }
  };

  // Not configured, config failed, or still loading: the pre-G1 holding
  // notice. The form renders ONLY after the config confirms a Turnstile
  // site key — never before its bot defence is known to be in place.
  if (enabled !== true) {
    return (
      <div>
        <p className="text-white font-semibold text-sm mb-3">訂閱知橄判讀信</p>
        <p className="text-xs text-olive-300 leading-relaxed">
          電子報正在籌備中，正式開放訂閱後會在網站公布。
        </p>
      </div>
    );
  }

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
          {mailPaused ? (
            <>
              <p className="text-xs text-olive-300 mt-1 leading-relaxed">
                電子報目前暫停寄送，開寄前不會寄任何信件給你；正式開寄時你會是第一批收到的讀者。
              </p>
              <a
                href={leadMagnetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-3 bg-white text-olive-900 text-xs font-semibold px-4 py-2 rounded-lg"
              >
                先下載：《橄欖油判讀速查卡》入門版 PDF
              </a>
            </>
          ) : (
            <p className="text-xs text-olive-300 mt-1 leading-relaxed">
              確認連結 7 天內有效；完成確認後，電子報正式開寄時你會是第一批收到的讀者。
            </p>
          )}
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
          {/* Turnstile widget (layer 1) — rendered explicitly once the
              subscribe config confirms a site key exists. */}
          <div ref={widgetRef} className="min-h-[65px]" />
          {status === 'error' && <p className="text-xs text-red-300">{msg}</p>}
          <button
            type="submit"
            disabled={status === 'loading' || enabled === null}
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
