import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { AppError } from './types';
import type { Env } from './types';

export function masterKey(env: Env) {
  if (!env.CREDENTIAL_KEY || !/^[0-9a-f]{64}$/i.test(env.CREDENTIAL_KEY)) {
    throw new AppError('storage_key_required', 'Configure a 32-byte CREDENTIAL_KEY in Worker Secrets.', 503);
  }
  return Buffer.from(env.CREDENTIAL_KEY, 'hex');
}

function dataKey(env: Env) {
  const master = masterKey(env);
  try {
    return Buffer.from(hkdfSync('sha256', master, Buffer.alloc(0), 'ksef-data/v1', 32));
  } finally { master.fill(0); }
}

export function sealText(env: Env, plain: string, aad: string) {
  const iv = randomBytes(12);
  const secretKey = dataKey(env);
  const plainBytes = Buffer.from(plain);
  try {
    const cipher = createCipheriv('aes-256-gcm', secretKey, iv);
    cipher.setAAD(Buffer.from(aad));
    const ciphertext = Buffer.concat([cipher.update(plainBytes), cipher.final()]);
    return ['v1', ...[iv, cipher.getAuthTag(), ciphertext].map(part => part.toString('base64url'))].join('.');
  } finally {
    secretKey.fill(0);
    plainBytes.fill(0);
  }
}

export function openText(env: Env, sealed: string, aad: string) {
  const secretKey = dataKey(env);
  try {
    const parts = sealed.split('.');
    if (parts[0] !== 'v1' || parts.length !== 4) throw new Error('format');
    const [iv, tag, body] = parts.slice(1).map(value => Buffer.from(value, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', secretKey, iv);
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString();
  } catch {
    throw new AppError('storage_key_invalid', 'Saved data could not be opened. Check the Worker encryption key.', 503);
  } finally { secretKey.fill(0); }
}
