import { z } from 'zod';
import { version } from '../package.json';
import type { Env } from './types';

const release = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/) });

const numbers = (value: string) => value.split('-')[0].split('.').map(Number);

function isNewer(latest: string, current: string) {
  const [a, b] = [numbers(latest), numbers(current)];

  for (let index = 0; index < 3; index++) {
    if (a[index] !== b[index]) return a[index] > b[index];
  }

  return false;
}

export async function availableUpdate(env: Env, origin: string) {
  if (!env.KSEF_WIZARD_URL) return undefined;

  try {
    const wizard = new URL(env.KSEF_WIZARD_URL).origin;
    const response = await fetch(wizard + '/api/release', { redirect: 'error', signal: AbortSignal.timeout(3000) });
    const latest = release.parse(await response.json()).version;

    if (!response.ok || !isNewer(latest, version)) return undefined;

    return { version: latest, url: `${wizard}/update?worker=${encodeURIComponent(origin)}` };
  } catch {
    return undefined;
  }
}
