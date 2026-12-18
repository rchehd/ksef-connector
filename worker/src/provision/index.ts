import { z } from 'zod';
import { AppError, escapeHTML } from '../types';
import { provision } from './cloudflare';
import { loadRelease, releaseURL } from './release';

const tokensPage = 'https://dash.cloudflare.com/profile/api-tokens';
const apiToken = /^[A-Za-z0-9_-]{32,128}$/;
const configSchema = z.object({
  KSEF_RELEASE_URL: z.string().regex(releaseURL),
  KSEF_RELEASE_SHA256: z.string().regex(/^[a-f0-9]{64}$/),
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
  name: 'KSeF deployment',
}).toString();

function page(title: string, body: string, status = 200) {
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><style>
    body{font:1rem/1.5 system-ui,sans-serif;max-width:38rem;margin:10vh auto;padding:0 1rem;color:#172135}
    button,input{font:inherit}button{padding:.5rem 1rem}input{box-sizing:border-box;width:100%;padding:.4rem}
    h1{line-height:1.15}label{display:block;margin:1rem 0}main{overflow-wrap:anywhere}li{margin:.5rem 0}
    </style><main><h1>${title}</h1>${body}</main></html>`, { status, headers: {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'",
  } });
}

const start = () => page('Deploy KSeF to Cloudflare', `<p>Setup creates a Worker, a D1 database and a KV namespace in your Cloudflare account. It registers a workers.dev subdomain if needed.</p>
  <ol>
    <li><a href="${escapeHTML(tokenTemplate)}" target="_blank" rel="noopener noreferrer">Create a Cloudflare API token</a>. The permissions are filled in. Under Account Resources, include only the account for KSeF.</li>
    <li>Paste the token below. Setup uses it once and does not store it.</li>
    <li>Delete the token in Cloudflare after deployment.</li>
  </ol>
  <form method="post" action="/deploy"><label>Cloudflare API token <input type="password" name="token" required autocomplete="off" spellcheck="false"></label>
  <button type="submit">Deploy</button></form>`);

async function deploy(request: Request, config: Config, fetcher: typeof fetch) {
  const token = (await request.formData().catch(() => undefined))?.get('token');
  if (typeof token !== 'string' || !apiToken.test(token.trim())) {
    throw new AppError('token', 'Paste the Cloudflare API token you created for this deployment.');
  }
  const release = await loadRelease(config.KSEF_RELEASE_URL, config.KSEF_RELEASE_SHA256, fetcher);
  const result = await provision(token.trim(), release, fetcher);
  return page('KSeF Worker deployed', `<p>Save the owner code now. Then add the MCP address in Codex or Claude.</p>
    <label>MCP address <input readonly value="${escapeHTML(result.endpoint)}"></label>
    <label>Worker owner access code <input readonly value="${escapeHTML(result.ownerKey)}" autocomplete="off"></label>
    <p>Use the owner code on your Worker’s authorization page. Set up your KSeF token or certificate in the KSeF Connector settings widget.</p>
    <p>The deployment token is no longer needed. <a href="${tokensPage}" target="_blank" rel="noopener noreferrer">Delete it in Cloudflare</a>.</p>`);
}

export async function serveProvisioner(request: Request, env: unknown, fetcher: typeof fetch = fetch) {
  const config = configSchema.safeParse(env);
  if (!config.success) return page('Deployment unavailable', '<p>The Cloudflare deployment wizard is not configured.</p>', 503);
  const url = new URL(request.url);
  try {
    if (url.pathname === '/' && request.method === 'GET') return start();
    if (url.pathname === '/deploy' && request.method === 'POST' && request.headers.get('Origin') === url.origin) {
      return await deploy(request, config.data, fetcher);
    }
    return page('Page unavailable', '<p><a href="/">Start deployment</a></p>', 404);
  } catch (reason) {
    const error = reason instanceof AppError ? reason : new AppError('unexpected', 'Deployment could not finish. Check your Cloudflare dashboard before retrying.', 502);
    return page('Deployment incomplete', `<p>${escapeHTML(error.message)}</p><p><a href="/">Start again</a></p>`, error.status);
  }
}

export default {
  fetch(request, env) { return serveProvisioner(request, env); },
} satisfies ExportedHandler<Config>;
