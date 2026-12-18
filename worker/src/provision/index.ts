import { z } from 'zod';
import { AppError, escapeHTML } from '../types';
import { widgetOrigin } from '../widget';
import { provision } from './cloudflare';
import { serveSetupMcp } from './mcp';
import { logo } from './logo';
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
  name: 'KSeF Connector deployment',
}).toString().replaceAll('+', '%20');

const links = { signupURL: 'https://dash.cloudflare.com/sign-up', tokenURL: tokenTemplate, tokensURL: tokensPage };

const styles = `
  :root{--paper:#f4f7f8;--sheet:#fff;--ink:#1f5673;--ink-2:#48697b;--rule:#d3e0e6;--seal:#d99a43;--alert:#9c3b2b;color-scheme:light dark}
  @media (prefers-color-scheme:dark){:root{--paper:#0e1a21;--sheet:#13232c;--ink:#9ccbdd;--ink-2:#8fa9b6;--rule:#24404d;--alert:#e08a74}}
  *{box-sizing:border-box}
  body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
  main{max-width:36rem;margin:0 auto;padding:clamp(1.5rem,6vh,4rem) 1.25rem 3rem}
  header{display:flex;align-items:center;gap:.75rem;margin-bottom:2rem;font:600 1.15rem/1 Charter,"Bitstream Charter","Iowan Old Style",Georgia,serif}
  header svg{flex:none}
  h1{margin:0 0 .75rem;font:600 clamp(1.7rem,5vw,2.2rem)/1.15 Charter,"Bitstream Charter","Iowan Old Style",Georgia,serif;letter-spacing:-.01em}
  p{margin:0 0 1rem;color:var(--ink-2);max-width:34em}
  a{color:var(--ink);text-decoration-color:var(--seal);text-decoration-thickness:2px;text-underline-offset:3px}
  a:hover{text-decoration-thickness:3px}
  ol{list-style:none;counter-reset:step;margin:1.75rem 0;padding:0;border-top:1px solid var(--rule)}
  ol li{counter-increment:step;display:grid;grid-template-columns:2.25rem 1fr;padding:.85rem 0;border-bottom:1px solid var(--rule)}
  ol li::before{content:counter(step);color:var(--seal);font:600 1.35rem/1.2 Charter,"Iowan Old Style",Georgia,serif}
  .sheet{background:var(--sheet);border-top:3px solid var(--ink);padding:1.25rem 1.25rem 1.5rem;margin:1.5rem 0}
  label{display:block;font-weight:600;margin-bottom:1rem}
  label span{display:block;font-weight:400;font-size:.9rem;color:var(--ink-2)}
  input,textarea{display:block;width:100%;margin-top:.4rem;padding:.65rem .75rem;font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--rule);border-bottom:2px solid var(--ink);border-radius:2px}
  textarea{resize:none;font-family:ui-monospace,"SF Mono",Menlo,Consolas,monospace;font-size:.9rem;word-break:break-all}
  button{font:600 1rem/1 system-ui,sans-serif;color:var(--sheet);background:var(--ink);border:0;border-radius:2px;padding:.85rem 1.6rem;cursor:pointer}
  button:hover{filter:brightness(1.1)}
  .sheet button{margin-top:1.25rem}
  :focus-visible{outline:3px solid var(--seal);outline-offset:2px}
  .alert{border-top-color:var(--alert)}
  .alert p{color:var(--ink)}
  .sheet p:last-child{margin-bottom:0}
`;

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
    <button type="submit">Deploy</button>
  </form>`);

function readToken(value: unknown) {
  const token = typeof value === 'string' ? value.trim() : '';
  if (!apiToken.test(token)) {
    throw new AppError('invalid_cloudflare_token', 'This is not a Cloudflare access token. Create one with the link in step 2 and paste it again.');
  }
  return token;
}

async function install(token: string, config: Config, fetcher: typeof fetch) {
  const release = await loadRelease(config.KSEF_RELEASE_URL, config.KSEF_RELEASE_SHA256, fetcher);
  const { endpoint, ownerKey } = await provision(token, release, fetcher);
  return { endpoint, ownerKey };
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
    'Access-Control-Allow-Headers': 'Authorization', 'Cache-Control': 'no-store', Vary: 'Origin',
  });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  try {
    const token = readToken(request.headers.get('Authorization')?.match(/^Bearer (.+)$/)?.[1]);
    return Response.json(await install(token, config, fetcher), { headers });
  } catch (reason) {
    const error = failure(reason);
    return Response.json({ error: error.code, message: error.message }, { status: error.status, headers });
  }
}

async function deploy(request: Request, config: Config, fetcher: typeof fetch) {
  const token = readToken((await request.formData().catch(() => undefined))?.get('token'));
  const result = await install(token, config, fetcher);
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
    </ol>`);
}

export async function serveProvisioner(request: Request, env: unknown, fetcher: typeof fetch = fetch) {
  const config = configSchema.safeParse(env);
  if (!config.success) return page('Deployment unavailable', '<p>The KSeF Connector deployment wizard is not configured.</p>', 503);
  const url = new URL(request.url);
  try {
    if (url.pathname === '/' && request.method === 'GET') return start();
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
