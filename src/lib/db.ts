import { getCloudflareContext } from '@opennextjs/cloudflare';

/**
 * db.ts — the site's only database access point (Cloudflare D1).
 *
 * Data moved from Supabase to D1 on 2026-12-03. There are no client-side
 * database keys anymore: browsers talk to same-origin API routes, and only
 * Worker code can reach the database, through the `DB` binding declared in
 * wrangler.toml. Deliberately not a general query builder — add one small
 * function per use case, as below.
 */

// Minimal structural types for the D1 binding. This project does not carry
// @cloudflare/workers-types, and the two operations used here do not justify
// adding it.
interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  run(): Promise<{ success: boolean }>;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
}

interface D1DatabaseBinding {
  prepare(query: string): D1PreparedStatement;
}

declare global {
  interface CloudflareEnv {
    DB?: D1DatabaseBinding;
    /** Resend sending key (Worker secret, set 2026-12-04). Read only via
     *  getResendApiKey() — never logged, never sent to the client. */
    RESEND_API_KEY?: string;
    /** Turnstile secret key (Worker secret, G1 layer 1). Server-side only. */
    TURNSTILE_SECRET_KEY?: string;
    /** Turnstile site key (public by design; served via /api/subscribe-config). */
    TURNSTILE_SITE_KEY?: string;
    /** Resend webhook signing secret (whsec_…, Worker secret, G1 layer 5). */
    RESEND_WEBHOOK_SECRET?: string;
  }
}

export async function getDB(): Promise<D1DatabaseBinding> {
  const { env } = await getCloudflareContext({ async: true });
  if (!env.DB) {
    throw new Error('D1 binding "DB" is not configured');
  }
  return env.DB;
}

export interface ContactMessageInput {
  name: string;
  email: string;
  message: string;
}

/** Insert one contact-form submission. Values always go through prepared
 *  statement bindings — never string interpolation. The row mirrors the
 *  legacy Supabase shape: created_at/submitted_at both set, unread flags 0. */
export async function insertContactMessage(input: ContactMessageInput): Promise<void> {
  const db = await getDB();
  const now = new Date().toISOString();
  await db
    .prepare(
      'INSERT INTO contact_messages (id, name, email, message, created_at, is_read, submitted_at, read) VALUES (?1, ?2, ?3, ?4, ?5, 0, ?5, 0)',
    )
    .bind(crypto.randomUUID(), input.name, input.email, input.message, now)
    .run();
}

export interface SubscribeInput {
  email: string;
  /** Where the signup came from, e.g. 'footer'. Recorded on the row for a
   *  new subscriber and in the event metadata on every (re)subscription. */
  source: string;
  /** ISO 3166-1 alpha-2 country from the CF-IPCountry header, when known. */
  ipCountry?: string | null;
}

export type SubscribeOutcome = 'subscribed' | 'resubscribed' | 'already_active';

export interface SubscribeResult {
  outcome: SubscribeOutcome;
  subscriberId: string;
}

/** Record one event row for a subscriber. Metadata is a JSON string. */
async function insertSubscriberEvent(
  db: D1DatabaseBinding,
  subscriberId: string,
  eventType: string,
  metadata: Record<string, unknown>,
  now: string,
): Promise<void> {
  await db
    .prepare(
      'INSERT INTO subscriber_events (id, subscriber_id, event_type, metadata, created_at) VALUES (?1, ?2, ?3, ?4, ?5)',
    )
    .bind(crypto.randomUUID(), subscriberId, eventType, JSON.stringify(metadata), now)
    .run();
}

/**
 * Idempotent subscription write (closed-loop ring 1: signup -> D1 list).
 *
 * - New email: insert an `active` row and a `subscribed` event.
 * - Existing `active` email: no row change, no event — the caller still
 *   reports success so the form behaves identically (no list enumeration).
 * - Existing non-active email (e.g. `unsubscribed`): flip status back to
 *   `active`, refresh source/updated_at, and record a `resubscribed` event.
 */
