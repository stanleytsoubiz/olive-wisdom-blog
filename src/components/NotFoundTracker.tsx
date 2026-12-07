'use client';

import { useEffect, useRef } from 'react';
import { trackPageNotFound } from './GoogleAnalytics';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

// ── NotFoundTracker ───────────────────────────────────────────────────────────
// Fires the GA4 `page_not_found` event exactly once when the custom 404 page
// mounts (batch2, 2026-12-07). Uses the site's existing GA plumbing:
// trackPageNotFound dispatches `olive:not-found` on document, and the single
// GoogleAnalytics init script turns it into gtag('event', 'page_not_found').
// The init script registers its listeners synchronously together with the
// dataLayer stub, so we wait for dataLayer to exist before dispatching
// (with a bounded fallback) to avoid racing the afterInteractive init.
export default function NotFoundTracker() {
  const fired = useRef(false);

  useEffect(() => {
    if (fired.current) return;
    fired.current = true;

    let attempts = 0;
    const tryFire = () => {
      if (typeof window !== 'undefined' && Array.isArray(window.dataLayer)) {
        trackPageNotFound();
        return;
      }
      attempts += 1;
      if (attempts < 30) {
        window.setTimeout(tryFire, 100);
      } else {
        // GA init never appeared (e.g. GA disabled): dispatch anyway — it is
        // a no-op without a listener, and never double-fires.
        trackPageNotFound();
      }
    };
    tryFire();
  }, []);

  return null;
}
