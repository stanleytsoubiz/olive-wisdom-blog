/**
 * form-guard.ts — lightweight client-side anti-abuse for the public forms.
 *
 * Since 2026-12-03 the contact form posts to the same-origin /api/contact
 * route, which re-checks the honeypot and validates every field server-side
 * before writing to Cloudflare D1 (see src/app/api/contact/route.ts). The
 * two client-side defences below remain as the first line:
 *
 * 1. Honeypot — a field humans never see and never fill. Bots that
 *    autofill every input reveal themselves. Flagged submissions are
 *    silently "accepted" (fake success, nothing written) so bots can't
 *    tell they were caught. The server applies the same rule.
 * 2. Throttle — one submission per form per 60s per browser, enforced
 *    via localStorage. Stops naive double-submit / replay floods and
 *    shows an honest error to a real user who taps twice.
 *
 * A future hardening step is Cloudflare Turnstile, verified server-side in
 * the API route; it is not required for parity with the old Supabase flow
 * (whose public anon key let anyone bypass the form entirely).
 */

/** True when the honeypot field was filled — i.e. almost certainly a bot. */
export function isHoneypotFilled(value: string): boolean {
  return value.trim().length > 0;
}

const THROTTLE_MS = 60_000;

/**
 * Returns true when this browser may submit this form now, and records the
 * attempt. Returns false when the last submission was too recent.
 * localStorage failures (private mode etc.) fail open — never block a user.
 */
export function checkThrottle(formKey: string): boolean {
  try {
    const key = `ow_submit_${formKey}`;
    const last = Number(window.localStorage.getItem(key) || 0);
    const now = Date.now();
    if (now - last < THROTTLE_MS) return false;
    window.localStorage.setItem(key, String(now));
    return true;
  } catch {
    return true;
  }
}
