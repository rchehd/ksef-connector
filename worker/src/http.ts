import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { translatedError } from '../../shared/errors';
import { acceptedLanguage, isLanguage, resolveLanguage } from '../../shared/language';
import { logo, styles } from './brand';
import { boundedText, readInvoice } from './ksef';
import { saveLicenseKey } from './license';
import {
  activeConnection, checkConnection, disconnectSettings, invoiceXml, previewNotifications, saveSettings, settings, smallJSON, updateNotifications,
} from './service';
import { pagesCopy } from './pages-copy';
import { readLanguage, setLanguage } from './store';
import { AppError, escapeHTML, ksefReference, publicError } from './types';
import type { Env } from './types';
import { widgetOrigin } from './widget';

const sessionLifetime = 30 * 60;
const widgetLifetime = 15 * 60;
const ownerLabel = 'ksef-owner/v1';
const widgetLabel = 'ksef-widget/v1';
const invoicePath = /^\/invoice\/([1-9]\d{9}-\d{8}-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2})(\/xml)?$/;
const format = 'application/x-www-form-urlencoded';

export function matchesKey(known: string | undefined, provided: unknown) {
  if (!known || known.length < 32 || typeof provided !== 'string' || provided.length > 256) return false;
  return timingSafeEqual(createHash('sha256').update(known).digest(), createHash('sha256').update(provided).digest());
}

