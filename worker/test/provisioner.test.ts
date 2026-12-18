import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { serveProvisioner } from '../src/provision';
import { hex } from '../src/provision/release';

const origin = 'https://deploy.example';
const token = 'f'.repeat(40);
const releaseKey = 'worker-v0.1.0/ksef-worker.json';
const accountId = 'a'.repeat(32);
const database = 'b'.repeat(8) + '-bbbb-bbbb-bbbb-' + 'b'.repeat(12);
const namespace = 'c'.repeat(32);
const accountPath = '/client/v4/accounts/' + accountId;
const packageBody = JSON.stringify({
  version: '0.1.0', compatibilityDate: '2026-12-17', compatibilityFlags: [], main: 'index.js',
  modules: [
    { name: 'index.js', content: 'export default {};' },
    { name: 'widget.html', content: '<p>Mock widget</p>' },
  ],
  migrations: [{ name: '0001_connector.sql', sql: 'CREATE TABLE invoices (id TEXT);' }],
});

function success(result: unknown) {
  return Response.json({ success: true, result });
}

async function fixture(scenario: 'success' | 'release' | 'migration' | 'multiple' = 'success') {
  const sha256 = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(packageBody))));
  const env = {
    KSEF_RELEASE_KEY: releaseKey,
    KSEF_RELEASE_SHA256: scenario === 'release' ? '0'.repeat(64) : sha256,
    RELEASES: {
      get: async (key: string, type: string) => {
        expect(type).toBe('arrayBuffer');
        return key === releaseKey ? new TextEncoder().encode(packageBody).buffer : null;
      },
    },
  };
  const apiCalls: string[] = [];
  let ownerCode = '';
  let installation = '';
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const auth = new Headers(init?.headers).get('Authorization');
    expect(url.hostname).toBe('api.cloudflare.com');
    expect(auth).toBe('Bearer ' + token);
    expect(init?.redirect).toBe('error');
    const path = url.pathname;
    apiCalls.push(method + ' ' + path);
    if (path === '/client/v4/accounts') return success(scenario === 'multiple' ?
      [{ id: accountId, name: 'Mock' }, { id: namespace, name: 'Other' }] : [{ id: accountId, name: 'Mock' }]);
    if (path === accountPath + '/workers/subdomain') {
      if (method === 'GET') return Response.json({ success: false, errors: [{ code: 10007 }] }, { status: 404 });
      expect(method).toBe('PUT');
      installation = z.string().regex(/^ksef-[0-9a-f]{24}$/).parse(JSON.parse(String(init?.body)).subdomain);
      return success({ subdomain: 'fixture' });
    }
    if (path === accountPath + '/d1/database') {
      expect(JSON.parse(String(init?.body))).toEqual({ name: installation });
      return success({ uuid: database });
    }
    if (path === accountPath + '/d1/database/' + database + '/query') {
      const sql = JSON.parse(String(init?.body)).sql;
      expect(sql).toContain('CREATE TABLE d1_migrations');
      expect(sql).toContain('CREATE TABLE invoices');
      expect(sql).toContain("VALUES ('0001_connector.sql')");
      return success([{ success: scenario !== 'migration' }]);
    }
    if (path === accountPath + '/d1/database/' + database && method === 'DELETE') return success({});
    if (path === accountPath + '/storage/kv/namespaces') {
      expect(JSON.parse(String(init?.body))).toEqual({ title: installation });
      return success({ id: namespace });
    }
    if (path === accountPath + '/workers/scripts/' + installation) {
      expect(method).toBe('PUT');
      const form = init?.body;
      if (!(form instanceof FormData)) throw new Error('Expected multipart upload');
      const metadata = JSON.parse(await (form.get('metadata') as Blob).text());
      expect(metadata.main_module).toBe('index.js');
      expect(metadata.bindings).toEqual([
        { type: 'd1', id: database, name: 'DB' },
        { type: 'kv_namespace', namespace_id: namespace, name: 'OAUTH_KV' },
        { type: 'plain_text', name: 'KSEF_WIZARD_URL', text: expect.any(String) },
        { type: 'secret_text', name: 'OWNER_KEY', text: expect.stringMatching(/^[0-9a-f]{64}$/) },
        { type: 'secret_text', name: 'CREDENTIAL_KEY', text: expect.stringMatching(/^[0-9a-f]{64}$/) },
      ]);
      ownerCode = metadata.bindings[3].text;
      expect(ownerCode).not.toBe(metadata.bindings[4].text);
      expect((form.get('index.js') as Blob).type).toBe('application/javascript+module');
      expect((form.get('widget.html') as Blob).type).toBe('text/plain');
      return success({});
    }
    if (path === accountPath + '/workers/scripts/' + installation + '/subdomain') {
      expect(method).toBe('POST');
      expect(JSON.parse(String(init?.body))).toEqual({ enabled: true, previews_enabled: false });
      return success({});
    }
    throw new Error('Unexpected mocked call: ' + method + ' ' + path);
  };
  const browser = (path: string, init?: RequestInit) => serveProvisioner(new Request(origin + path, init), env, fetcher);
  const submit = (value = token, from = origin) => browser('/deploy', {
    method: 'POST', headers: { Origin: from }, body: new URLSearchParams({ token: value }),
  });
  return { submit, browser, apiCalls, ownerCode: () => ownerCode, installation: () => installation };
}

describe('mock BYO Cloudflare installation', () => {
  it('deploys the package with the pasted API token', async () => {
    const mock = await fixture();
    const start = await (await mock.browser('/')).text();
    expect(start).toContain('https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=');
    const response = await mock.submit();
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const page = await response.text();
    expect(page).toContain(mock.ownerCode());
    expect(page).toContain(`https://${mock.installation()}.fixture.workers.dev/mcp`);
    expect(page).not.toContain(token);
  });

  it('rejects a malformed token or a cross-site post before contacting Cloudflare', async () => {
    const mock = await fixture();
    expect((await mock.submit('not a token')).status).toBe(400);
    expect((await mock.submit(token, 'https://evil.example')).status).toBe(404);
    expect(mock.apiCalls).toEqual([]);
  });

  it('rejects a release checksum mismatch before provisioning resources', async () => {
    const mock = await fixture('release');
    const response = await mock.submit();
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('could not be verified');
    expect(mock.apiCalls).toEqual([]);
  });

  it('rejects multiple accounts before provisioning resources', async () => {
    const mock = await fixture('multiple');
    const response = await mock.submit();
    expect(response.status).toBe(400);
    expect(mock.apiCalls).toEqual(['GET /client/v4/accounts']);
  });

  it('removes its unused D1 database when migration fails before Worker upload', async () => {
    const mock = await fixture('migration');
    const response = await mock.submit();
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('did not confirm the D1 migration');
    expect(mock.apiCalls.at(-1)).toBe('DELETE ' + accountPath + '/d1/database/' + database);
    expect(mock.apiCalls.some(call => call.includes('/workers/scripts/'))).toBe(false);
  });
});
