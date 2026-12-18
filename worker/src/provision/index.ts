import { z } from 'zod';
import { logo, styles } from '../brand';
import { accountPattern, licenseKeyPattern, licenseProduct } from '../license-types';
import type { LicenseRPC } from '../license-types';
import { AppError, escapeHTML } from '../types';
import { widgetOrigin } from '../widget';
import { provision, update, workerOrigin } from './cloudflare';
import { grantForDeploy, grantForUpdate, readLicenseKey } from './license';
import { serveSetupMcp } from './mcp';
import { loadRelease, releaseKey } from './release';

const tokensPage = 'https://dash.cloudflare.com/profile/api-tokens';
const apiToken = /^[A-Za-z0-9_-]{32,128}$/;
const configSchema = z.object({
  KSEF_RELEASE_KEY: z.string().regex(releaseKey),
  KSEF_RELEASE_SHA256: z.string().regex(/^[a-f0-9]{64}$/),
  RELEASES: z.custom<KVNamespace>(value => typeof value === 'object' && value !== null && typeof (value as KVNamespace).get === 'function'),
  LICENSES: z.custom<LicenseRPC>(value => typeof value === 'object' && value !== null && 'check' in value).optional(),
  KSEF_LICENSE_EMAIL: z.preprocess(value => value === '' ? undefined : value, z.string().email().optional()),
});

type Config = z.infer<typeof configSchema>;

const tokenTemplate = tokensPage + '?' + new URLSearchParams({
  permissionGroupKeys: JSON.stringify([
    { key: 'workers_scripts', type: 'edit' },
    { key: 'd1', type: 'edit' },
    { key: 'workers_kv_storage', type: 'edit' },
    { key: 'account_settings', type: 'read' },
  ]),
  accountId: '*',
  zoneId: 'all',
  name: 'KSeF Connector deployment',
}).toString().replaceAll('+', '%20');

const links = { signupURL: 'https://dash.cloudflare.com/sign-up', tokenURL: tokenTemplate, tokensURL: tokensPage };

