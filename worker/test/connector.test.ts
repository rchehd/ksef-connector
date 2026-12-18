import { Buffer } from 'node:buffer';
import { constants, createHash, createPrivateKey, privateDecrypt, verify, X509Certificate } from 'node:crypto';
import { env } from 'cloudflare:workers';
import { applyD1Migrations, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import type { checkConnection, getHistory, pollIncoming, settings } from '../src/service';
import type { Env, InvoiceDetail } from '../src/types';

interface ToolList {
  tools: Array<{ name: string; _meta?: { ui?: { resourceUri: string } } }>;
}

interface WidgetResource {
  contents: Array<{ text: string; _meta: { ui: { csp: { connectDomains: string[] } } } }>;
}

interface ToolOutputs {
  ksef_open_setup: Awaited<ReturnType<typeof settings>>;
  ksef_check_connection: Awaited<ReturnType<typeof checkConnection>>;
  ksef_poll_incoming: Awaited<ReturnType<typeof pollIncoming>>;
  ksef_record_notification: { recorded: number };
  ksef_open_history: Awaited<ReturnType<typeof getHistory>>;
  ksef_get_invoice: InvoiceDetail;
}

const testEnv = env as unknown as Env & {
  KSEF_TEST_CERTIFICATE: string; KSEF_TEST_PRIVATE_KEY: string;
  TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1];
};
const workerOrigin = 'https://ksef-example.test';
const mockOrigin = 'http://127.0.0.1:41230';
const fixtureToken = 'ksef-synthetic-invoice-read-token';
const fixtureNip = '1234567890';
const certificatePassword = 'synthetic-password';
const reference = '12345678-1234-1234-1234-123456789012';
const authToken = { token: 'mock-authentication', validUntil: '2099-12-31T23:59:59Z' };
const accessToken = { token: 'mock-access', validUntil: '2099-12-31T23:59:59Z' };
const ksefNumber = '1234567890-20261217-ABCDEF789013-92';
const xml = '<Faktura><Podmiot1><DaneIdentyfikacyjne><Nazwa>Mock Office</Nazwa></DaneIdentyfikacyjne></Podmiot1>' +
  '<Fa><P_1>2026-12-17</P_1><P_2>WORKER-MOCK/001</P_2><KodWaluty>PLN</KodWaluty><P_15>247.80</P_15>' +
  '<FaWiersz><P_7>Mock Printer Toner</P_7><P_8B>2</P_8B><P_12>23</P_12></FaWiersz></Fa></Faktura>';
let receivedAt: string | undefined;
let seenXml = 0;
let syncCalls = 0;
let certCalls = 0;
let mock: Pick<Fetcher, 'fetch'>;

