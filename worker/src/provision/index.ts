import { z } from 'zod';
import { AppError, escapeHTML } from '../types';
import { isSecret, newSecret, provision } from './cloudflare';
import { loadRelease, releaseURL } from './release';

const cloudflare = 'https://dash.cloudflare.com/oauth2';
const cookie = '__Host-ksef-deploy';
const configSchema = z.object({
  PROVISIONER_ORIGIN: z.string().regex(/^https:\/\/[a-z0-9.-]+$/),
  CF_OAUTH_CLIENT_ID: z.string().regex(/^[A-Za-z0-9_-]+$/),
  CF_OAUTH_SCOPES: z.string().regex(/^[A-Za-z0-9:_-]+(?: [A-Za-z0-9:_-]+)*$/),
  KSEF_RELEASE_URL: z.string().regex(releaseURL),
  KSEF_RELEASE_SHA256: z.string().regex(/^[a-f0-9]{64}$/),
});

type Config = z.infer<typeof configSchema>;

function page(title: string, body: string, status = 200, cookieValue?: string) {
  const headers = new Headers({
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': cookieValue ? 'no-referrer' : 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; form-action 'self' https://dash.cloudflare.com; base-uri 'none'",
  });
  if (cookieValue) headers.set('Set-Cookie', cookieValue);
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${title}</title><style>
    body{font:1rem/1.5 system-ui,sans-serif;max-width:38rem;margin:10vh auto;padding:0 1rem;color:#172135}
    button,input{font:inherit}button{padding:.5rem 1rem}input{box-sizing:border-box;width:100%;padding:.4rem}
    h1{line-height:1.15}label{display:block;margin:1rem 0}main{overflow-wrap:anywhere}
    </style><main><h1>${title}</h1>${body}</main></html>`, { status, headers });
}

function cookieHeader(value: string, ttl: number) {
  return `${cookie}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ttl}`;
}

async function begin(config: Config) {
  const state = newSecret();
  const verifier = newSecret();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...digest)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  const target = new URL(cloudflare + '/auth');
  target.search = new URLSearchParams({
    response_type: 'code', client_id: config.CF_OAUTH_CLIENT_ID, scope: config.CF_OAUTH_SCOPES,
    state, redirect_uri: config.PROVISIONER_ORIGIN + '/callback', code_challenge_method: 'S256', code_challenge: challenge,
  }).toString();
  return new Response(null, { status: 303, headers: {
    Location: target.href, 'Set-Cookie': cookieHeader(`${state}.${verifier}`, 600),
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
  } });
}

async function complete(request: Request, config: Config, fetcher: typeof fetch) {
  const url = new URL(request.url);
  const saved = (request.headers.get('Cookie') ?? '').split(';').map(part => part.trim())
    .find(part => part.startsWith(cookie + '='))?.slice(cookie.length + 1);
  const [state, verifier] = saved?.split('.') ?? [];
  if (!state || !verifier || !isSecret(state) || !isSecret(verifier) || state !== url.searchParams.get('state')) {
    throw new AppError('oauth_state', 'This deployment session expired or did not match. Start again.');
  }
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.has('error')) throw new AppError('oauth_cancelled', 'Cloudflare authorization was cancelled. No deployment was started.');
  const tokenReply = await fetcher(cloudflare + '/token', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(20_000),
    body: new URLSearchParams({
      grant_type: 'authorization_code', client_id: config.CF_OAUTH_CLIENT_ID, code,
      redirect_uri: config.PROVISIONER_ORIGIN + '/callback', code_verifier: verifier,
    }),
  });
  const token = z.object({ access_token: z.string().min(1) }).safeParse(await tokenReply.json().catch(() => undefined));
  if (!tokenReply.ok || !token.success) throw new AppError('oauth_token', 'Cloudflare did not authorize this deployment. Start again.', 502);
  const release = await loadRelease(config.KSEF_RELEASE_URL, config.KSEF_RELEASE_SHA256, fetcher);
  const result = await provision(token.data.access_token, release, fetcher);
  return page('KSeF Worker deployed', `<p>Save the owner code now. Then add the MCP address in Codex or Claude.</p>
    <label>MCP address <input readonly value="${escapeHTML(result.endpoint)}"></label>
    <label>Worker owner access code <input readonly value="${escapeHTML(result.ownerKey)}" autocomplete="off"></label>
    <p>Use the owner code on your Worker’s authorization page. Set up your token or certificate in the KSeF settings widget.</p>`,
  200, cookieHeader('', 0));
}

export async function serveProvisioner(request: Request, env: unknown, fetcher: typeof fetch = fetch) {
  const config = configSchema.safeParse(env);
  if (!config.success) return page('Deployment unavailable', '<p>The Cloudflare deployment wizard is not configured.</p>', 503);
  const url = new URL(request.url);
  if (url.origin !== config.data.PROVISIONER_ORIGIN) return page('Wrong address', '', 400);
  try {
    if (url.pathname === '/' && request.method === 'GET') return page('Deploy KSeF to Cloudflare',
      '<p>Choose one Cloudflare account on the consent screen. Setup creates a Worker, a D1 database and a KV namespace in that account. It registers a workers.dev subdomain if needed.</p>' +
      '<form method="post" action="/authorize"><button type="submit">Continue to Cloudflare</button></form>');
    if (url.pathname === '/authorize' && request.method === 'POST' && request.headers.get('Origin') === url.origin) {
      return await begin(config.data);
    }
    if (url.pathname === '/callback' && request.method === 'GET') return await complete(request, config.data, fetcher);
    return page('Page unavailable', '<p><a href="/">Start deployment</a></p>', 404);
  } catch (reason) {
    const error = reason instanceof AppError ? reason : new AppError('unexpected', 'Deployment could not finish. Check your Cloudflare dashboard before retrying.', 502);
    return page('Deployment incomplete', `<p>${escapeHTML(error.message)}</p><p><a href="/">Start again</a></p>`, error.status, cookieHeader('', 0));
  }
}

export default {
  fetch(request, env) { return serveProvisioner(request, env); },
} satisfies ExportedHandler<Config>;