export async function subscribeEmail(input: SubscribeInput): Promise<SubscribeResult> {
  const db = await getDB();
  const now = new Date().toISOString();
  const existing = await db
    .prepare('SELECT id, status FROM subscribers WHERE email = ?1')
    .bind(input.email)
    .first<{ id: string; status: string | null }>();

  if (existing) {
    if (existing.status === 'active') {
      return { outcome: 'already_active', subscriberId: existing.id };
    }
    await db
      .prepare('UPDATE subscribers SET status = ?1, source = ?2, ip_country = COALESCE(?3, ip_country), updated_at = ?4 WHERE id = ?5')
      .bind('active', input.source, input.ipCountry ?? null, now, existing.id)
      .run();
    await insertSubscriberEvent(db, existing.id, 'resubscribed', { source: input.source }, now);
    return { outcome: 'resubscribed', subscriberId: existing.id };
  }

  const id = crypto.randomUUID();
  await db
    .prepare(
      'INSERT INTO subscribers (id, email, tags, status, source, ip_country, created_at, updated_at) VALUES (?1, ?2, NULL, ?3, ?4, ?5, ?6, ?6)',
    )
    .bind(id, input.email, 'active', input.source, input.ipCountry ?? null, now)
    .run();
  await insertSubscriberEvent(db, id, 'subscribed', { source: input.source }, now);
  return { outcome: 'subscribed', subscriberId: id };
}

export interface SubscriberRow {
  id: string;
  email: string;
  status: string | null;
  source: string | null;
}

/** Fetch one subscriber row by id (used by the newsletter test-send guard). */
export async function getSubscriberById(subscriberId: string): Promise<SubscriberRow | null> {
  const db = await getDB();
  return db
    .prepare('SELECT id, email, status, source FROM subscribers WHERE id = ?1')
    .bind(subscriberId)
    .first<SubscriberRow>();
}

/** The Resend API key from the Worker secret, or null when not configured. */
export async function getResendApiKey(): Promise<string | null> {
  const { env } = await getCloudflareContext({ async: true });
  return env.RESEND_API_KEY ?? null;
}

export interface TestSendRecord {
  resendId: string;
  issue: string;
  sentAt: string;
}

/**
 * The recorded test send of one issue to one subscriber, if any.
 * Test sends are logged as `test_sent` subscriber events (ring 3 evidence
 * and the duplicate-send guard) with the Resend message id in metadata.
 */
export async function findTestSend(subscriberId: string, issue: string): Promise<TestSendRecord | null> {
  const db = await getDB();
  const { results } = await db
    .prepare(
      "SELECT metadata, created_at FROM subscriber_events WHERE subscriber_id = ?1 AND event_type = 'test_sent' ORDER BY created_at ASC",
    )
    .bind(subscriberId)
    .all<{ metadata: string | null; created_at: string }>();
  for (const row of results) {
    if (!row.metadata) continue;
    try {
      const meta = JSON.parse(row.metadata) as { issue?: string; resend_id?: string };
      if (meta.issue === issue && meta.resend_id) {
        return { resendId: meta.resend_id, issue: meta.issue, sentAt: row.created_at };
      }
    } catch {
      // Skip malformed metadata rows; a later well-formed row may match.
    }
  }
  return null;
}

/** Record one completed test send as a `test_sent` subscriber event. */
export async function recordTestSend(subscriberId: string, issue: string, resendId: string): Promise<void> {
  const db = await getDB();
  const now = new Date().toISOString();
  await insertSubscriberEvent(db, subscriberId, 'test_sent', { issue, resend_id: resendId, provider: 'resend' }, now);
}

export type UnsubscribeOutcome = 'unsubscribed' | 'already_unsubscribed' | 'not_found';

/**
 * Unsubscribe write (closed-loop ring 5: email link -> status flip + event).
 *
 * The per-subscriber link carries the row's UUID as the bearer token
 * (https://olive-wisdom.com/api/unsubscribe?id=<uuid>) — unguessable, and
 * the only capability it grants is unsubscribing that one address.
 * Idempotent: an already-unsubscribed row reports success without a
 * duplicate event. Unknown ids change nothing.
 */
export async function unsubscribeById(subscriberId: string): Promise<UnsubscribeOutcome> {
  const db = await getDB();
  const now = new Date().toISOString();
  const existing = await db
    .prepare('SELECT id, status FROM subscribers WHERE id = ?1')
    .bind(subscriberId)
    .first<{ id: string; status: string | null }>();

  if (!existing) return 'not_found';
  if (existing.status === 'unsubscribed') return 'already_unsubscribed';

  await db
    .prepare('UPDATE subscribers SET status = ?1, updated_at = ?2 WHERE id = ?3')
    .bind('unsubscribed', now, existing.id)
    .run();
  await insertSubscriberEvent(db, existing.id, 'unsubscribed', { via: 'email_link' }, now);
  return 'unsubscribed';
}

