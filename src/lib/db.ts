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
}

interface D1DatabaseBinding {
  prepare(query: string): D1PreparedStatement;
}

declare global {
  interface CloudflareEnv {
    DB?: D1DatabaseBinding;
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
