import { Buffer } from 'node:buffer';
import { resolveLanguage } from '../../shared/language';
import type { Language } from '../../shared/language';
import { boundedText, KsefClient, ksefBase, readInvoice } from './ksef';
import { openIdentity } from './identity';
import {
  activateConnection, disconnect, history, notificationsState, readConnection, readCredential, readLanguage, releaseDelivery,
  reserveDelivery, saveCheckpoint, saveSyncFailure, setChecked, setLanguage, setNotifications,
} from './store';
import type { Connection } from './store';
import { AppError, ksefReference } from './types';
import type { Credential, Env, InvoiceMeta, InvoiceSummary } from './types';

const syncInterval = 60_000;
const syncWindow = 5 * 86_400_000;
const maxFormSize = 32_768;
let activeClient: { version: string; base: string; client: KsefClient } | undefined;

export async function activeConnection(env: Env) {
  const connection = await readConnection(env);
  if (!connection) throw new AppError('unconfigured', 'Open KSeF Connector settings and connect a credential first.', 409);
  return connection;
}

export function invoiceClient(env: Env, connection: Connection) {
  const base = ksefBase(env, connection);
  if (activeClient?.version !== connection.version || activeClient.base !== base) {
    activeClient = {
      version: connection.version, base, client: new KsefClient(base, readCredential(env, connection), env.KSEF_MOCK_URL ? env.KSEF_MOCK : undefined),
    };
  }
  return activeClient.client;
}

async function check(client: KsefClient) {
  const dates = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' });
  const date = dates.format(new Date());
  await client.list('incoming', date, date, 0);
}

export async function checkConnection(env: Env) {
  const connection = await activeConnection(env);
  await check(invoiceClient(env, connection));
  await setChecked(env, connection.version);
  return { connected: true, environment: connection.environment };
}

export async function settings(env: Env, owner = false) {
  const [connection, language] = await Promise.all([readConnection(env), readLanguage(env)]);
  const alerts = connection ? await notificationsState(env, connection) : null;
  return {
    connected: Boolean(connection), environment: connection?.environment, nip: owner ? connection?.nip : undefined, method: connection?.method,
    mockMode: Boolean(env.KSEF_MOCK_URL),
    certificateExpiry: connection?.certificate_expiry ?? null, lastConnectionCheck: connection?.checked_at ?? null,
    notificationsEnabled: Boolean(alerts?.enabled), lastSync: alerts?.checked_at ? new Date(alerts.checked_at).toISOString() : null,
    lastSyncError: alerts?.last_error ?? null, ...language,
  };
}

function readFormText(form: FormData, name: string) {
  const matches = form.getAll(name);
  if (matches.length !== 1 || typeof matches[0] !== 'string') throw new AppError('invalid_form', 'Fill in each required field.');
  return matches[0];
}

async function readFormFile(form: FormData, name: string) {
  const matches = form.getAll(name);
  if (matches.length !== 1 || typeof matches[0] === 'string' || !matches[0].size || matches[0].size > 8192) {
    throw new AppError('invalid_file', 'Choose the certificate and key files, each up to 8 KB.');
  }
  return Buffer.from(await matches[0].arrayBuffer()).toString('base64');
}