function page(title: string, body: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title} · KSeF Connector</title><style>${styles}</style>
    <main><header>${logo}KSeF Connector</header><h1>${title}</h1>${body}</main></html>`, { status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
  } });
}

const external = 'target="_blank" rel="noopener noreferrer"';

const start = () => page('Connect KSeF to your own Cloudflare', `<p>Setup puts the connector in your Cloudflare account, so your invoices go only between the chat, your account and KSeF. It takes about three minutes and is free.</p>
  <ol>
    <li><span>No Cloudflare account yet? <a href="${links.signupURL}" ${external}>Create a free one</a>.</span></li>
    <li><span><a href="${escapeHTML(tokenTemplate)}" ${external}>Create an access token</a>. The permissions are already filled in. Under Account Resources choose your account, select Create Token and copy it.</span></li>
    <li><span>Paste the token below and select Deploy. It is used once and not stored.</span></li>
  </ol>
  <form class="sheet" method="post" action="/deploy">
    <label for="token">Cloudflare access token</label>
    <input id="token" type="password" name="token" required autocomplete="off" spellcheck="false">
    <label for="license_key" style="margin-top:1.25rem">License key (optional)<span>Leave empty to start a free 30-day trial.</span></label>
    <input id="license_key" type="text" name="license_key" maxlength="64" autocomplete="off" spellcheck="false">
    <button type="submit">Deploy</button>
  </form>`);

function updatePage(worker: string, version: string) {
  return page('Update KSeF Connector', `<p>Worker <strong>${escapeHTML(new URL(worker).host)}</strong> will be updated to version ${escapeHTML(version)}. Your connector address, sign-in and KSeF credentials stay the same.</p>
  <ol>
    <li><span>Sign in to <a href="${tokensPage}" ${external}>Cloudflare</a> with the account that holds this Worker.</span></li>
    <li><span><a href="${escapeHTML(tokenTemplate)}" ${external}>Create an access token</a>. The permissions are already filled in. Under Account Resources choose your account, select Create Token and copy it. An existing token that is still valid and has these permissions also works.</span></li>
    <li><span>Paste the token below and select Update. It is used once and not stored.</span></li>
  </ol>
  <form class="sheet" method="post" action="/update">
    <input type="hidden" name="worker" value="${escapeHTML(worker)}">
    <label for="token">Cloudflare access token</label>
    <input id="token" type="password" name="token" required autocomplete="off" spellcheck="false">
    <label for="license_key" style="margin-top:1.25rem">License key (optional)<span>Needed only if this account has no active license.</span></label>
    <input id="license_key" type="text" name="license_key" maxlength="64" autocomplete="off" spellcheck="false">
    <button type="submit">Update</button>
  </form>`);
}

function readWorker(value: unknown) {
  const worker = typeof value === 'string' ? value : '';
  if (!workerOrigin.test(worker)) throw new AppError('worker_not_found', 'This is not a KSeF Worker address.', 400);
  return worker;
}

async function showUpdate(url: URL, config: Config) {
  const worker = readWorker(url.searchParams.get('worker'));
  const { version } = await loadPinned(config);
  return updatePage(worker, version);
}

async function runUpdate(request: Request, config: Config, fetcher: typeof fetch) {
  const form = await request.formData().catch(() => undefined);
  const token = readToken(form?.get('token'));
  const worker = readWorker(form?.get('worker'));
  const key = readLicenseKey(form?.get('license_key'));
  const licenses = config.LICENSES;
  const license = licenses && {
    resolve: (account: string) => grantForUpdate(licenses, account, key), contact: config.KSEF_LICENSE_EMAIL,
  };
  const result = await update(token, worker, await loadPinned(config), new URL(request.url).origin, fetcher, license);
  return page('KSeF Connector updated', `<p>Your Worker now runs version ${escapeHTML(result.version)}.</p>${licenseLine(result.license)}
    <ol>
      <li><span><a href="${tokensPage}" ${external}>Delete the access token</a> in Cloudflare. It is no longer needed.</span></li>
      <li><span>Return to the chat and reopen KSeF Connector settings. Your connector address, sign-in and KSeF credentials stay the same.</span></li>
    </ol>`);
}

function releaseInfo(config: Config) {
  const version = config.KSEF_RELEASE_KEY.match(/^worker-v(.+)\//)?.[1];
  return Response.json({ version }, { headers: { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=300' } });
}

function readToken(value: unknown) {
  const token = typeof value === 'string' ? value.trim() : '';
  if (!apiToken.test(token)) {
    throw new AppError('invalid_cloudflare_token', 'This is not a Cloudflare access token. Create one with the link in step 2 and paste it again.');
  }
  return token;
}

function licenseLine(license?: { kind: string; expiresAt: string }) {
  return license ? `<p>License: ${license.kind === 'paid' ? 'Paid' : 'Trial'} until ${escapeHTML(license.expiresAt.slice(0, 10))}.</p>` : '';
}

const loadPinned = (config: Config) => loadRelease(config.RELEASES, config.KSEF_RELEASE_KEY, config.KSEF_RELEASE_SHA256);

async function install(token: string, config: Config, wizardOrigin: string, fetcher: typeof fetch, key?: string) {
  const licenses = config.LICENSES;
  const license = licenses && {
    resolve: (account: string) => grantForDeploy(licenses, account, key), contact: config.KSEF_LICENSE_EMAIL,
  };
  const { endpoint, ownerKey, license: granted } = await provision(token, await loadPinned(config), wizardOrigin, fetcher, license);
  return { endpoint, ownerKey, license: granted };
}

function failure(reason: unknown) {
  return reason instanceof AppError ? reason :
    new AppError('deployment_unfinished', 'Deployment could not finish. Check your Cloudflare dashboard before retrying.', 502);
}

// The setup widget posts the token as a bearer header from the Claude or ChatGPT sandbox.
async function deployAPI(request: Request, config: Config, fetcher: typeof fetch) {
  const origin = request.headers.get('Origin');
  if (!origin || !widgetOrigin(request, origin)) {
    return Response.json({ error: 'setup_widget_required', message: 'Open the KSeF Connector setup widget.' }, { status: 403 });
  }
  const headers = new Headers({
    'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, X-License-Key', 'Cache-Control': 'no-store', Vary: 'Origin',
  });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    const token = readToken(request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]);
    const key = readLicenseKey(request.headers.get('X-License-Key'));
    return Response.json(await install(token, config, new URL(request.url).origin, fetcher, key), { headers });
  } catch (reason) {
    const error = failure(reason);
    return Response.json({ error: error.code, message: error.message }, { status: error.status, headers });
  }
}

async function deploy(request: Request, config: Config, fetcher: typeof fetch) {
  const form = await request.formData().catch(() => undefined);
  const token = readToken(form?.get('token'));
  const key = readLicenseKey(form?.get('license_key'));
  const result = await install(token, config, new URL(request.url).origin, fetcher, key);
  return page('KSeF Connector is ready', `<p>Save both values now. The owner code is shown only once and cannot be recovered.</p>
    <div class="sheet">
      <label for="address">Connector address<span>Add it to Claude or ChatGPT.</span></label>
      <textarea id="address" readonly rows="2">${escapeHTML(result.endpoint)}</textarea>
      <label for="owner" style="margin-top:1.25rem">Owner code<span>Use it to sign in to your connector.</span></label>
      <textarea id="owner" readonly rows="2" autocomplete="off">${escapeHTML(result.ownerKey)}</textarea>
    </div>
    <ol>
      <li><span><a href="${tokensPage}" ${external}>Delete the access token</a> in Cloudflare. It is no longer needed.</span></li>
      <li><span>In Claude or ChatGPT, add a custom connector with the connector address.</span></li>
      <li><span>Sign in on your connector’s page with the owner code.</span></li>
      <li><span>In the chat, open KSeF Connector settings and add your KSeF token or certificate.</span></li>
    </ol>${licenseLine(result.license)}`);
}

async function licenseAPI(request: Request, config: Config) {
  const headers = { 'Cache-Control': 'no-store' };
  const invalid = () => Response.json({ valid: false, reason: 'invalid_input' }, { status: 400, headers });
  const body = await request.text().catch(() => '');

  if (body.length > 1024) return invalid();

  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return invalid();
  }

  const { key, account } = typeof input === 'object' && input ? input as Record<string, unknown> : {};

  const keyed = typeof key === 'string' && licenseKeyPattern.test(key);

  if ((key !== undefined && !keyed) || typeof account !== 'string' || !accountPattern.test(account)) return invalid();

  const licenses = config.LICENSES;

  if (!licenses) return Response.json({ valid: false, reason: 'unavailable' }, { status: 503, headers });

  try {
    const result = keyed ? await licenses.check(licenseProduct, key, account) : await licenses.account(licenseProduct, account);

    return Response.json(result, { headers });
  } catch {
    console.error(JSON.stringify({ operation: 'license_check', code: 'unavailable' }));

    return Response.json({ valid: false, reason: 'unavailable' }, { status: 503, headers });
  }
}

export async function serveProvisioner(request: Request, env: unknown, fetcher: typeof fetch = fetch) {
  const config = configSchema.safeParse(env);
  if (!config.success) return page('Deployment unavailable', '<p>The KSeF Connector deployment wizard is not configured.</p>', 503);
  const url = new URL(request.url);
  try {
    if (url.pathname === '/' && request.method === 'GET') return start();
    if (url.pathname === '/api/release' && request.method === 'GET') return releaseInfo(config.data);
    if (url.pathname === '/update' && request.method === 'GET') return await showUpdate(url, config.data);
    if (url.pathname === '/update' && request.method === 'POST' && request.headers.get('Origin') === url.origin) {
      return await runUpdate(request, config.data, fetcher);
    }
    if (url.pathname === '/api/license' && request.method === 'POST') return await licenseAPI(request, config.data);
    if (url.pathname === '/mcp') return await serveSetupMcp(request, links);
    if (url.pathname === '/api/deploy' && ['POST', 'OPTIONS'].includes(request.method)) {
      return await deployAPI(request, config.data, fetcher);
    }
    if (url.pathname === '/deploy' && request.method === 'POST' && request.headers.get('Origin') === url.origin) {
      return await deploy(request, config.data, fetcher);
    }
    return page('Page not found', '<p><a href="/">Go to the setup page</a></p>', 404);
  } catch (reason) {
    const error = failure(reason);
    return page('Deployment stopped', `<div class="sheet alert"><p>${escapeHTML(error.message)}</p></div><p><a href="/">Back to setup</a></p>`, error.status);
  }
}

export default {
  fetch(request, env) { return serveProvisioner(request, env); },
} satisfies ExportedHandler<Config>;
