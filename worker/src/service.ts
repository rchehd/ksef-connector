import { Buffer } from 'node:buffer';
import { resolveLanguage } from '../../shared/language';
import type { Language } from '../../shared/language';
import { boundedText, KsefClient, ksefBase, readInvoice, xmlHash } from './ksef';
import { openIdentity } from './identity';
import { licenseStatus, refreshLicense, requireLicense } from './license';
import {
  activateConnection, cacheXml, deleteMark, disconnect, history, notificationsState, readCachedXml, readConnection, readCredential, readLanguage,
  readMark, readMarks, releaseDelivery, reserveDelivery, saveMark, saveCheckpoint, saveSyncFailure, setChecked, setLanguage, setNotifications, startNotifications,
} from './store';
import type { Connection } from './store';
import { AppError, dateOnly, ksefReference } from './types';
import { version } from '../package.json';
import { availableUpdate } from './update';
import type { Credential, Env, Environment, InvoiceDetail, InvoiceMeta, InvoiceSummary, PaymentStatus } from './types';

const syncInterval = 60_000;
const syncWindow = 5 * 86_400_000;
const maxFormSize = 32_768;
let activeClient: { version: string; base: string; client: KsefClient } | undefined;

export async function activeConnection(env: Env) {
  await requireLicense(env);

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

export async function invoiceXml(env: Env, connection: Connection, number: string) {
  try {
    const cached = await readCachedXml(env, connection, number);
    if (cached !== undefined) return cached;
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error(JSON.stringify({ operation: 'invoice_cache_read', code: 'cache_error' }));
  }

  const xml = await invoiceClient(env, connection).xml(number);
  try {
    await cacheXml(env, connection, number, xml);
  } catch {
    console.error(JSON.stringify({ operation: 'invoice_cache_write', code: 'cache_error' }));
  }

  return xml;
}

function warsawToday() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

async function check(client: KsefClient) {
  const date = warsawToday();
  await client.list('incoming', date, date, 0);
}

export async function checkConnection(env: Env) {
  const connection = await activeConnection(env);
  await check(invoiceClient(env, connection));
  await setChecked(env, connection.version);
  return { connected: true, environment: connection.environment };
}

export function alertsStatus(state?: { enabled: number; enabled_at: string | null } | null): 'waiting' | 'active' | 'paused' {
  if (state?.enabled) return 'active';

  return state?.enabled_at ? 'paused' : 'waiting';
}

export async function settings(env: Env, origin: string, owner = false) {
  const [connection, language, update] = await Promise.all([readConnection(env), readLanguage(env), availableUpdate(env, origin)]);
  const alerts = connection ? await notificationsState(env, connection) : null;

  try {
    await refreshLicense(env);
  } catch {
    console.error(JSON.stringify({ operation: 'license_refresh', code: 'refresh_failed' }));
  }

  const license = await licenseStatus(env).catch(() => undefined);

  return {
    connected: Boolean(connection), environment: connection?.environment, nip: owner ? connection?.nip : undefined, method: connection?.method,
    mockMode: Boolean(env.KSEF_MOCK_URL),
    certificateExpiry: connection?.certificate_expiry ?? null, lastConnectionCheck: connection?.checked_at ?? null,
    notificationsEnabled: Boolean(alerts?.enabled), alerts: alertsStatus(alerts), lastSync: alerts?.checked_at ? new Date(alerts.checked_at).toISOString() : null,
    lastSyncError: alerts?.last_error ?? null, ...language, version, update, license,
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
  await requireLicense(env);
  await check(new KsefClient(ksefBase(env, credential), credential, env.KSEF_MOCK_URL ? env.KSEF_MOCK : undefined));
  await activateConnection(env, credential, expiry, previous?.version ?? null);
  if (clientLocale) await setLanguage(env, undefined, clientLocale);
  return settings(env, new URL(request.url).origin, true);
}

export async function disconnectSettings(env: Env, origin: string) {
  const connection = await activeConnection(env);
  await disconnect(env, connection.version);
  return settings(env, origin, true);
}

export async function updateNotifications(env: Env, origin: string, enabled: boolean, clientLocale?: Language) {
  const connection = await activeConnection(env);
  await setNotifications(env, connection, enabled);
  if (enabled && clientLocale) await setLanguage(env, undefined, clientLocale);
  return settings(env, origin, true);
}

export async function previewNotifications(env: Env, origin: string) {
  const connection = await activeConnection(env);
  const current = await notificationsState(env, connection);
  if (!current?.enabled || !current.checkpoint) throw new AppError('alerts_paused', 'Enable alerts before previewing a check.', 409);
  const now = Math.min(Date.now(), Date.parse(current.checkpoint) + syncWindow);
  if (now <= Date.parse(current.checkpoint)) return { ...await settings(env, origin, true), previewCount: 0 };
  const window = await invoiceClient(env, connection).incoming(current.checkpoint, new Date(now).toISOString());
  const count = new Set(window.invoices.filter(invoice => Date.parse(invoice.receivedAt!) > Date.parse(current.checkpoint!))
    .map(invoice => invoice.ksefNumber)).size;
  return { ...await settings(env, origin, true), previewCount: count };
}

const verificationHosts: Record<Environment, string> = {
  test: 'https://qr-test.ksef.mf.gov.pl', demo: 'https://qr-demo.ksef.mf.gov.pl', production: 'https://qr.ksef.mf.gov.pl',
};

export function ksefUrl(environment: Environment, sellerNip?: string, issueDate?: string, hash?: string) {
  if (!sellerNip || !issueDate || !hash || !/^\d{10}$/.test(sellerNip) || !dateOnly.test(issueDate) || !/^[A-Za-z0-9_-]+$/.test(hash)) return undefined;
  const [year, month, day] = issueDate.split('-');

  return `${verificationHosts[environment]}/invoice/${sellerNip}/${day}-${month}-${year}/${hash}`;
}

export function addInvoiceLinks<T extends InvoiceSummary>(invoice: T, origin: string, environment?: Environment): T {
  const path = `${origin}/invoice/${encodeURIComponent(invoice.ksefNumber)}`;
  const link = environment ? ksefUrl(environment, invoice.sellerNip, invoice.issueDate, invoice.invoiceHash) : undefined;

  return { ...invoice, openUrl: path, xmlUrl: path + '/xml', ...link ? { ksefUrl: link } : {} };
}

function paymentStatus(invoice: InvoiceDetail | undefined, mark: { paidOn: string; note?: string } | undefined): PaymentStatus {
  if (invoice?.paidInInvoice) return { status: 'paid', source: 'invoice', paidOn: invoice.invoicePaidOn };

  if (mark) return { status: 'paid', source: 'manual', paidOn: mark.paidOn, note: mark.note };

  const today = warsawToday();

  if (invoice?.dueDates?.some(date => date < today)) return { status: 'overdue' };

  return { status: 'unpaid' };
}

async function safeMark(env: Env, connection: Connection, number: string) {
  try {
    return await readMark(env, connection, number);
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error(JSON.stringify({ operation: 'payment_mark_read', code: 'storage_error' }));

    return undefined;
  }
}

export async function getInvoice(env: Env, origin: string, number: string) {
  if (!ksefReference.test(number)) throw new AppError('invalid_reference', 'Enter a valid KSeF invoice number.');
  const connection = await activeConnection(env);
  const xml = await invoiceXml(env, connection, number);
  const mark = await safeMark(env, connection, number);
  try {
    const { paidInInvoice, invoicePaidOn, ...parsed } = readInvoice(xml, number);
    const invoice = {
      environment: connection.environment, ...parsed, invoiceHash: await xmlHash(xml),
      payment: paymentStatus({ ...parsed, ksefNumber: number, paidInInvoice, invoicePaidOn }, mark),
    };

    return addInvoiceLinks(invoice, origin, connection.environment);
  } catch (error) {
    if (error instanceof AppError && error.code === 'unsupported_invoice') {
      return addInvoiceLinks({
        environment: connection.environment, ksefNumber: number, message: error.message, messageCode: error.code,
        payment: paymentStatus(undefined, mark),
      }, origin);
    }
    throw error;
  }
}

export async function markPaid(env: Env, origin: string, number: string, paidOn?: string, note?: string) {
  const current = await getInvoice(env, origin, number);

  if (current.payment?.source === 'invoice') {
    throw new AppError('paid_in_invoice', 'This invoice is already marked as paid in KSeF data.', 409);
  }
  await saveMark(env, await activeConnection(env), number, paidOn ?? warsawToday(), note?.trim() || undefined);

  return getInvoice(env, origin, number);
}

export async function unmarkPaid(env: Env, origin: string, number: string) {
  if (!ksefReference.test(number)) throw new AppError('invalid_reference', 'Enter a valid KSeF invoice number.');
  await deleteMark(env, await activeConnection(env), number);

  return getInvoice(env, origin, number);
}

export async function listInvoices(env: Env, origin: string, direction: 'incoming' | 'outgoing', from: string, to: string, page: number) {
  const connection = await activeConnection(env);
  const result = await invoiceClient(env, connection).list(direction, from, to, page);
  let marks = new Map<string, string>();
  try {
    marks = await readMarks(env, connection, result.invoices.map(invoice => invoice.ksefNumber));
  } catch (error) {
    if (error instanceof AppError) throw error;
    console.error(JSON.stringify({ operation: 'payment_mark_read', code: 'storage_error' }));
  }

  return {
    ...result, direction, fromDate: from, toDate: to,
    invoices: result.invoices.map(invoice => {
      const linked = addInvoiceLinks(invoice, origin, connection.environment);
      const paidOn = marks.get(invoice.ksefNumber);

      return paidOn ? { ...linked, payment: { status: 'paid' as const, source: 'manual' as const, paidOn } } : linked;
    }),
  };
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
      `[${messages.open}](${invoice.ksefUrl ?? invoice.openUrl})`].filter(Boolean).join('  \n');
  }).join('\n\n');
}

export async function pollIncoming(env: Env, origin: string, clientLocale?: Language) {
  const connection = await activeConnection(env);
  const current = await notificationsState(env, connection);
  let summaries = new Map<string, InvoiceMeta>();
  const now = Date.now();
  const status = alertsStatus(current);

  if (status === 'waiting') {
    await startNotifications(env, connection);

    return { invoices: [], started: true };
  }

  if (status === 'paused' || !current?.enabled_at || !current.checkpoint) return { invoices: [], paused: true };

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
        const xml = await invoiceXml(env, connection, row.ksef_number);
        try {
          const { lines: _, ...parsed } = readInvoice(xml, row.ksef_number);
          summary = { ...parsed, invoiceHash: await xmlHash(xml) };
        } catch (error) {
          if (!(error instanceof AppError) || error.code !== 'unsupported_invoice') throw error;
          summary = { ksefNumber: row.ksef_number };
        }
      }
      invoices.push(addInvoiceLinks(summary, origin, connection.environment));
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
