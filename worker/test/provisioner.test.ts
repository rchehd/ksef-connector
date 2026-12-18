import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { serveProvisioner } from '../src/provision';
import { hex } from '../src/provision/release';

const origin = 'https://deploy.example';
const releaseUrl = 'https://github.com/rchehd/ksef-connector/releases/download/v0.1.0/ksef-worker.json';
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
    PROVISIONER_ORIGIN: origin, CF_OAUTH_CLIENT_ID: 'fixture-client', CF_OAUTH_SCOPES: 'workers:write d1:write kv:write',
    KSEF_RELEASE_URL: releaseUrl, KSEF_RELEASE_SHA256: scenario === 'release' ? '0'.repeat(64) : sha256,
  };
  const apiCalls: string[] = [];
  let verifier: string | null = null;
  let ownerCode = '';
  let installation = '';
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const auth = new Headers(init?.headers).get('Authorization');
    if (url.href === releaseUrl) {
      expect(auth).toBeNull();
      return new Response(packageBody);
    }
    if (url.href === 'https://dash.cloudflare.com/oauth2/token') {
      expect(auth).toBeNull();
      const body = new URLSearchParams(String(init?.body));
      expect(body.get('client_id')).toBe('fixture-client');
      expect(body.get('redirect_uri')).toBe(origin + '/callback');
      expect(body.get('code')).toBe('fixture-code');
      verifier = body.get('code_verifier');
      return Response.json({ access_token: 'fixture-token' });
    }
    expect(url.hostname).toBe('api.cloudflare.com');
    expect(auth).toBe('Bearer fixture-token');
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
        { type: 'secret_text', name: 'OWNER_KEY', text: expect.stringMatching(/^[0-9a-f]{64}$/) },
        { type: 'secret_text', name: 'CREDENTIAL_KEY', text: expect.stringMatching(/^[0-9a-f]{64}$/) },
      ]);
      ownerCode = metadata.bindings[2].text;
      expect(ownerCode).not.toBe(metadata.bindings[3].text);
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
  const start = () => browser('/authorize', { method: 'POST', headers: { Origin: origin } });
  async function callback(valid = true) {
    const login = await start();
    expect(login.status).toBe(303);
    const authorization = new URL(login.headers.get('Location')!);
    const state = valid ? authorization.searchParams.get('state') : '0'.repeat(64);
    const cookie = login.headers.get('Set-Cookie')!;
    expect(cookie).toContain('HttpOnly; Secure; SameSite=Lax');
    return {
      authorization,
      response: await browser(`/callback?code=fixture-code&state=${state}`, { headers: { Cookie: cookie.split(';')[0] } }),
    };
  }
  return { callback, browser, apiCalls, verifier: () => verifier, ownerCode: () => ownerCode, installation: () => installation };
}

describe('mock BYO Cloudflare installation', () => {
  it('uses PKCE and deploys an authorized package into the selected account', async () => {
    const mock = await fixture();
    expect(await (await mock.browser('/')).text()).toContain('Continue to Cloudflare');
    const { authorization, response } = await mock.callback();
    expect(authorization.origin + authorization.pathname).toBe('https://dash.cloudflare.com/oauth2/auth');
    expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
    const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(mock.verifier()!)));
    expect(authorization.searchParams.get('code_challenge')).toBe(
      btoa(String.fromCharCode(...digest)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const page = await response.text();
    expect(page).toContain(mock.ownerCode());
    expect(page).toContain(`https://${mock.installation()}.fixture.workers.dev/mcp`);
    expect(page).not.toContain('fixture-token');
  });

  it('rejects invalid OAuth state before contacting Cloudflare', async () => {
    const mock = await fixture();
    const { response } = await mock.callback(false);
    expect(response.status).toBe(400);
    expect(mock.verifier()).toBeNull();
    expect(mock.apiCalls).toEqual([]);
  });

  it('rejects a release checksum mismatch before provisioning resources', async () => {
    const mock = await fixture('release');
    const { response } = await mock.callback();
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('could not be verified');
    expect(mock.apiCalls).toEqual([]);
  });

  it('rejects multiple accounts before provisioning resources', async () => {
    const mock = await fixture('multiple');
    const { response } = await mock.callback();
    expect(response.status).toBe(400);
    expect(mock.apiCalls).toEqual(['GET /client/v4/accounts']);
  });

  it('removes its unused D1 database when migration fails before Worker upload', async () => {
    const mock = await fixture('migration');
    const { response } = await mock.callback();
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('did not confirm the D1 migration');
    expect(mock.apiCalls.at(-1)).toBe('DELETE ' + accountPath + '/d1/database/' + database);
    expect(mock.apiCalls.some(call => call.includes('/workers/scripts/'))).toBe(false);
  });
});
