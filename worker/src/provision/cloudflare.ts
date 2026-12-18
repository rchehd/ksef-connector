import { z } from 'zod';
import { AppError, idPattern } from '../types';
import { hex } from './release';
import type { WorkerRelease } from './release';

const api = 'https://api.cloudflare.com/client/v4';
const cookieToken = /^[0-9a-f]{64}$/;
const account = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/), name: z.string() });
const subdomain = z.object({ subdomain: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/) });
const envelope = z.object({
  success: z.boolean(),
  result: z.unknown().optional(),
  errors: z.array(z.object({ code: z.number().int() })).optional(),
  result_info: z.object({ total_count: z.number().optional(), total_pages: z.number().optional() }).optional(),
});

export const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const isSecret = (value: string) => cookieToken.test(value);

class CloudflareError extends AppError {
  constructor(step: string, status: number, public readonly apiCode?: number) {
    super('cloudflare', `Cloudflare could not ${step} (HTTP ${status}${apiCode ? `, code ${apiCode}` : ''}).`, 502);
  }
}

function client(token: string, fetcher: typeof fetch) {
  return async (step: string, path: string, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', 'Bearer ' + token);
    const response = await fetcher(api + path, { ...init, headers, redirect: 'error', signal: AbortSignal.timeout(30_000) });
    const body = envelope.safeParse(await response.json().catch(() => undefined));
    if (!response.ok || !body.success || !body.data.success) {
      throw new CloudflareError(step, response.status, body.success ? body.data.errors?.[0]?.code : undefined);
    }
    return body.data;
  };
}

function json(method: string, body: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function upload(release: WorkerRelease, databaseId: string, namespaceId: string, ownerKey: string, credentialKey: string) {
  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify({
    main_module: release.main,
    compatibility_date: release.compatibilityDate,
    compatibility_flags: release.compatibilityFlags,
    observability: { redact_query_string: true, logs: { enabled: true, invocation_logs: false } },
    bindings: [
      { type: 'd1', name: 'DB', id: databaseId },
      { type: 'kv_namespace', name: 'OAUTH_KV', namespace_id: namespaceId },
      { type: 'secret_text', name: 'OWNER_KEY', text: ownerKey },
      { type: 'secret_text', name: 'CREDENTIAL_KEY', text: credentialKey },
    ],
  })], { type: 'application/json' }));
  for (const module of release.modules) {
    const type = module.name.endsWith('.html') ? 'text/plain' : 'application/javascript+module';
    form.set(module.name, new Blob([module.content], { type }), module.name);
  }
  return { method: 'PUT', body: form };
}

async function workersSubdomain(call: ReturnType<typeof client>, path: string, name: string) {
  try {
    return subdomain.parse((await call('read the account subdomain', path)).result).subdomain;
  } catch (reason) {
    if (!(reason instanceof CloudflareError) || reason.apiCode !== 10007) throw reason;
  }
  return subdomain.parse((await call('register a workers.dev subdomain', path, json('PUT', { subdomain: name }))).result).subdomain;
}

export async function provision(token: string, release: WorkerRelease, fetcher: typeof fetch) {
  const call = client(token, fetcher);
  const result = await call('list authorized accounts', '/accounts?per_page=2');
  const accounts = z.array(account).parse(result.result);
  if (accounts.length !== 1 || (result.result_info?.total_count ?? 1) > 1 || (result.result_info?.total_pages ?? 1) > 1) {
    throw new AppError('account_selection', 'Restart setup and authorize exactly one Cloudflare account on the consent screen.');
  }
  const base = `/accounts/${accounts[0].id}`;
  const name = 'ksef-' + newSecret().slice(0, 24);
  const script = base + '/workers/scripts/' + name;
  const domain = await workersSubdomain(call, base + '/workers/subdomain', name);
  const ownerKey = newSecret();
  let database: string | undefined;
  let namespace: string | undefined;
  let uploading = false;
  try {
    const db = await call('create D1', base + '/d1/database', json('POST', { name }));
    database = z.object({ uuid: z.string().regex(idPattern) }).parse(db.result).uuid;
    const d1 = base + '/d1/database/' + database;
    const sql = 'CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);\n' +
      release.migrations.map(migration => `${migration.sql}\nINSERT INTO d1_migrations (name) VALUES ('${migration.name}');`).join('\n');
    const migration = await call('initialize D1', d1 + '/query', json('POST', { sql }));
    const statements = z.array(z.object({ success: z.literal(true) })).min(1).safeParse(migration.result);
    if (!statements.success) throw new AppError('migration', 'Cloudflare did not confirm the D1 migration.', 502);
    const kv = await call('create KV', base + '/storage/kv/namespaces', json('POST', { title: name }));
    namespace = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/) }).parse(kv.result).id;
    uploading = true;
    await call('upload the KSeF Worker', script, upload(release, database, namespace, ownerKey, newSecret()));
    await call('enable the Worker address', script + '/subdomain', json('POST', { enabled: true, previews_enabled: false }));
  } catch (reason) {
    if (!uploading) {
      const cleanup = [];
      if (database) cleanup.push(call('remove unused D1', base + '/d1/database/' + database, { method: 'DELETE' }));
      if (namespace) cleanup.push(call('remove unused KV', base + '/storage/kv/namespaces/' + namespace, { method: 'DELETE' }));
      await Promise.allSettled(cleanup);
    }
    const detail = reason instanceof AppError ? reason.message : 'Cloudflare returned an unexpected response.';
    throw new AppError('deployment', `${detail} Check installation ${name} in your Cloudflare dashboard before retrying.`, 502);
  }
  return { ownerKey, endpoint: `https://${name}.${domain}.workers.dev/mcp`, version: release.version };
}