export async function saveSettings(env: Env, request: Request, clientLocale?: Language) {
  if (!request.headers.get('Content-Type')?.startsWith('multipart/form-data;')) {
    throw new AppError('invalid_form', 'Submit the settings widget form.');
  }
  const previous = await readConnection(env);
  const original = request.body;
  if (!original) throw new AppError('invalid_form', 'Submit the settings widget form.');
  let bytes = 0;
  const bounded = original.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      if (bytes > maxFormSize) throw new AppError('form_too_large', 'The settings form is too large.', 413);
      controller.enqueue(chunk);
    },
  }));
  let form: FormData;
  try { form = await new Response(bounded, { headers: request.headers }).formData(); }
  catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('invalid_form', 'The settings form could not be read.');
  }
  const environment = readFormText(form, 'environment');
  const nip = readFormText(form, 'nip').trim();
  const method = readFormText(form, 'method');
  if (environment !== 'demo' && environment !== 'test' && environment !== 'production') {
    throw new AppError('invalid_environment', 'Choose TEST, DEMO, or Production.');
  }
  if (!/^\d{10}$/.test(nip)) throw new AppError('invalid_nip', 'Enter a 10-digit company NIP.');
  let credential: Credential;
  let expiry: string | null = null;
  if (method === 'token') {
    const token = readFormText(form, 'token').trim();
    if (!token || token.length > 4096 || /\s/.test(token)) throw new AppError('invalid_token', 'Enter a KSeF token without spaces.');
    credential = { environment, nip, method, token };
  } else if (method === 'certificate') {
    const password = readFormText(form, 'password');
    if (!password || password.length > 1024) throw new AppError('invalid_password', 'Enter the private key password.');
    credential = {
      environment, nip, method, password,
      certificate: await readFormFile(form, 'certificate'), key: await readFormFile(form, 'key'),
    };
    expiry = new Date(openIdentity(credential).certificate.validTo).toISOString().slice(0, 10);
  } else {
    throw new AppError('invalid_method', 'Choose token or certificate authentication.');
  }
  await check(new KsefClient(ksefBase(env, credential), credential, env.KSEF_MOCK_URL ? env.KSEF_MOCK : undefined));
  await activateConnection(env, credential, expiry, previous?.version ?? null);
  if (clientLocale) await setLanguage(env, undefined, clientLocale);
  return settings(env, true);
}

export async function disconnectSettings(env: Env) {
  const connection = await activeConnection(env);
  await disconnect(env, connection.version);
  return settings(env, true);
}

export async function updateNotifications(env: Env, enabled: boolean, clientLocale?: Language) {
  const connection = await activeConnection(env);
  await setNotifications(env, connection, enabled);
  if (enabled && clientLocale) await setLanguage(env, undefined, clientLocale);
  return settings(env, true);
}

export async function previewNotifications(env: Env) {
  const connection = await activeConnection(env);
  const current = await notificationsState(env, connection);
  if (!current?.enabled || !current.checkpoint) throw new AppError('alerts_paused', 'Enable alerts before previewing a check.', 409);
  const now = Math.min(Date.now(), Date.parse(current.checkpoint) + syncWindow);
  if (now <= Date.parse(current.checkpoint)) return { ...await settings(env, true), previewCount: 0 };
  const window = await invoiceClient(env, connection).incoming(current.checkpoint, new Date(now).toISOString());
  const count = new Set(window.invoices.filter(invoice => Date.parse(invoice.receivedAt!) > Date.parse(current.checkpoint!))
    .map(invoice => invoice.ksefNumber)).size;
  return { ...await settings(env, true), previewCount: count };
}

export function addInvoiceLinks<T extends InvoiceSummary>(invoice: T, origin: string): T {
  const path = `${origin}/invoice/${encodeURIComponent(invoice.ksefNumber)}`;
  return { ...invoice, openUrl: path, xmlUrl: path + '/xml' };
}

export async function getInvoice(env: Env, origin: string, number: string) {
  if (!ksefReference.test(number)) throw new AppError('invalid_reference', 'Enter a valid KSeF invoice number.');
  const connection = await activeConnection(env);
  const xml = await invoiceClient(env, connection).xml(number);
  try {
    return addInvoiceLinks({ environment: connection.environment, ...readInvoice(xml, number) }, origin);
  } catch (error) {
    if (error instanceof AppError && error.code === 'unsupported_invoice') {
      return addInvoiceLinks({ environment: connection.environment, ksefNumber: number, message: error.message, messageCode: error.code }, origin);
    }
    throw error;
  }
}

