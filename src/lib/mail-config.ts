/**
 * mail-config.ts — the single reversible switch for ALL outbound email.
 *
 * MAIL_PAUSED = true (Stanley decision, 2026-12-25): dual-site newsletter
 * sending is paused until Brevo is opened under 睿見國際生活事業有限公司
 * (company name + registered address) with sending-subdomain isolation
 * and warm-up complete. While paused:
 *   - No confirmation email, no welcome email, no newsletter/test send
 *     leaves this site. Every send path funnels through this flag
 *     (confirm-send.ts choke point + the test-send route).
 *   - Subscription COLLECTION stays on: form + Turnstile + DOI pending
 *     rows in D1 work exactly as before; rows simply stay `pending`
 *     (no confirmation mail is sent) until sending restarts.
 *   - The lead magnet is delivered on-site instead (see LEAD_MAGNET_URL):
 *     the subscribe success state links the PDF directly.
 *
 * To restart sending (Brevo era):
 *   1. Complete Brevo onboarding + subdomain isolation + warm-up.
 *   2. Set MAIL_PAUSED = false here. The subscribe API and form copy
 *      follow this flag automatically (via /api/subscribe-config).
 *   3. Redeploy, then run one real subscribe → confirm → welcome
 *      journey as the restart evidence before announcing.
 */
export const MAIL_PAUSED = true;

/** Lead magnet (判讀速查卡入門版 PDF), served from public/. */
export const LEAD_MAGNET_URL = '/lead-magnet/olive-wisdom-quick-card.pdf';