// ── DOI (double opt-in) — G1 five-layer capture defence (2026-12-16) ──────
//
// Mirrors the proven BNotes architecture on this site's D1 schema:
// a subscribe attempt never writes `active` directly. It creates (or
// refreshes) a `pending` row with a single-use confirm token (7-day
// expiry); only GET /api/confirm?token=… flips the row to `active`.
// All confirmation sends funnel through src/lib/confirm-send.ts, which
// enforces the global caps (layer 4) before calling Resend.

export interface PendingSubscriberRow {
  id: string;
  email: string;
  status: string | null;
  confirmToken: string;
  isResubscribe: boolean;
}

export type PendingOutcome =
  | { kind: 'created' | 'refreshed'; row: PendingSubscriberRow }
  | { kind: 'already_active' }
  | { kind: 'silent' };

const CONFIRM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Create or refresh the pending row for an email (BNotes state machine):
 *  unknown → pending; pending → token rotated; unsubscribed → pending again
 *  (flagged resubscribe); active → no-op; suppressed/quarantined → silent
 *  no-op (the route answers the generic message either way). */
export async function createOrRefreshPendingSubscriber(input: {
  email: string;
  source?: string;
  ipCountry?: string | null;
}): Promise<PendingOutcome> {
  const db = await getDB();
  const now = new Date();
  const nowIso = now.toISOString();
  const token = crypto.randomUUID();
  const expiresIso = new Date(now.getTime() + CONFIRM_TTL_MS).toISOString();

  const existing = await db
    .prepare('SELECT id, email, status FROM subscribers WHERE email = ?1')
    .bind(input.email)
    .first<{ id: string; email: string; status: string | null }>();

  if (!existing) {
    const id = crypto.randomUUID();
    await db
      .prepare(
        `INSERT INTO subscribers
           (id, email, tags, status, source, ip_country, created_at, updated_at,
            confirm_token, confirm_expires_at, unsubscribe_token)
         VALUES (?1, ?2, NULL, 'pending', ?3, ?4, ?5, ?5, ?6, ?7, ?8)`,
      )
      .bind(id, input.email, input.source ?? 'footer', input.ipCountry ?? null, nowIso, token, expiresIso, crypto.randomUUID())
      .run();
    await insertSubscriberEvent(db, id, 'pending_created', { source: input.source ?? 'footer' }, nowIso);
    return {
      kind: 'created',
      row: { id, email: input.email, status: 'pending', confirmToken: token, isResubscribe: false },
    };
  }

  if (existing.status === 'active') return { kind: 'already_active' };
  if (existing.status === 'suppressed' || existing.status === 'quarantined') return { kind: 'silent' };

  const isResubscribe = existing.status === 'unsubscribed';
  await db
    .prepare(
      `UPDATE subscribers
         SET status = 'pending', confirm_token = ?1, confirm_expires_at = ?2,
             unsubscribe_token = COALESCE(unsubscribe_token, ?3), updated_at = ?4
       WHERE id = ?5`,
    )
    .bind(token, expiresIso, crypto.randomUUID(), nowIso, existing.id)
    .run();
  await insertSubscriberEvent(
    db,
    existing.id,
    isResubscribe ? 'pending_created' : 'confirmation_resent',
    isResubscribe ? { resubscribe: true } : { token_rotated: true },
    nowIso,
  );
  return {
    kind: isResubscribe ? 'created' : 'refreshed',
    row: { id: existing.id, email: existing.email, status: 'pending', confirmToken: token, isResubscribe },
  };
}

export type ConfirmOutcome =
  | { kind: 'confirmed'; id: string; email: string; isResubscribe: boolean }
  | { kind: 'already_active'; id: string; email: string }
  | { kind: 'expired' }
  | { kind: 'not_found' };

/** Consume a confirm token: pending + unexpired → active, token cleared.
 *  A resubscribe is recognised by a prior `unsubscribed` event on the row. */
