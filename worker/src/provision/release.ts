import { z } from 'zod';
import { AppError } from '../types';

const releaseSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/),
  main: z.literal('index.js'),
  compatibilityDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  compatibilityFlags: z.array(z.string().regex(/^[a-z0-9_]+$/)),
  modules: z.array(z.object({
    name: z.string().regex(/^[A-Za-z0-9_-]+\.(?:js|html)$/),
    content: z.string().min(1),
  })).min(1),
  migrations: z.array(z.object({
    name: z.string().regex(/^\d{4}_[A-Za-z0-9_-]+\.sql$/),
    sql: z.string().min(1),
  })).min(1),
}).refine(value =>
  value.modules.some(module => module.name === value.main) &&
  new Set(value.modules.map(module => module.name)).size === value.modules.length &&
  new Set(value.migrations.map(migration => migration.name)).size === value.migrations.length);

export type WorkerRelease = z.infer<typeof releaseSchema>;

export function hex(bytes: Uint8Array) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export const releaseKey = /^worker-v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\/ksef-worker\.json$/;

export async function loadRelease(releases: KVNamespace, key: string, digest: string) {
  const invalid = () => new AppError('invalid_release', 'The pinned KSeF Worker package could not be verified.', 502);
  let bytes: ArrayBuffer | null;
  try { bytes = await releases.get(key, 'arrayBuffer'); }
  catch { throw invalid(); }

  if (!bytes || bytes.byteLength > 8 * 1024 * 1024) throw invalid();
  if (hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))) !== digest) throw invalid();

  let content: unknown;
  try { content = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw invalid(); }

  const release = releaseSchema.safeParse(content);
  if (!release.success || key !== `worker-v${release.data.version}/ksef-worker.json`) throw invalid();
  return release.data;
}
