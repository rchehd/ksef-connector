import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { Language, LanguagePreference } from '../../shared/language';
import { AppError, scopeOf } from './types';
import type { Credential, Env, Environment, InvoiceMeta } from './types';
import { masterKey, openText, sealText } from './vault';

export interface Connection {
  version: string;
  environment: Environment;
  nip: string;
  method: Credential['method'];
  encrypted: string;
  certificate_expiry: string | null;
  checked_at: string;
}

interface NotificationContext {
  enabled: number;
  enabled_at: string | null;
  checkpoint: string | null;
  checked_at: number | null;
  last_error: string | null;
}

interface Delivery {
  ksef_number: string;
  delivery_id: string;
  notified_at: number | null;
}

function seal(env: Env, credential: Credential, version: string) {
  const iv = randomBytes(12);
  const secretKey = masterKey(env);
  const cipher = createCipheriv('aes-256-gcm', secretKey, iv);
  secretKey.fill(0);
  cipher.setAAD(Buffer.from(`${version}:${scopeOf(credential)}:${credential.method}`));
  const plain = Buffer.from(JSON.stringify(credential));
  try {
    const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
    return [iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64url')).join('.');
  } finally { plain.fill(0); }
}

export function readCredential(env: Env, connection: Connection): Credential {
  const secretKey = masterKey(env);
  try {
    const [iv, tag, body] = connection.encrypted.split('.').map(value => Buffer.from(value, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', secretKey, iv);
    decipher.setAAD(Buffer.from(`${connection.version}:${scopeOf(connection)}:${connection.method}`));
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString()) as Credential;
  } catch {
    throw new AppError('storage_key_invalid', 'The saved credential could not be opened. Check the Worker encryption key.', 503);
  } finally { secretKey.fill(0); }
}

export function readConnection(env: Env) {
  return env.DB.prepare('SELECT * FROM connection WHERE slot = 1').first<Connection>();
}

export async function readLanguage(env: Env) {
  const row = await env.DB.prepare('SELECT language, client_language FROM preferences WHERE slot = 1')
    .first<{ language: LanguagePreference; client_language: Language | null }>();
  return { language: row?.language ?? 'auto' as const, clientLanguage: row?.client_language ?? undefined };
}

export async function setLanguage(env: Env, language: LanguagePreference | undefined, client: Language | undefined) {
  await env.DB.prepare(`INSERT INTO preferences(slot, language, client_language) VALUES (1, COALESCE(?1, 'auto'), ?2)
    ON CONFLICT(slot) DO UPDATE SET language = COALESCE(?1, preferences.language),
      client_language = COALESCE(?2, preferences.client_language)`)
    .bind(language ?? null, client ?? null).run();
}

export async function activateConnection(env: Env, credential: Credential, expiry: string | null, previousVersion: string | null) {
  const version = crypto.randomUUID();
  const encrypted = seal(env, credential, version);
  const checkedAt = new Date().toISOString();
  const insert = previousVersion == null ?
    env.DB.prepare(`INSERT OR IGNORE INTO connection(slot, version, environment, nip, method, encrypted, certificate_expiry, checked_at)
      VALUES(1, ?, ?, ?, ?, ?, ?, ?)`).bind(version, credential.environment, credential.nip, credential.method, encrypted, expiry, checkedAt) :
    env.DB.prepare(`UPDATE connection SET version = ?, environment = ?, nip = ?, method = ?, encrypted = ?,
      certificate_expiry = ?, checked_at = ? WHERE slot = 1 AND version = ?`)
      .bind(version, credential.environment, credential.nip, credential.method, encrypted, expiry, checkedAt, previousVersion);
  const result = await insert.run();
  if (!result.meta.changes) throw new AppError('settings_changed', 'The connection changed while verifying. Refresh settings and retry.', 409);
}

export async function disconnect(env: Env, version: string) {
  const [, , result] = await env.DB.batch([
    env.DB.prepare(`UPDATE notification_contexts SET enabled = 0, enabled_at = NULL, checkpoint = NULL,
      checked_at = NULL, sync_id = NULL, last_error = NULL
      WHERE scope = (SELECT environment || '/' || nip FROM connection WHERE slot = 1 AND version = ?)`).bind(version),
    env.DB.prepare(`DELETE FROM invoice_cache
      WHERE scope = (SELECT environment || '/' || nip FROM connection WHERE slot = 1 AND version = ?)`).bind(version),
    env.DB.prepare('DELETE FROM connection WHERE slot = 1 AND version = ?').bind(version),
  ]);
  if (!result.meta.changes) throw new AppError('settings_changed', 'The connection changed. Refresh settings and retry.', 409);
}

export async function readCachedXml(env: Env, connection: Connection, number: string) {
  const scope = scopeOf(connection);
  const row = await env.DB.prepare('SELECT sealed, used_at FROM invoice_cache WHERE scope = ? AND ksef_number = ?')
    .bind(scope, number).first<{ sealed: string; used_at: number }>();

  if (!row) return undefined;

  let xml: string;
  try {
    xml = openText(env, row.sealed, `${scope}:${number}`);
  } catch (error) {
    if (!(error instanceof AppError) || error.code !== 'storage_key_invalid') throw error;
    await env.DB.prepare('DELETE FROM invoice_cache WHERE scope = ? AND ksef_number = ?').bind(scope, number).run();

    return undefined;
  }

  if (Date.now() - row.used_at > 86_400_000) {
    await env.DB.prepare('UPDATE invoice_cache SET used_at = ? WHERE scope = ? AND ksef_number = ?')
      .bind(Date.now(), scope, number).run();
  }

  return xml;
}

export async function cacheXml(env: Env, connection: Connection, number: string, xml: string) {
  if (xml.length > 1_000_000) return;

  const scope = scopeOf(connection);
  const now = Date.now();
  const sealed = sealText(env, xml, `${scope}:${number}`);
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO invoice_cache(scope, ksef_number, sealed, stored_at, used_at)
      SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM connection WHERE version = ?)
      ON CONFLICT(scope, ksef_number) DO UPDATE SET sealed = excluded.sealed, used_at = excluded.used_at`)
      .bind(scope, number, sealed, now, now, connection.version),
    env.DB.prepare(`DELETE FROM invoice_cache WHERE scope = ? AND rowid NOT IN
      (SELECT rowid FROM invoice_cache WHERE scope = ? ORDER BY used_at DESC LIMIT 2000)`).bind(scope, scope),
  ]);
}

export async function readMark(env: Env, connection: Connection, number: string) {
  const scope = scopeOf(connection);
  const row = await env.DB.prepare('SELECT paid_on, sealed_note FROM payment_marks WHERE scope = ? AND ksef_number = ?')
    .bind(scope, number).first<{ paid_on: string; sealed_note: string | null }>();

  if (!row) return undefined;

  let note: string | undefined;
  try {
    note = row.sealed_note ? openText(env, row.sealed_note, `${scope}:${number}:note`) : undefined;
  } catch {
    note = undefined;
  }

  return { paidOn: row.paid_on, note };
}

export async function readMarks(env: Env, connection: Connection, numbers: string[]) {
  const marks = new Map<string, string>();
  const scope = scopeOf(connection);

  for (let start = 0; start < numbers.length; start += 50) {
    const chunk = numbers.slice(start, start + 50);
    const rows = await env.DB.prepare(`SELECT ksef_number, paid_on FROM payment_marks
      WHERE scope = ? AND ksef_number IN (${chunk.map(() => '?').join(', ')})`)
      .bind(scope, ...chunk).all<{ ksef_number: string; paid_on: string }>();

    for (const row of rows.results) marks.set(row.ksef_number, row.paid_on);
  }

  return marks;
}

export async function saveMark(env: Env, connection: Connection, number: string, paidOn: string, note?: string) {
  const scope = scopeOf(connection);
  const sealed = note ? sealText(env, note, `${scope}:${number}:note`) : null;
  const result = await env.DB.prepare(`INSERT INTO payment_marks(scope, ksef_number, paid_on, sealed_note, updated_at)
    SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM connection WHERE version = ?)
    ON CONFLICT(scope, ksef_number) DO UPDATE SET paid_on = excluded.paid_on, sealed_note = excluded.sealed_note,
      updated_at = excluded.updated_at`)
    .bind(scope, number, paidOn, sealed, Date.now(), connection.version).run();

  if (!result.meta.changes && (await readConnection(env))?.version !== connection.version) {
    throw new AppError('settings_changed', 'The connection changed. Refresh settings and retry.', 409);
  }
}

export async function deleteMark(env: Env, connection: Connection, number: string) {
  await env.DB.prepare('DELETE FROM payment_marks WHERE scope = ? AND ksef_number = ?').bind(scopeOf(connection), number).run();
}

export async function setChecked(env: Env, version: string) {
  await env.DB.prepare('UPDATE connection SET checked_at = ? WHERE slot = 1 AND version = ?')
    .bind(new Date().toISOString(), version).run();
}

export function notificationsState(env: Env, context: Connection) {
  return env.DB.prepare('SELECT enabled, enabled_at, checkpoint, checked_at, last_error FROM notification_contexts WHERE scope = ?')
    .bind(scopeOf(context)).first<NotificationContext>();
}

export async function setNotifications(env: Env, context: Connection, enabled: boolean) {
  const scope = scopeOf(context);
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`INSERT INTO notification_contexts(scope, enabled, enabled_at, checkpoint)
    SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM connection WHERE version = ?)
    ON CONFLICT(scope) DO UPDATE SET enabled = excluded.enabled, enabled_at = excluded.enabled_at,
      checkpoint = excluded.checkpoint, checked_at = NULL, sync_id = NULL, last_error = NULL
    WHERE enabled != excluded.enabled OR (excluded.enabled = 0 AND enabled_at IS NULL)`)
    .bind(scope, Number(enabled), now, enabled ? now : null, context.version).run();
  if (!result.meta.changes && (await readConnection(env))?.version !== context.version) {
    throw new AppError('settings_changed', 'The connection changed. Refresh settings and retry.', 409);
  }
}

export async function startNotifications(env: Env, context: Connection) {
  const now = new Date().toISOString();
  const result = await env.DB.prepare(`INSERT INTO notification_contexts(scope, enabled, enabled_at, checkpoint)
    SELECT ?, 1, ?, ? WHERE EXISTS (SELECT 1 FROM connection WHERE version = ?)
    ON CONFLICT(scope) DO UPDATE SET enabled = 1, enabled_at = excluded.enabled_at,
      checkpoint = excluded.checkpoint, checked_at = NULL, sync_id = NULL, last_error = NULL
    WHERE enabled = 0 AND enabled_at IS NULL`)
    .bind(scopeOf(context), now, now, context.version).run();
  if (!result.meta.changes && (await readConnection(env))?.version !== context.version) {
    throw new AppError('settings_changed', 'The connection changed. Refresh settings and retry.', 409);
  }
}

export async function saveCheckpoint(env: Env, connection: Connection, point: NotificationContext, checkpoint: string, invoices: InvoiceMeta[]) {
  const scope = scopeOf(connection);
  const syncId = crypto.randomUUID();
  const sync = env.DB.prepare(`UPDATE notification_contexts SET checkpoint = ?, sync_id = ?, checked_at = ?, last_error = NULL
    WHERE scope = ? AND enabled = 1 AND checkpoint = ? AND enabled_at = ?
      AND EXISTS (SELECT 1 FROM connection WHERE version = ?)`)
    .bind(checkpoint, syncId, Date.now(), scope, point.checkpoint, point.enabled_at, connection.version);
  const unique = new Map(invoices.map(invoice => [invoice.ksefNumber, invoice]));
  const rows = [...unique.values()].filter(invoice => Date.parse(invoice.receivedAt!) > Date.parse(point.enabled_at!));
  const inserts: D1PreparedStatement[] = [];
  for (let start = 0; start < rows.length; start += 20) {
    const chunk = rows.slice(start, start + 20);
    inserts.push(env.DB.prepare(`WITH arrivals(number, received) AS (VALUES ${chunk.map(() => '(?, ?)').join(', ')})
      INSERT OR IGNORE INTO deliveries(scope, ksef_number, received_at)
      SELECT ?, number, received FROM arrivals
      WHERE EXISTS (SELECT 1 FROM notification_contexts WHERE scope = ? AND sync_id = ?)`)
      .bind(...chunk.flatMap(item => [item.ksefNumber, item.receivedAt]), scope, scope, syncId));
  }
  await env.DB.batch([sync, ...inserts]);
}

export async function saveSyncFailure(env: Env, context: Connection, checkpoint: string, errorCode: string) {
  await env.DB.prepare(`UPDATE notification_contexts SET last_error = ? WHERE scope = ? AND enabled = 1 AND checkpoint = ?
    AND EXISTS (SELECT 1 FROM connection WHERE version = ?)`)
    .bind(errorCode, scopeOf(context), checkpoint, context.version).run();
}

export async function reserveDelivery(env: Env, connection: Connection) {
  const now = Date.now();
  const scope = scopeOf(connection);
  const deliveryId = crypto.randomUUID();
  const rows = await env.DB.prepare(`WITH ctx AS MATERIALIZED (
      SELECT enabled_at FROM notification_contexts WHERE scope = ?1 AND enabled = 1
      AND EXISTS (SELECT 1 FROM connection WHERE version = ?2)
    ), eligible AS MATERIALIZED (
      SELECT deliveries.rowid, ksef_number, received_at, delivery_id FROM deliveries CROSS JOIN ctx
      WHERE scope = ?1 AND notified_at IS NULL AND (leased_until IS NULL OR leased_until <= ?3)
        AND julianday(received_at) > julianday(ctx.enabled_at)
    ), previous AS MATERIALIZED (
      SELECT delivery_id FROM eligible WHERE delivery_id IS NOT NULL
      ORDER BY received_at, ksef_number LIMIT 1
    ), selected AS MATERIALIZED (
      SELECT rowid FROM eligible WHERE delivery_id IS (SELECT delivery_id FROM previous)
      ORDER BY received_at, ksef_number LIMIT 20
    )
    UPDATE deliveries SET delivery_id = COALESCE(delivery_id, ?4), leased_until = ?5
    WHERE rowid IN (SELECT rowid FROM selected)
    RETURNING ksef_number, delivery_id, notified_at`)
    .bind(scope, connection.version, now, deliveryId, now + 15 * 60_000).all<Delivery>();
  return rows.results;
}

export async function releaseDelivery(env: Env, context: Connection, deliveryId: string) {
  await env.DB.prepare('UPDATE deliveries SET leased_until = NULL WHERE scope = ? AND delivery_id = ? AND notified_at IS NULL')
    .bind(scopeOf(context), deliveryId).run();
}

export async function confirmDelivery(env: Env, context: Connection, deliveryId: string) {
  const rows = await env.DB.prepare(`UPDATE deliveries SET notified_at = COALESCE(notified_at, ?)
    WHERE scope = ? AND delivery_id = ? AND EXISTS (SELECT 1 FROM connection WHERE version = ?)
    RETURNING ksef_number`).bind(Date.now(), scopeOf(context), deliveryId, context.version).all();
  return rows.results.length;
}

export async function history(env: Env, context: Connection, page: number) {
  const rows = await env.DB.prepare(`SELECT ksef_number, notified_at FROM deliveries WHERE scope = ? AND notified_at IS NOT NULL
    ORDER BY notified_at DESC, ksef_number LIMIT 21 OFFSET ?`).bind(scopeOf(context), page * 20).all<Delivery>();
  return { rows: rows.results.slice(0, 20), nextPage: rows.results.length > 20 ? page + 1 : null };
}
