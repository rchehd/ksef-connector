import { z } from 'zod';
import { AppError, idPattern } from '../types';
import { hex } from './release';
import type { WorkerRelease } from './release';

const api = 'https://api.cloudflare.com/client/v4';
const account = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/), name: z.string() });
const subdomain = z.object({ subdomain: z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/) });
const envelope = z.object({
  success: z.boolean(),
  result: z.unknown().optional(),
  errors: z.array(z.object({ code: z.number().int() })).optional(),
  result_info: z.object({ total_count: z.number().optional(), total_pages: z.number().optional() }).optional(),
});

export const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(32)));

export const workerOrigin = /^https:\/\/(ksef-[a-f0-9]{24})\.([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.workers\.dev$/;

class CloudflareError extends AppError {
  constructor(step: string, public readonly httpStatus: number, public readonly apiCode?: number) {
    super('cloudflare', `Cloudflare could not ${step} (HTTP ${httpStatus}${apiCode ? `, code ${apiCode}` : ''}).`, 502);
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

type Call = ReturnType<typeof client>;
type Binding = Record<string, string>;

function upload(release: WorkerRelease, bindings: Binding[], keepBindings?: string[]) {
  const form = new FormData();
  form.set('metadata', new Blob([JSON.stringify({
    main_module: release.main,
    compatibility_date: release.compatibilityDate,
    compatibility_flags: release.compatibilityFlags,
    observability: { redact_query_string: true, logs: { enabled: true, invocation_logs: false } },
    bindings,
    keep_bindings: keepBindings,
  })], { type: 'application/json' }));
  for (const module of release.modules) {
    const type = module.name.endsWith('.html') ? 'text/plain' : 'application/javascript+module';
    form.set(module.name, new Blob([module.content], { type }), module.name);
  }
  return { method: 'PUT', body: form };
}

const migrationSql = (migrations: WorkerRelease['migrations']) =>
  migrations.map(migration => `${migration.sql}\nINSERT INTO d1_migrations (name) VALUES ('${migration.name}');`).join('\n');

function confirmMigration(result: unknown) {
  if (!z.array(z.object({ success: z.literal(true) })).min(1).safeParse(result).success) {
    throw new AppError('migration', 'Cloudflare did not confirm the D1 migration.', 502);
  }
}

async function singleAccount(call: Call) {
  const result = await call('list authorized accounts', '/accounts?per_page=2');
  const accounts = z.array(account).parse(result.result);
  if (accounts.length !== 1 || (result.result_info?.total_count ?? 1) > 1 || (result.result_info?.total_pages ?? 1) > 1) {
    throw new AppError('account_selection', 'Limit the API token to one Cloudflare account under Account Resources, then try again.');
  }
  return { id: accounts[0].id, base: `/accounts/${accounts[0].id}` };
}

async function workersSubdomain(call: Call, path: string, name: string) {
  try {
    return subdomain.parse((await call('read the account subdomain', path)).result).subdomain;
  } catch (reason) {
    if (!(reason instanceof CloudflareError) || reason.apiCode !== 10007) throw reason;
  }
  return subdomain.parse((await call('register a workers.dev subdomain', path, json('PUT', { subdomain: name }))).result).subdomain;
}

interface DeployLicense {
  resolve(accountId: string): Promise<{ key: string; kind: 'demo' | 'paid'; expiresAt: string }>;
  contact?: string;
}

interface UpdateLicense {
  resolve(accountId: string): Promise<{ key?: string; kind: 'demo' | 'paid'; expiresAt: string }>;
  contact?: string;
}

export async function provision(token: string, release: WorkerRelease, wizardOrigin: string, fetcher: typeof fetch, license?: DeployLicense) {
  const call = client(token, fetcher);
  const { id, base } = await singleAccount(call);
  const granted = await license?.resolve(id);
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
      migrationSql(release.migrations);
    const migration = await call('initialize D1', d1 + '/query', json('POST', { sql }));
    confirmMigration(migration.result);
    const kv = await call('create KV', base + '/storage/kv/namespaces', json('POST', { title: name }));
    namespace = z.object({ id: z.string().regex(/^[a-f0-9]{32}$/) }).parse(kv.result).id;
    uploading = true;
    await call('upload the KSeF Worker', script, upload(release, [
      { type: 'd1', name: 'DB', id: database },
      { type: 'kv_namespace', name: 'OAUTH_KV', namespace_id: namespace },
      { type: 'plain_text', name: 'KSEF_WIZARD_URL', text: wizardOrigin },
      { type: 'secret_text', name: 'OWNER_KEY', text: ownerKey },
      { type: 'secret_text', name: 'CREDENTIAL_KEY', text: newSecret() },
      ...granted ? [
        { type: 'secret_text', name: 'LICENSE_KEY', text: granted.key },
        { type: 'plain_text', name: 'KSEF_ACCOUNT_ID', text: id },
        ...license?.contact ? [{ type: 'plain_text', name: 'KSEF_LICENSE_EMAIL', text: license.contact }] : [],
      ] : [],
    ]));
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
  return {
    ownerKey, endpoint: `https://${name}.${domain}.workers.dev/mcp`, version: release.version,
    license: granted && { kind: granted.kind, expiresAt: granted.expiresAt },
  };
}

const notFound = () => new AppError(
  'worker_not_found',
  'This Worker is not in the Cloudflare account of this token. Create the token in the account that holds the Worker.',
);
const settingsResult = z.object({ bindings: z.array(z.object({ type: z.string(), name: z.string() }).passthrough()) });
const appliedResult = z.array(z.object({ results: z.array(z.object({ name: z.string() })) })).min(1);

async function readBindings(call: Call, script: string) {
  let result: unknown;
  try {
    result = (await call('read the Worker settings', script + '/settings')).result;
  } catch (reason) {
    throw reason instanceof CloudflareError && reason.httpStatus === 404 ? notFound() : reason;
  }
  const { bindings } = settingsResult.parse(result);
  const database = z.string().regex(idPattern).safeParse(bindings.find(item => item.type === 'd1' && item.name === 'DB')?.id);
  const namespace = z.string().regex(/^[a-f0-9]{32}$/).safeParse(bindings.find(item => item.type === 'kv_namespace' && item.name === 'OAUTH_KV')?.namespace_id);
  if (!database.success || !namespace.success) throw notFound();
  return { database: database.data, namespace: namespace.data };
}

async function migrate(call: Call, database: string, release: WorkerRelease) {
  const d1 = `${database}/query`;
  const applied = appliedResult.parse((await call('read applied migrations', d1, json('POST', { sql: 'SELECT name FROM d1_migrations' }))).result);
  const known = new Set(applied[0].results.map(row => row.name));
  const pending = release.migrations.filter(migration => !known.has(migration.name));
  if (!pending.length) return;
  const migration = await call('migrate D1', d1, json('POST', { sql: migrationSql(pending) }));
  confirmMigration(migration.result);
}

export async function update(token: string, origin: string, release: WorkerRelease, wizardOrigin: string, fetcher: typeof fetch, license?: UpdateLicense) {
  const match = workerOrigin.exec(origin);
  if (!match) throw notFound();
  const call = client(token, fetcher);
  const { id, base } = await singleAccount(call);
  const script = `${base}/workers/scripts/${match[1]}`;
  let granted: Awaited<ReturnType<UpdateLicense['resolve']>> | undefined;
  try {
    const domain = subdomain.parse((await call('read the account subdomain', base + '/workers/subdomain')).result).subdomain;
    if (domain !== match[2]) throw notFound();
    const { database, namespace } = await readBindings(call, script);
    granted = await license?.resolve(id);
    await migrate(call, `${base}/d1/database/${database}`, release);
    await call('upload the KSeF Worker', script, upload(release, [
      { type: 'd1', name: 'DB', id: database },
      { type: 'kv_namespace', name: 'OAUTH_KV', namespace_id: namespace },
      { type: 'plain_text', name: 'KSEF_WIZARD_URL', text: wizardOrigin },
      ...granted ? [
        { type: 'plain_text', name: 'KSEF_ACCOUNT_ID', text: id },
        ...license?.contact ? [{ type: 'plain_text', name: 'KSEF_LICENSE_EMAIL', text: license.contact }] : [],
      ] : [],
    ], ['secret_text']));

    if (granted?.key) await call('store the license key', script + '/secrets', json('PUT', { name: 'LICENSE_KEY', text: granted.key, type: 'secret_text' }));
  } catch (reason) {
    if (reason instanceof AppError && (reason.code === 'worker_not_found' || reason.code.startsWith('license_'))) throw reason;
    const detail = reason instanceof AppError ? reason.message : 'Cloudflare returned an unexpected response.';
    throw new AppError('update', `${detail} Your Worker keeps running its previous version.`, 502);
  }
  return { version: release.version, endpoint: origin + '/mcp', license: granted && { kind: granted.kind, expiresAt: granted.expiresAt } };
}
