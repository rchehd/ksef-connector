import { z } from 'zod';
import { accountPattern, licenseKeyPattern } from './license-types';
import { AppError } from './types';
import type { Env } from './types';
import { openText, sealText } from './vault';
import { wizardOrigin } from './wizard';

const day = 86_400_000;
const grace = 7 * day;
const aad = 'license:key';
const reasons = ['invalid_input', 'unknown', 'wrong_product', 'revoked', 'expired', 'wrong_account', 'unavailable'] as const;
const checkSchema = z.union([
  z.object({ valid: z.literal(true), kind: z.enum(['demo', 'paid']), expiresAt: z.string() }),
  z.object({ valid: z.literal(false), reason: z.enum(reasons) }),
]);

interface Row {
  sealed_key: string | null;
  valid: number | null;
  kind: 'demo' | 'paid' | null;
  expires_at: string | null;
  reason: string | null;
  checked_at: string | null;
}

export interface LicenseStatus {
  state: 'active' | 'expiring' | 'grace' | 'blocked' | 'unchecked';
  kind?: 'demo' | 'paid';
  expiresAt?: string;
  graceUntil?: string;
  reason?: string;
  accountId?: string;
  contact?: string;
}

export const licensingEnabled = (env: Env) => !env.KSEF_MOCK_URL;

const configured = (env: Env) => !!wizardOrigin(env) && accountPattern.test(env.KSEF_ACCOUNT_ID ?? '');

const readRow = (env: Env) => env.DB.prepare('SELECT * FROM license_state WHERE slot = 1').first<Row>();

function currentKey(env: Env, row: Row | null) {
  if (row?.sealed_key) {
    try {
      return openText(env, row.sealed_key, aad);
    } catch {
      return env.LICENSE_KEY;
    }
  }

  return env.LICENSE_KEY;
}

async function query(env: Env, key?: string) {
  try {
    const response = await fetch(`${wizardOrigin(env)}/api/license`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(key ? { key, account: env.KSEF_ACCOUNT_ID } : { account: env.KSEF_ACCOUNT_ID }),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    const parsed = checkSchema.safeParse(await response.json().catch(() => undefined));

    if (parsed.success && !(!parsed.data.valid && parsed.data.reason === 'unavailable')) return parsed.data;
  } catch {
    // network failure is reported below
  }

  console.error(JSON.stringify({ operation: 'license_check', code: 'unavailable' }));

  return undefined;
}

async function store(env: Env, result: z.infer<typeof checkSchema>, sealedKey?: string) {
  await env.DB.prepare(`INSERT INTO license_state(slot, sealed_key, valid, kind, expires_at, reason, checked_at) VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)
    ON CONFLICT(slot) DO UPDATE SET sealed_key = COALESCE(?1, license_state.sealed_key), valid = ?2,
      kind = COALESCE(?3, license_state.kind), expires_at = COALESCE(?4, license_state.expires_at), reason = ?5, checked_at = ?6`)
    .bind(sealedKey ?? null, result.valid ? 1 : 0, result.valid ? result.kind : null, result.valid ? result.expiresAt : null,
      result.valid ? null : result.reason, new Date().toISOString()).run();
}

export async function refreshLicense(env: Env, force = false) {
  if (!licensingEnabled(env) || !configured(env)) return undefined;

  const row = await readRow(env);

  if (!force && row?.checked_at && Date.now() - Date.parse(row.checked_at) < day) return row;

  const result = await query(env, currentKey(env, row));

  if (result) await store(env, result);

  return readRow(env);
}

function statusOf(env: Env, row: Row | null): LicenseStatus {
  const base = { accountId: env.KSEF_ACCOUNT_ID, contact: env.KSEF_LICENSE_EMAIL || undefined };

  if (!configured(env)) return { state: 'blocked', reason: 'misconfigured', ...base };

  if (!row?.checked_at) return { state: 'unchecked', ...base };

  const kind = row.kind ?? undefined;
  const expiresAt = row.expires_at ?? undefined;
  const ended = row.reason === 'expired' || (!!row.valid && !!expiresAt && Date.parse(expiresAt) <= Date.now());

  if (row.valid && !ended) {
    const soon = Date.parse(expiresAt!) - Date.now() <= 7 * day;

    return { state: soon ? 'expiring' : 'active', kind, expiresAt, ...base };
  }

  if (ended) {
    const until = expiresAt ? Date.parse(expiresAt) + grace : 0;

    if (until > Date.now()) return { state: 'grace', kind, expiresAt, graceUntil: new Date(until).toISOString(), ...base };

    return { state: 'blocked', kind, expiresAt, reason: 'expired', ...base };
  }

  return { state: 'blocked', reason: row.reason ?? undefined, ...base };
}

export async function licenseStatus(env: Env) {
  if (!licensingEnabled(env)) return undefined;

  return statusOf(env, await readRow(env));
}

export async function requireLicense(env: Env) {
  if (!licensingEnabled(env)) return;

  try {
    await refreshLicense(env);
  } catch {
    console.error(JSON.stringify({ operation: 'license_refresh', code: 'refresh_failed' }));

    return;
  }

  if ((await licenseStatus(env))?.state === 'blocked') {
    throw new AppError('license_blocked', 'The KSeF Connector license is not active. Enter a license key in KSeF Connector settings.', 402);
  }
}

export async function saveLicenseKey(env: Env, value: unknown) {
  const key = typeof value === 'string' ? value.trim() : '';

  if (!licenseKeyPattern.test(key)) throw new AppError('license_invalid', 'Enter a valid license key.', 400);

  if (!licensingEnabled(env) || !configured(env)) {
    throw new AppError('license_unavailable', 'The license service is unavailable. Try again later.', 503);
  }

  const result = await query(env, key);

  if (!result) throw new AppError('license_unavailable', 'The license service is unavailable. Try again later.', 503);

  if (!result.valid) {
    if (result.reason === 'revoked') throw new AppError('license_revoked', 'This license key has been revoked.', 402);

    if (result.reason === 'expired') throw new AppError('license_expired', 'This license key has expired. Enter a new key.', 402);

    throw new AppError('license_invalid', 'This license key is not valid for this Cloudflare account.', 402);
  }

  await store(env, result, sealText(env, key, aad));

  return licenseStatus(env);
}
