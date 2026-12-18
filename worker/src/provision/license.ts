import { AppError } from '../types';
import { licenseKeyPattern, licenseProduct } from '../license-types';
import type { LicenseCheck, LicenseRPC } from '../license-types';

type Kind = 'demo' | 'paid';

const unavailable = () => new AppError('license_unavailable', 'The license service is unavailable. Try again later.', 503);

export function licenseError(reason: string) {
  switch (reason) {
    case 'demo_used': return new AppError('demo_used', 'The 30-day trial for this Cloudflare account has been used. Enter a license key.', 402);
    case 'revoked': return new AppError('license_revoked', 'This license key has been revoked.', 402);
    case 'expired': return new AppError('license_expired', 'This license key has expired. Enter a new key.', 402);
    case 'unknown':
    case 'wrong_product':
    case 'wrong_account':
    case 'invalid_input':
    case 'unknown_product':
      return new AppError('license_invalid', 'This license key is not valid for this Cloudflare account.', 402);
    default: return unavailable();
  }
}

export function readLicenseKey(value: unknown) {
  const key = typeof value === 'string' ? value.trim() : '';

  if (!key) return undefined;

  if (!licenseKeyPattern.test(key)) throw new AppError('license_invalid', 'This license key is not valid for this Cloudflare account.', 400);

  return key;
}

async function rpc<T>(call: () => Promise<T>) {
  try {
    return await call();
  } catch {
    console.error(JSON.stringify({ operation: 'license_rpc', code: 'unavailable' }));

    throw unavailable();
  }
}

function accepted(result: LicenseCheck) {
  if (!result.valid) throw licenseError(result.reason);

  return { kind: result.kind, expiresAt: result.expiresAt };
}

async function demo(licenses: LicenseRPC, account: string) {
  const result = await rpc(() => licenses.demo(licenseProduct, account));

  if ('error' in result) throw licenseError(result.error);

  return { key: result.key, kind: 'demo' as Kind, expiresAt: result.expiresAt };
}

async function entered(licenses: LicenseRPC, account: string, key: string) {
  return { key, ...accepted(await rpc(() => licenses.check(licenseProduct, key, account))) };
}

export async function grantForDeploy(licenses: LicenseRPC, account: string, key?: string) {
  return key ? entered(licenses, account, key) : demo(licenses, account);
}

export async function grantForUpdate(licenses: LicenseRPC, account: string, key?: string): Promise<{ key?: string; kind: Kind; expiresAt: string }> {
  if (key) return entered(licenses, account, key);

  const current = await rpc(() => licenses.account(licenseProduct, account));

  if (current.valid) return { kind: current.kind, expiresAt: current.expiresAt };

  if (current.reason !== 'unknown') throw licenseError(current.reason);

  try {
    return await demo(licenses, account);
  } catch (reason) {
    if (reason instanceof AppError && reason.code === 'demo_used') {
      throw new AppError('license_required', 'This Cloudflare account has no active KSeF Connector license. Enter a license key.', 402);
    }

    throw reason;
  }
}