export async function confirmSubscriberByToken(token: string): Promise<ConfirmOutcome> {
  const db = await getDB();
  const nowIso = new Date().toISOString();
  const row = await db
    .prepare(
      'SELECT id, email, status, confirm_expires_at FROM subscribers WHERE confirm_token = ?1',
    )
    .bind(token)
    .first<{ id: string; email: string; status: string | null; confirm_expires_at: string | null }>();
  if (!row) return { kind: 'not_found' };
  if (row.status === 'active') return { kind: 'already_active', id: row.id, email: row.email };
  if (row.status !== 'pending') return { kind: 'not_found' };
  if (row.confirm_expires_at && row.confirm_expires_at < nowIso) return { kind: 'expired' };

  await db
    .prepare(
      "UPDATE subscribers SET status = 'active', confirm_token = NULL, confirm_expires_at = NULL, updated_at = ?1 WHERE id = ?2",
    )
    .bind(nowIso, row.id)
    .run();
  const prior = await db
    .prepare(
      "SELECT id FROM subscriber_events WHERE subscriber_id = ?1 AND event_type = 'unsubscribed' LIMIT 1",
    )
    .bind(row.id)
    .first<{ id: string }>();
  const isResubscribe = Boolean(prior);
  await insertSubscriberEvent(db, row.id, 'confirmed', isResubscribe ? { resubscribe: true } : {}, nowIso);
  return { kind: 'confirmed', id: row.id, email: row.email, isResubscribe };
}

/** Count events of the given types since an ISO timestamp (cap checks). */
export async function countSubscriberEventsSince(types: string[], sinceIso: string): Promise<number> {
  const db = await getDB();
  const placeholders = types.map((_, i) => `?${i + 1}`).join(', ');
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c FROM subscriber_events WHERE event_type IN (${placeholders}) AND created_at >= ?${types.length + 1}`,
    )
    .bind(...types, sinceIso)
    .first<{ c: number }>();
  return row?.c ?? 0;
}

/** Latest confirmation-send timestamp for one subscriber (resend cooldown). */
export async function lastConfirmationSentAt(subscriberId: string): Promise<string | null> {
  const db = await getDB();
  const row = await db
    .prepare(
      "SELECT created_at FROM subscriber_events WHERE subscriber_id = ?1 AND event_type = 'confirmation_sent' ORDER BY created_at DESC LIMIT 1",
    )
    .bind(subscriberId)
    .first<{ created_at: string }>();
  return row?.created_at ?? null;
}

/** Record an event on a subscriber row (thin wrapper over the internal helper). */
export async function recordSubscriberEvent(
  subscriberId: string,
  eventType: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const db = await getDB();
  await insertSubscriberEvent(db, subscriberId, eventType, metadata, new Date().toISOString());
}

/** Webhook suppression (G1 layer 5): a bounced/complained address is marked
 *  `suppressed` so no future send targets it. Unknown addresses are a no-op. */
export async function suppressSubscriberByEmail(
  email: string,
  reason: 'bounced' | 'complained',
  metadata: Record<string, unknown>,
): Promise<boolean> {
  const db = await getDB();
  const nowIso = new Date().toISOString();
  const row = await db
    .prepare('SELECT id, status FROM subscribers WHERE email = ?1')
    .bind(email)
    .first<{ id: string; status: string | null }>();
  if (!row) return false;
  if (row.status !== 'suppressed') {
    await db
      .prepare("UPDATE subscribers SET status = 'suppressed', updated_at = ?1 WHERE id = ?2")
      .bind(nowIso, row.id)
      .run();
  }
  await insertSubscriberEvent(db, row.id, 'suppressed', { reason, ...metadata }, nowIso);
  return true;
}

/** Worker-secret getters for the G1 layers (values never leave the server). */
export async function getTurnstileSecretKey(): Promise<string | null> {
  const { env } = await getCloudflareContext({ async: true });
  return env.TURNSTILE_SECRET_KEY ?? null;
}

export async function getTurnstileSiteKey(): Promise<string | null> {
  const { env } = await getCloudflareContext({ async: true });
  return env.TURNSTILE_SITE_KEY ?? null;
}

export async function getResendWebhookSecret(): Promise<string | null> {
  const { env } = await getCloudflareContext({ async: true });
  return env.RESEND_WEBHOOK_SECRET ?? null;
}