export function bearer(request: Request) {
  return request.headers.get('Authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1];
}

function headersFor(contentType?: string) {
  const headers = new Headers({
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  });
  if (contentType) headers.set('Content-Type', contentType);
  return headers;
}

function json(value: unknown, status = 200) {
  return Response.json(value, { status, headers: headersFor() });
}

function viewFor(request: Request) {
  const language = acceptedLanguage(request.headers.get('Accept-Language')) ?? 'en';
  return { language, t: pagesCopy[language] };
}

type View = ReturnType<typeof viewFor>;

function page(view: View, title: string, content: string, status = 200, input?: Headers) {
  const headers = headersFor('text/html; charset=utf-8');
  headers.set('Referrer-Policy', 'same-origin');
  headers.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  if (input) {
    for (const [name, value] of input) if (name !== 'set-cookie') headers.set(name, value);
    for (const cookie of input.getSetCookie()) headers.append('Set-Cookie', cookie);
  }
  const heading = escapeHTML(title);
  return new Response(`<!doctype html><html lang="${view.language}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${heading} · KSeF Connector</title><style>${styles}</style><main><header>${logo}KSeF Connector</header><h1>${heading}</h1>${content}</main></html>`, { status, headers });
}

function keyField(view: View) {
  return `<label>${view.t.ownerCode} <input name="owner_key" type="password" maxlength="256" autocomplete="current-password" required></label>`;
}

async function postForm(request: Request) {
  const url = new URL(request.url);
  if (request.headers.get('Origin') !== url.origin || !request.headers.get('Content-Type')?.startsWith(format)) {
    throw new AppError('invalid_form_origin', 'Open the form directly on your KSeF Worker.', 403);
  }
  return new URLSearchParams(await boundedText(new Response(request.body), 4096));
}

function cookieName(url: URL) { return url.protocol === 'https:' ? '__Host-ksef-owner' : 'ksef-owner-local'; }

function signSession(label: string, secret: string, origin: string, payload: string) {
  return createHmac('sha256', secret).update(`${label}\n${origin}\n${payload}`).digest('base64url');
}

function validSession(label: string, env: Env, origin: string, value: string | undefined) {
  if (!env.OWNER_KEY || env.OWNER_KEY.length < 32) return false;
  const parsed = value?.match(/^(\d{10})\.([0-9a-f-]{36})\.([a-zA-Z0-9_-]{43})$/);
  if (!parsed || Number(parsed[1]) <= Math.floor(Date.now() / 1000)) return false;
  return matchesKey(signSession(label, env.OWNER_KEY, origin, `${parsed[1]}.${parsed[2]}`), parsed[3]);
}

function issueSession(label: string, secret: string, origin: string, lifetime: number) {
  const payload = `${Math.floor(Date.now() / 1000) + lifetime}.${crypto.randomUUID()}`;
  return payload + '.' + signSession(label, secret, origin, payload);
}

function ownerSession(env: Env, request: Request) {
  const url = new URL(request.url);
  const cookie = (request.headers.get('Cookie') ?? '').split('; ').find(item => item.startsWith(cookieName(url) + '='))?.split('=')[1];
  return validSession(ownerLabel, env, url.origin, cookie);
}

export function widgetSession(env: Env, origin: string) {
  if (!env.OWNER_KEY || env.OWNER_KEY.length < 32) return undefined;
  return issueSession(widgetLabel, env.OWNER_KEY, origin, widgetLifetime);
}

function validWidgetSession(env: Env, origin: string, value: string | undefined) {
  return validSession(widgetLabel, env, origin, value);
}

function setOwnerCookie(headers: Headers, env: Env, url: URL) {
  if (!env.OWNER_KEY) return;
  const value = issueSession(ownerLabel, env.OWNER_KEY, url.origin, sessionLifetime);
  headers.append('Set-Cookie', `${cookieName(url)}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionLifetime}${url.protocol === 'https:' ? '; Secure' : ''}`);
}

export async function oauthAuthorize(request: Request, env: Env, helpers: OAuthHelpers) {
  const url = new URL(request.url);
  const view = viewFor(request);
  if (request.method === 'GET') {
    const pending = await helpers.parseAuthRequest(request);
    const consent = await helpers.describeConsent(pending);
    const { handle, headers } = await helpers.beginConsent(pending);
    const domain = consent.clientDomain ? ` (${escapeHTML(consent.clientDomain)})` : '';
    return page(view, view.t.authorize,
      `<p>${escapeHTML(consent.clientName)}${domain} ${view.t.requests} ${escapeHTML(consent.redirectHost)}.</p>` +
      `<form class="sheet" action="/authorize" method="post"><input type="hidden" name="handle" value="${escapeHTML(handle)}">${keyField(view)}` +
      `<button name="action" value="allow">${view.t.allow}</button><button class="secondary" name="action" value="deny" formnovalidate>${view.t.deny}</button></form>`,
      200, headers);
  }
  if (request.method !== 'POST') return page(view, view.t.methodUnavailable, '', 405);
  const form = await postForm(request);
  const handle = form.get('handle') ?? '';
  if (form.get('action') === 'deny') {
    const denied = await helpers.denyConsent(request, handle);
    return new Response(null, { status: 303, headers: denied.headers });
  }
  if (!matchesKey(env.OWNER_KEY, form.get('owner_key'))) {
    return page(view, view.t.signInFailed, `<p>${view.t.signInFailedOAuth}</p>`, 403);
  }
  const approval = await helpers.approveConsent(request, handle);
  const scope = ['ksef:read', ...approval.request.scope.filter(value => value === 'offline_access')];
  const { redirectTo } = await helpers.completeAuthorization({
    request: approval.request, userId: 'owner', scope, metadata: { access: 'read' }, props: { access: 'read' },
  });
  const headers = new Headers(approval.headers);
  headers.set('Location', redirectTo);
  headers.set('Cache-Control', 'no-store');
  setOwnerCookie(headers, env, url);
  return new Response(null, { status: 303, headers });
}

async function ownerAPI(request: Request, env: Env, path: string) {
  const origin = request.headers.get('Origin');
  const client = acceptedLanguage(request.headers.get('Accept-Language'));
  const workerOrigin = new URL(request.url).origin;
  if (origin && !widgetOrigin(request, origin)) return json({
    error: 'widget_required', message: translatedError(client ?? 'en', 'widget_required', 'Open settings in the KSeF Connector widget.'),
  }, 403);
  const cors = new Headers();
  if (origin) {
    cors.set('Access-Control-Allow-Origin', origin);
    cors.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    cors.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept-Language');
    cors.set('Vary', 'Origin');
  }
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  let response: Response;
  try {
    const credential = bearer(request);
    if (!matchesKey(env.OWNER_KEY, credential) && !validWidgetSession(env, new URL(request.url).origin, credential)) throw new AppError('owner_required', 'Enter the Worker owner access code.', 401);
    switch (`${request.method} ${path}`) {
      case 'GET /api/settings': response = json(await settings(env, workerOrigin, true)); break;
      case 'POST /api/settings': response = json(await saveSettings(env, request, client)); break;
      case 'DELETE /api/settings': response = json(await disconnectSettings(env, workerOrigin)); break;
      case 'POST /api/check':
        await checkConnection(env);
        response = json(await settings(env, workerOrigin, true)); break;
      case 'POST /api/notifications/check': response = json(await previewNotifications(env, workerOrigin)); break;
      case 'POST /api/language': {
        const body = await smallJSON(request);
        const language = typeof body === 'object' && body && 'language' in body ? body.language : undefined;
        if (language !== 'auto' && !isLanguage(language)) throw new AppError('invalid_language', 'Choose a language from the list.');
        await setLanguage(env, language, client);
        response = json(await settings(env, workerOrigin, true)); break;
      }
      case 'POST /api/license': {
        const body = await smallJSON(request);
        await saveLicenseKey(env, typeof body === 'object' && body && 'key' in body ? body.key : undefined);
        response = json(await settings(env, workerOrigin, true)); break;
      }
      case 'POST /api/notifications': {
        const body = await smallJSON(request);
        if (typeof body !== 'object' || !body || !('enabled' in body) || typeof body.enabled !== 'boolean') {
          throw new AppError('invalid_notification_setting', 'Choose whether alerts are enabled.');
        }
        response = json(await updateNotifications(env, workerOrigin, body.enabled, client)); break;
      }
      default: throw new AppError('unknown_action', 'Unknown settings action.', 404);
    }
  } catch (reason) {
    const error = publicError(reason);
    const preference = await readLanguage(env).catch(() => undefined);
    const language = resolveLanguage(preference?.language, client ?? preference?.clientLanguage ?? 'en');
    response = json({ error: error.code, message: translatedError(language, error.code, error.message) }, error.status);
  }
  for (const [name, value] of cors) response.headers.set(name, value);
  return response;
}

async function invoicePage(request: Request, env: Env, number: string, download: boolean) {
  const view = viewFor(request);
  if (!ownerSession(env, request)) {
    return page(view, view.t.openInvoice,
      `<form class="sheet" method="post" action="/invoice-sign-in"><input type="hidden" name="number" value="${number}">` +
      `<input type="hidden" name="format" value="${download ? 'xml' : 'view'}">${keyField(view)} <button>${view.t.openInvoiceButton}</button></form>`,
      401);
  }
  const connection = await activeConnection(env);
  const xml = await invoiceXml(env, connection, number);
  const xmlLink = `<p><a href="/invoice/${number}/xml">${view.t.downloadXml}</a></p>`;
  if (download) {
    const headers = headersFor('application/octet-stream');
    headers.set('Content-Disposition', `attachment; filename="KSeF-${number}.xml"`);
    return new Response(xml, { headers });
  }
  try {
    const invoice = readInvoice(xml, number);
    const details = [
      [view.t.supplier, invoice.seller], [view.t.buyer, invoice.buyer], [view.t.issueDate, invoice.issueDate],
      [view.t.paymentDue, invoice.dueDates?.join(', ')], [view.t.grossTotal, [invoice.grossAmount, invoice.currency].filter(Boolean).join(' ')],
    ].filter((field): field is [string, string] => !!field[1]);
    const lines = (invoice.lines ?? []).map(line => `<tr>${[line.description, [line.quantity, line.unit].filter(Boolean).join(' '),
      line.net, line.gross, line.taxRate].map(value => `<td>${escapeHTML(value ?? '')}</td>`).join('')}</tr>`).join('');
    return page(view, invoice.invoiceNumber || number, `<p>${number}</p><dl>${details.map(([label, value]) =>
      `<dt>${label}</dt><dd>${escapeHTML(value)}</dd>`).join('')}</dl>` +
      (lines ? `<table><caption>${view.t.lineItems}</caption><thead><tr>${[view.t.description, view.t.quantity, view.t.net, view.t.gross, view.t.vat]
        .map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>` +
        lines + '</tbody></table>' : '') + xmlLink);
  } catch (reason) {
    if (reason instanceof AppError && reason.code === 'unsupported_invoice') return page(view, number, xmlLink);
    throw reason;
  }
}

export async function serveWebsite(request: Request, env: Env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return ownerAPI(request, env, url.pathname);
  if (url.pathname === '/invoice-sign-in' && request.method === 'POST') {
    const view = viewFor(request);
    const form = await postForm(request);
    const number = form.get('number') ?? '';
    if (!ksefReference.test(number) || !matchesKey(env.OWNER_KEY, form.get('owner_key'))) {
      return page(view, view.t.signInFailed, `<p>${view.t.signInFailedInvoice}</p>`, 403);
    }
    const headers = headersFor();
    headers.set('Location', `/invoice/${number}${form.get('format') === 'xml' ? '/xml' : ''}`);
    setOwnerCookie(headers, env, url);
    return new Response(null, { status: 303, headers });
  }
  const invoice = url.pathname.match(invoicePath);
  if (invoice && request.method === 'GET') return invoicePage(request, env, invoice[1], Boolean(invoice[2]));
  const view = viewFor(request);
  if (url.pathname === '/' && request.method === 'GET') return page(view, 'KSeF Connector', `<p>${view.t.home}</p>`);
  return page(view, view.t.unavailable, '', 404);
}
