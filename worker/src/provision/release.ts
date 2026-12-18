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

export const releaseURL = /^https:\/\/github\.com\/rchehd\/ksef-connector\/releases\/download\/worker-v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?\/ksef-worker\.json$/;

export async function loadRelease(url: string, digest: string, fetcher: typeof fetch) {
  const invalid = () => new AppError('invalid_release', 'The pinned KSeF Worker package could not be verified.', 502);
  const response = await fetcher(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok || !response.body) throw invalid();
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > 8 * 1024 * 1024) {
      await reader.cancel();
      throw invalid();
    }
    chunks.push(chunk.value);
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  if (hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))) !== digest) throw invalid();
  let content: unknown;
  try { content = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw invalid(); }
  const release = releaseSchema.safeParse(content);
  if (!release.success || !url.endsWith(`/worker-v${release.data.version}/ksef-worker.json`)) throw invalid();
  return release.data;
}
