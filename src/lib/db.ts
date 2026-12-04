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
