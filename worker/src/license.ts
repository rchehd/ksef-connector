import { z } from 'zod';
import { accountPattern, licenseKeyPattern, licenseProduct } from './license-types';
import { AppError } from './types';
import type { Env } from './types';
import { openText, sealText } from './vault';
import { licensePublicKey, wizardOrigin } from './wizard';

const day = 86_400_000;
const grace = 7 * day;
const unverifiedLimit = 3 * day;
const skew = 5 * 60_000;
const aad = 'license:key';
const reasons = ['invalid_input', 'unknown', 'wrong_product', 'revoked', 'expired', 'wrong_account', 'unavailable'] as const;
const payloadSchema = z.object({
  product: z.literal(licenseProduct),
  account: z.string(),
  valid: z.boolean(),
  kind: z.enum(['demo', 'paid']).optional(),
  expiresAt: z.string().optional(),
  reason: z.enum(reasons).optional(),
  issuedAt: z.string().refine(value => Date.parse(value) <= Date.now() + skew),
}).refine(data => data.valid ? !!data.kind && !!data.expiresAt : !!data.reason);

type Check = { valid: true; kind: 'demo' | 'paid'; expiresAt: string } | { valid: false; reason: (typeof reasons)[number] };

let keyPromise: Promise<CryptoKey> | undefined;

interface Row {
  sealed_key: string | null;
  valid: number | null;
  kind: 'demo' | 'paid' | null;
  expires_at: string | null;
  reason: string | null;
  checked_at: string | null;
  issued_at: string | null;
  first_attempt_at: string | null;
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

const configured = (env: Env) => !!wizardOrigin(env) && accountPattern.test(env.KSEF_ACCOUNT_ID ?? '') && !!licensePublicKey;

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

const bytesOf = (value: string) => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));

async function verifyToken(env: Env, token: string) {
  try {
    const parts = token.split('.');

    if (parts.length !== 3 || parts[0] !== 'v1') return undefined;

    const signature = bytesOf(parts[2]);

    if (signature.length !== 64) return undefined;

    keyPromise ??= crypto.subtle.importKey('spki', Uint8Array.from(atob(licensePublicKey!), char => char.charCodeAt(0)), { name: 'Ed25519' }, false, ['verify']);

    const verified = await crypto.subtle.verify({ name: 'Ed25519' }, await keyPromise, signature, new TextEncoder().encode(`v1.${parts[1]}`));

    if (!verified) return undefined;

    const payload = payloadSchema.parse(JSON.parse(new TextDecoder().decode(bytesOf(parts[1]))));

    return payload.account === env.KSEF_ACCOUNT_ID ? payload : undefined;
  } catch {
    return undefined;
  }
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
    const body = await response.json().catch(() => undefined) as { token?: unknown; reason?: unknown } | undefined;

    if (typeof body?.token !== 'string') {
      console.error(JSON.stringify({ operation: 'license_check', code: body?.reason === 'unavailable' ? 'unavailable' : 'bad_signature' }));

      return undefined;
    }

    const payload = await verifyToken(env, body.token);

    if (payload && !(!payload.valid && payload.reason === 'unavailable')) {
      const result: Check = payload.valid ?
        { valid: true, kind: payload.kind!, expiresAt: payload.expiresAt! } :
        { valid: false, reason: payload.reason! };

      return { result, issuedAt: payload.issuedAt };
    }

    console.error(JSON.stringify({ operation: 'license_check', code: payload ? 'unavailable' : 'bad_signature' }));
  } catch {
    console.error(JSON.stringify({ operation: 'license_check', code: 'unavailable' }));
  }

  return undefined;
}

async function store(env: Env, checked: { result: Check; issuedAt: string }, sealedKey?: string) {
  const { result, issuedAt } = checked;
  const row = await readRow(env);

  if (row?.issued_at && Date.parse(row.issued_at) > Date.parse(issuedAt)) {
    console.error(JSON.stringify({ operation: 'license_check', code: 'stale_token' }));

    return;
  }

  await env.DB.prepare(`INSERT INTO license_state(slot, sealed_key, valid, kind, expires_at, reason, checked_at, issued_at) VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7)
    ON CONFLICT(slot) DO UPDATE SET sealed_key = COALESCE(?1, license_state.sealed_key), valid = ?2,
      kind = COALESCE(?3, license_state.kind), expires_at = COALESCE(?4, license_state.expires_at), reason = ?5, checked_at = ?6, issued_at = ?7`)
    .bind(sealedKey ?? null, result.valid ? 1 : 0, result.valid ? result.kind : null, result.valid ? result.expiresAt : null,
      result.valid ? null : result.reason, new Date().toISOString(), issuedAt).run();
}

export async function refreshLicense(env: Env, force = false) {
  if (!licensingEnabled(env) || !configured(env)) return undefined;

  const row = await readRow(env);

  if (!force && row?.checked_at && Date.now() - Date.parse(row.checked_at) < day) return row;

  if (!row?.first_attempt_at) {
    await env.DB.prepare('INSERT INTO license_state(slot, first_attempt_at) VALUES (1, ?1) ON CONFLICT(slot) DO UPDATE SET first_attempt_at = ?1')
      .bind(new Date().toISOString()).run();
  }

  const checked = await query(env, currentKey(env, row));

  if (checked) await store(env, checked);

  return readRow(env);
}

function statusOf(env: Env, row: Row | null): LicenseStatus {
  const base = { accountId: env.KSEF_ACCOUNT_ID, contact: env.KSEF_LICENSE_EMAIL || undefined };

  if (!configured(env)) return { state: 'blocked', reason: 'misconfigured', ...base };

  if (!row?.checked_at) {
    if (row?.first_attempt_at && Date.now() - Date.parse(row.first_attempt_at) >= unverifiedLimit) {
      return { state: 'blocked', reason: 'unverified', ...base };
    }

    return { state: 'unchecked', ...base };
  }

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

  const checked = await query(env, key);

  if (!checked) throw new AppError('license_unavailable', 'The license service is unavailable. Try again later.', 503);

  const { result } = checked;

  if (!result.valid) {
    if (result.reason === 'revoked') throw new AppError('license_revoked', 'This license key has been revoked.', 402);

    if (result.reason === 'expired') throw new AppError('license_expired', 'This license key has expired. Enter a new key.', 402);

    throw new AppError('license_invalid', 'This license key is not valid for this Cloudflare account.', 402);
  }

  await store(env, checked, sealText(env, key, aad));

  return licenseStatus(env);
}