function installMock() {
  const certificate = new X509Certificate(testEnv.KSEF_TEST_CERTIFICATE);
  const privateKey = createPrivateKey({ key: testEnv.KSEF_TEST_PRIVATE_KEY, passphrase: certificatePassword });
  vi.stubGlobal('fetch', () => { throw new Error('Tests prohibit outbound network requests'); });
  mock = { fetch: vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    expect(url.origin).toBe(mockOrigin);
    const auth = request.headers.get('authorization');
    switch (`${request.method} ${url.pathname}`) {
      case 'POST /v2/auth/challenge':
        return Response.json({ challenge: 'mock-challenge', timestampMs: 1797500000000 });
      case 'GET /v2/security/public-key-certificates':
        return Response.json([{
          certificate: certificate.raw.toString('base64'), publicKeyId: 'mock-key',
          usage: ['KsefTokenEncryption'], validFrom: '2025-01-01T00:00:00Z', validTo: '2099-01-01T00:00:00Z',
        }]);
      case 'POST /v2/auth/ksef-token': {
        const body = await request.json() as { encryptedToken: string; contextIdentifier: { value: string } };
        expect(body.contextIdentifier.value).toBe(fixtureNip);
        const clear = privateDecrypt({ key: privateKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
          Buffer.from(body.encryptedToken, 'base64')).toString();
        if (clear !== `${fixtureToken}|1797500000000`) return new Response(null, { status: 403 });
        return Response.json({ referenceNumber: reference, authenticationToken: authToken });
      }
      case 'POST /v2/auth/xades-signature': {
        const signed = await request.text();
        const signedInfo = signed.match(/<ds:SignedInfo[\s\S]*?<\/ds:SignedInfo>/)?.[0];
        const signature = signed.match(/<ds:SignatureValue>([^<]+)<\/ds:SignatureValue>/)?.[1];
        const unsigned = signed.replace(/<ds:Signature [\s\S]*?<\/ds:Signature>/, '');
        const properties = signed.match(/<xades:SignedProperties[\s\S]*?<\/xades:SignedProperties>/)?.[0];
        expect(signed).toContain(`<Nip>${fixtureNip}</Nip>`);
        expect(signed).toContain('mock-challenge');
        expect(verify('sha256', Buffer.from(signedInfo!), certificate.publicKey, Buffer.from(signature!, 'base64'))).toBe(true);
        for (const element of [unsigned, properties!]) {
          expect(signedInfo).toContain(createHash('sha256').update(element).digest('base64'));
        }
        certCalls++;
        return Response.json({ referenceNumber: reference, authenticationToken: authToken });
      }
      case `GET /v2/auth/rev2/${reference}`:
        expect(auth).toBe('Bearer ' + authToken.token);
        return Response.json({ status: { code: 200 } });
      case 'POST /v2/auth/token/redeem':
        expect(auth).toBe('Bearer ' + authToken.token);
        return Response.json({ accessToken });
      case 'POST /v2/invoices/query/metadata': {
        expect(auth).toBe('Bearer ' + accessToken.token);
        const { dateRange } = await request.json() as { dateRange: { dateType: string; from: string; to: string } };
        if (dateRange.dateType === 'PermanentStorage') syncCalls++;
        const inRange = receivedAt && Date.parse(dateRange.from) <= Date.parse(receivedAt) &&
          Date.parse(receivedAt) <= Date.parse(dateRange.to);
        return Response.json({
          invoices: inRange ? [{ ksefNumber, invoiceNumber: 'WORKER-MOCK/001', issueDate: '2026-12-17',
            grossAmount: 247.8, currency: 'PLN', seller: { name: 'Mock Office' }, permanentStorageDate: receivedAt }] : [],
          hasMore: false, isTruncated: false, permanentStorageHwmDate: new Date().toISOString(),
        });
      }
      case `GET /v2/invoices/ksef/${ksefNumber}`:
        expect(auth).toBe('Bearer ' + accessToken.token);
        seenXml++;
        return new Response(xml, { headers: { 'Content-Type': 'application/xml' } });
      default:
        throw new Error(`Unexpected synthetic route ${request.method} ${url.pathname}`);
    }
  }) as Fetcher['fetch'] };
}