function markdown(value: string) {
  return value.replace(/\s+/g, ' ').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c] ?? c))
    .replace(/[\\*`_![\]@]/g, c => c === '@' ? '&#64;' : '\\' + c);
}

const notifications = {
  en: { title: 'New incoming invoice', supplier: 'Supplier', total: 'Gross total', date: 'Issued', number: 'KSeF number', open: 'Open invoice' },
  pl: { title: 'Nowa faktura przychodząca', supplier: 'Dostawca', total: 'Kwota brutto', date: 'Data wystawienia', number: 'Numer KSeF', open: 'Otwórz fakturę' },
  uk: { title: 'Нова вхідна фактура', supplier: 'Постачальник', total: 'Сума брутто', date: 'Виставлено', number: 'Номер KSeF', open: 'Відкрити фактуру' },
  ru: { title: 'Новая входящая фактура', supplier: 'Поставщик', total: 'Сумма брутто', date: 'Дата выставления', number: 'Номер KSeF', open: 'Открыть фактуру' },
};

function notificationMarkdown(invoices: InvoiceSummary[], language: Language) {
  const messages = notifications[language];
  return invoices.map(invoice => {
    const label = markdown(invoice.invoiceNumber || invoice.ksefNumber);
    const supplier = invoice.seller ? `**${messages.supplier}** ${markdown(invoice.seller)}` : undefined;
    const total = invoice.grossAmount ? `**${messages.total}** ${markdown([invoice.grossAmount, invoice.currency].filter(Boolean).join(' '))}` : undefined;
    const date = invoice.issueDate ? `**${messages.date}** ${markdown(invoice.issueDate)}` : undefined;
    return [`**${messages.title} · ${label}**`, supplier, total, date, `**${messages.number}** ${invoice.ksefNumber}`,
      `[${messages.open}](${invoice.openUrl})`].filter(Boolean).join('  \n');
  }).join('\n\n');
}

export async function pollIncoming(env: Env, origin: string, clientLocale?: Language) {
  const connection = await activeConnection(env);
  const current = await notificationsState(env, connection);
  let summaries = new Map<string, InvoiceMeta>();
  const now = Date.now();
  if (!current?.enabled || !current.enabled_at || !current.checkpoint) return { invoices: [] };
  if (now - (current.checked_at ?? 0) >= syncInterval && Date.parse(current.checkpoint) < now) {
    try {
      const end = new Date(Math.min(now, Date.parse(current.checkpoint) + syncWindow)).toISOString();
      const { invoices, checkpoint } = await invoiceClient(env, connection).incoming(current.checkpoint, end);
      await saveCheckpoint(env, connection, current, checkpoint, invoices);
      summaries = new Map(invoices.map(invoice => [invoice.ksefNumber, invoice]));
    } catch (error) {
      await saveSyncFailure(env, connection, current.checkpoint, error instanceof AppError ? error.code : 'internal_error');
      throw error;
    }
  }
  const preference = await readLanguage(env);
  const language = resolveLanguage(preference.language, clientLocale ?? preference.clientLanguage ?? 'uk');
  const rows = await reserveDelivery(env, connection);
  if (!rows.length) return { invoices: [] };
  const deliveryId = rows[0].delivery_id;
  const invoices: InvoiceSummary[] = [];
  try {
    for (const row of rows) {
      let summary: InvoiceSummary | undefined = summaries.get(row.ksef_number);
      if (!summary) {
        const xml = await invoiceClient(env, connection).xml(row.ksef_number);
        try {
          const { lines: _, ...parsed } = readInvoice(xml, row.ksef_number);
          summary = parsed;
        } catch (error) {
          if (!(error instanceof AppError) || error.code !== 'unsupported_invoice') throw error;
          summary = { ksefNumber: row.ksef_number };
        }
      }
      invoices.push(addInvoiceLinks(summary, origin));
    }
  } catch (error) {
    await releaseDelivery(env, connection, deliveryId);
    throw error;
  }
  return { invoices, deliveryId, summaryMarkdown: notificationMarkdown(invoices, language) };
}

export async function getHistory(env: Env, origin: string, page: number) {
  const connection = await activeConnection(env);
  const { rows, nextPage } = await history(env, connection, page);
  return {
    page, nextPage,
    notifications: rows.map(row => addInvoiceLinks({
      ksefNumber: row.ksef_number, notifiedAt: new Date(row.notified_at!).toISOString(),
    }, origin)),
  };
}

export async function smallJSON(request: Request) {
  try { return JSON.parse(await boundedText(new Response(request.body), 4096)) as unknown; }
  catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('invalid_json', 'Send a valid JSON request.');
  }
}
