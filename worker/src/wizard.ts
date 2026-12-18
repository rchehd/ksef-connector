import type { Env } from './types';

// Set at release build time from the KSEF_WIZARD_URL repository variable.
declare const KSEF_WIZARD_ORIGIN: string | undefined;

const pinned = typeof KSEF_WIZARD_ORIGIN === 'string' ? KSEF_WIZARD_ORIGIN : undefined;

export function wizardOrigin(env: Env) {
  try {
    return new URL(pinned ?? env.KSEF_WIZARD_URL ?? '').origin;
  } catch {
    return undefined;
  }
}