async function request(path: string, init?: RequestInit) {
  const ctx = createExecutionContext();
  const response = await worker.fetch(new Request(workerOrigin + path, init), { ...testEnv, KSEF_MOCK: mock }, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

async function rpc<T>(method: string, params: unknown = {}, secret = testEnv.MCP_API_KEY) {
  const response = await request('/mcp', {
    method: 'POST', headers: {
      Authorization: 'Bearer ' + secret, Accept: 'application/json, text/event-stream', 'Content-Type': 'application/json',
      'MCP-Protocol-Version': '2025-11-25',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  expect(response.status).toBe(200);
  const result = await response.json() as { result: T; error?: unknown };
  expect(result.error).toBeUndefined();
  return result.result;
}

async function mcp<T extends keyof ToolOutputs>(name: T, args: object = {}, metadata?: Record<string, string | undefined>) {
  const response = await rpc<{ isError?: boolean; content?: unknown; structuredContent: ToolOutputs[T] }>(
    'tools/call', { name, arguments: args, _meta: metadata },
  );
  expect(response.isError, JSON.stringify(response.content)).not.toBe(true);
  return response.structuredContent;
}

function setup(method: 'token' | 'certificate', password = certificatePassword, token = fixtureToken) {
  const body = new FormData();
  body.set('environment', 'demo');
  body.set('nip', fixtureNip);
  body.set('method', method);
  if (method === 'token') body.set('token', token);
  else {
    body.set('certificate', new Blob([testEnv.KSEF_TEST_CERTIFICATE]), 'synthetic.crt');
    body.set('key', new Blob([testEnv.KSEF_TEST_PRIVATE_KEY]), 'synthetic.key');
    body.set('password', password);
  }
  return request('/api/settings', { method: 'POST', headers: { Authorization: 'Bearer ' + testEnv.OWNER_KEY, Origin: 'null' }, body });
}

beforeEach(async () => {
  await applyD1Migrations(testEnv.DB, testEnv.TEST_MIGRATIONS);
  await testEnv.DB.batch([
    testEnv.DB.prepare('DELETE FROM deliveries'),
    testEnv.DB.prepare('DELETE FROM notification_contexts'),
    testEnv.DB.prepare('DELETE FROM connection'),
    testEnv.DB.prepare('DELETE FROM preferences'),
  ]);
  seenXml = 0;
  syncCalls = 0;
  certCalls = 0;
  receivedAt = undefined;
  installMock();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('isolated Worker on the synthetic KSeF API', () => {
  it('connects a local OAuth client with owner consent and scopes the token to MCP access', async () => {
    const redirect = 'http://127.0.0.1:41231/callback';
    const registered = await request('/oauth/register', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_name: 'Synthetic MCP client', redirect_uris: [redirect], token_endpoint_auth_method: 'none' }),
    });
    expect(registered.status, await registered.clone().text()).toBe(201);
    const { client_id: clientId } = await registered.json() as { client_id: string };
    const verifier = 'synthetic-code-verifier-for-the-isolated-test-only';
    const query = new URLSearchParams({
      response_type: 'code', client_id: clientId, redirect_uri: redirect,
      code_challenge_method: 'S256', code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      resource: workerOrigin + '/mcp', scope: 'ksef:read offline_access', state: 'synthetic-state',
    });
    const consent = await request('/authorize?' + query);
    expect(consent.status, await consent.clone().text()).toBe(200);
    const handle = (await consent.text()).match(/name="handle" value="([^"]+)"/)?.[1];
    expect(handle).toBeTruthy();
    const cookies = consent.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
    const authorized = await request('/authorize', {
      method: 'POST', headers: { Origin: workerOrigin, Cookie: cookies },
      body: new URLSearchParams({ handle: handle!, owner_key: testEnv.OWNER_KEY!, action: 'allow' }),
    });
    expect(authorized.status, await authorized.clone().text()).toBe(303);
    const destination = new URL(authorized.headers.get('Location')!);
    expect(destination.origin + destination.pathname).toBe(redirect);
    expect(destination.searchParams.get('state')).toBe('synthetic-state');
    const token = await request('/oauth/token', {
      method: 'POST', body: new URLSearchParams({
        grant_type: 'authorization_code', client_id: clientId, code: destination.searchParams.get('code')!,
        redirect_uri: redirect, code_verifier: verifier, resource: workerOrigin + '/mcp',
      }),
    });
    expect(token.status, await token.clone().text()).toBe(200);
    const credentials = await token.json() as { access_token: string; refresh_token: string };
    expect(credentials.refresh_token).toBeTruthy();
    expect((await rpc<ToolList>('tools/list', {}, credentials.access_token)).tools).toHaveLength(7);
    expect((await request('/api/settings', { headers: { Authorization: 'Bearer ' + credentials.access_token } })).status).toBe(401);
    const refreshed = await request('/oauth/token', {
      method: 'POST', body: new URLSearchParams({
        grant_type: 'refresh_token', client_id: clientId, refresh_token: credentials.refresh_token,
        resource: workerOrigin + '/mcp',
      }),
    });
    expect(refreshed.status, await refreshed.clone().text()).toBe(200);
    const next = await refreshed.json() as { access_token: string };
    expect((await rpc<ToolList>('tools/list', {}, next.access_token)).tools).toHaveLength(7);
  });

  it('exposes widgets over authenticated MCP without returning credentials', async () => {
    const anonymous = await request('/mcp', { method: 'POST' });
    expect(anonymous.status).toBe(401);
    expect((await request('/api/settings', { headers: { Authorization: 'Bearer ' + testEnv.MCP_API_KEY } })).status).toBe(401);
    expect(await mcp('ksef_open_setup')).toMatchObject({ connected: false });
    const listed = await rpc<ToolList>('tools/list');
    expect(listed.tools.find(tool => tool.name === 'ksef_open_setup')?._meta?.ui?.resourceUri).toBe('ui://ksef/settings.html');
    const widget = await rpc<WidgetResource>('resources/read', { uri: 'ui://ksef/settings.html' });
    expect(widget.contents[0]._meta.ui.csp.connectDomains).toEqual([workerOrigin]);
    expect(widget.contents[0].text).toContain('Worker owner access code');
    expect(widget.contents[0].text).not.toContain(testEnv.OWNER_KEY);
  });

  it('validates, encrypts and rotates both KSeF credentials without replacing a working credential on error', async () => {
    const initial = await setup('token');
    expect(initial.status, await initial.clone().text()).toBe(200);
    expect((await setup('token', '', 'rejected-synthetic-token')).status).toBe(502);
    expect(await mcp('ksef_check_connection')).toEqual({ connected: true, environment: 'demo' });
    expect(await mcp('ksef_open_setup')).not.toHaveProperty('nip');
    expect((await setup('certificate', 'wrong-password')).status).toBe(400);
    expect((await mcp('ksef_open_setup')).method).toBe('token');
    const replacement = await setup('certificate');
    expect(replacement.status, await replacement.clone().text()).toBe(200);
    expect(await replacement.json()).toMatchObject({ method: 'certificate', connected: true });
    expect(certCalls).toBe(1);
    const saved = await testEnv.DB.prepare('SELECT * FROM connection').first();
    expect(saved).toMatchObject({ method: 'certificate', nip: fixtureNip });
    expect(JSON.stringify(saved)).not.toMatch(/BEGIN|synthetic-password|ksef-synthetic-invoice-read-token/);
  });

  it.each([
    { saved: 'en', client: 'pl-PL', meta: { 'openai/locale': 'ru-RU' }, title: 'New incoming invoice', link: 'Open invoice' },
    { saved: 'auto', client: 'pl-PL', meta: undefined, title: 'Nowa faktura przychodząca', link: 'Otwórz fakturę' },
    { saved: 'auto', client: 'pl-PL', meta: { 'webplus/i18n': 'ru-RU' }, title: 'Новая входящая фактура', link: 'Открыть фактуру' },
    { saved: 'auto', client: 'en-US', meta: { 'openai/locale': 'uk-UA' }, title: 'Нова вхідна фактура', link: 'Відкрити фактуру' },
  ])('renders mock alerts as $title and preserves invoice data', async ({ saved, client, meta, title, link }) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    expect((await setup('token')).status).toBe(200);
    const body = JSON.stringify({ language: saved });
    const headers = { Authorization: 'Bearer ' + testEnv.OWNER_KEY, 'Content-Type': 'application/json', 'Accept-Language': client };
    expect((await request('/api/language', { method: 'POST', headers: { ...headers, Authorization: 'Bearer ' + testEnv.MCP_API_KEY }, body })).status).toBe(401);
    const preference = await request('/api/language', { method: 'POST', headers, body });
    expect(preference.status).toBe(200);
    expect(await mcp('ksef_open_setup')).toMatchObject({ language: saved, clientLanguage: client.slice(0, 2) });
    expect((await request('/api/language', { method: 'POST', headers, body: JSON.stringify({ language: 'invalid' }) })).status).toBe(400);
    expect((await request('/api/notifications', { method: 'POST', headers, body: JSON.stringify({ enabled: true }) })).status).toBe(200);
    vi.setSystemTime(new Date(Date.now() + 1000));
    receivedAt = new Date().toISOString();
    vi.setSystemTime(new Date(Date.now() + 61_000));
    const batch = await mcp('ksef_poll_incoming', {}, meta);
    expect(batch.summaryMarkdown).toContain(`**${title} · WORKER-MOCK/001**`);
    expect(batch.summaryMarkdown).toContain('Mock Office');
    expect(batch.summaryMarkdown).toContain(`[${link}](${workerOrigin}/invoice/${ksefNumber})`);
    expect(await mcp('ksef_poll_incoming', {}, meta)).toEqual({ invoices: [] });
  });

  it('returns one new invoice, records once, renders the details and suppresses a duplicate after a fresh poll', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const initial = await setup('token');
    expect(initial.status, await initial.clone().text()).toBe(200);
    expect((await request('/api/notifications', {
      method: 'POST', headers: { Authorization: 'Bearer ' + testEnv.OWNER_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: true }),
    })).status).toBe(200);
    vi.setSystemTime(new Date(Date.now() + 1));
    expect(await mcp('ksef_poll_incoming')).toEqual({ invoices: [] });
    vi.setSystemTime(new Date(Date.now() + 1000));
    receivedAt = new Date().toISOString();
    vi.setSystemTime(new Date(Date.now() + 61_000));
    const batch = await mcp('ksef_poll_incoming');
    expect(batch.invoices).toHaveLength(1);
    expect(batch.summaryMarkdown).toContain('WORKER-MOCK/001');
    expect(batch.summaryMarkdown).toContain(workerOrigin + '/invoice/' + ksefNumber);
    expect(seenXml).toBe(0);
    expect(await mcp('ksef_poll_incoming')).toEqual({ invoices: [] });
    expect(await mcp('ksef_record_notification', { delivery_id: batch.deliveryId })).toEqual({ recorded: 1 });
    expect(await mcp('ksef_record_notification', { delivery_id: batch.deliveryId })).toEqual({ recorded: 1 });
    expect((await mcp('ksef_open_history')).notifications).toHaveLength(1);
    expect(seenXml).toBe(0);
    expect((await mcp('ksef_get_invoice', { ksef_number: ksefNumber })).lines?.[0]?.description).toBe('Mock Printer Toner');
    vi.setSystemTime(new Date(Date.now() + 61_000));
    expect(await mcp('ksef_poll_incoming')).toEqual({ invoices: [] });
    expect(syncCalls).toBe(3);
    expect((await mcp('ksef_open_history')).notifications).toHaveLength(1);
    expect((await request('/invoice/' + ksefNumber)).status).toBe(401);
    const signIn = await request('/invoice-sign-in', { method: 'POST', headers: { Origin: workerOrigin },
      body: new URLSearchParams({ number: ksefNumber, owner_key: testEnv.OWNER_KEY!, format: 'xml' }) });
    expect(signIn.status).toBe(303);
    const cookie = signIn.headers.get('Set-Cookie')!.split(';')[0];
    const download = await request(signIn.headers.get('Location')!, { headers: { Cookie: cookie } });
    expect(download.headers.get('Content-Disposition')).toContain('.xml');
    expect(await download.text()).toBe(xml);
  });
});
