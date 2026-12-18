import type { Env } from './types';

// Set at release build time from the KSEF_WIZARD_URL repository variable.
declare const KSEF_WIZARD_ORIGIN: string | undefined;

// Set at release build time from the KSEF_LICENSE_PUBLIC_KEY repository variable.
declare const KSEF_LICENSE_PUBLIC_KEY: string | undefined;

const pinned = typeof KSEF_WIZARD_ORIGIN === 'string' ? KSEF_WIZARD_ORIGIN : undefined;

export function wizardOrigin(env: Env) {
  try {
    return new URL(pinned ?? env.KSEF_WIZARD_URL ?? '').origin;
  } catch {
    return undefined;
  }
}

export const licensePublicKey = typeof KSEF_LICENSE_PUBLIC_KEY === 'string' ? KSEF_LICENSE_PUBLIC_KEY : undefined;
