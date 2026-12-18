import { Buffer } from 'node:buffer';
import { constants, publicEncrypt } from 'node:crypto';
import { DOMParser, type Element } from '@xmldom/xmldom';
import { openIdentity, readCertificate, signChallenge, validateCertificateTime } from './identity';
import { AppError, dateOnly, ksefReference } from './types';
import type { Credential, Env, InvoiceDetail, InvoiceMeta } from './types';

const urls = {
  test: 'https://api-test.ksef.mf.gov.pl/v2/',
  demo: 'https://api-demo.ksef.mf.gov.pl/v2/',
  production: 'https://api.ksef.mf.gov.pl/v2/',
};
const pageSize = 20;
const limit = 5 * 1024 * 1024;
const day = 86_400_000;

interface SessionToken { token: string; validUntil: string }
interface AuthInit { referenceNumber: string; authenticationToken: SessionToken }
interface MetadataRow {
  ksefNumber: string;
  invoiceNumber?: string;
  issueDate?: string;
  grossAmount?: number;
  currency?: string;
  seller?: { name?: string; nip?: string };
  invoiceHash?: string;
  buyer?: { name?: string };
  permanentStorageDate?: string;
}
interface MetadataPage {
  invoices: MetadataRow[];
  hasMore: boolean;
  isTruncated: boolean;
  permanentStorageHwmDate?: string;
}

function unexpected(step: string) {
  return new AppError('invalid_response', `KSeF returned an unexpected response in ${step}.`, 502);
}

function summary(row: MetadataRow): InvoiceMeta {
  if (!ksefReference.test(row.ksefNumber)) throw unexpected('invoice metadata');
  return {
    ksefNumber: row.ksefNumber, invoiceNumber: row.invoiceNumber, issueDate: row.issueDate,
    grossAmount: row.grossAmount == null ? undefined : String(row.grossAmount), currency: row.currency,
    seller: row.seller?.name, buyer: row.buyer?.name, receivedAt: row.permanentStorageDate,
    sellerNip: row.seller?.nip, invoiceHash: row.invoiceHash ? toBase64Url(row.invoiceHash) : undefined,
  };
}

function toBase64Url(value: string) {
  return value.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function xmlHash(xml: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(xml));
  return toBase64Url(Buffer.from(digest).toString('base64'));
}

function lineGross(net: string | undefined, gross: string | undefined, rate: string | undefined) {
  if (gross || !net) return gross;
  const positive = !!rate && /^\d+(?:[.,]\d+)?$/.test(rate) && Number(rate.replace(',', '.')) > 0;

  return positive ? gross : net;
}

function invoiceDate(date: string) {
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!dateOnly.test(date) || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new AppError('invalid_dates', 'Enter valid dates in YYYY-MM-DD format.');
  }
  return parsed;
}

function warsawMidnight(date: Date) {
  const offset = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Warsaw', timeZoneName: 'longOffset' })
    .formatToParts(date).find(part => part.type === 'timeZoneName')?.value.slice(3) ?? '+00:00';
  return new Date(`${date.toISOString().slice(0, 10)}T00:00:00${offset}`);
}

export async function boundedText(response: Response, maxBytes: number) {
  const stream = response.body?.getReader();
  if (!stream) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let result = '';
  for (;;) {
    const chunk = await stream.read();
    if (chunk.done) return result + decoder.decode();
    bytes += chunk.value.byteLength;
    if (bytes > maxBytes) {
      await stream.cancel();
      throw new AppError('response_too_large', 'The response exceeded the size limit.', 413);
    }
    result += decoder.decode(chunk.value, { stream: true });
  }
}

function operation(path: string) {
  if (path.startsWith('auth/rev2/')) return 'authentication status';
  if (path.startsWith('invoices/ksef/')) return 'invoice download';
  return path.split('?')[0];
}

export function ksefBase(env: Env, credential: Pick<Credential, 'environment'>) {
  if (env.KSEF_MOCK_URL) {
    const url = new URL(env.KSEF_MOCK_URL);
    if (credential.environment !== 'demo' || url.protocol !== 'http:' || url.hostname !== '127.0.0.1' ||
      url.pathname !== '/v2/' || url.username || url.password || url.search || url.hash) {
      throw new AppError('invalid_mock', 'The local mock requires DEMO and a loopback endpoint.', 500);
    }
    return url.href;
  }
  return urls[credential.environment];
}

export class KsefClient {
  #access?: SessionToken;
  #refresh?: SessionToken;

  constructor(
    private readonly base: string,
    private readonly credential: Credential,
    private readonly mock?: Pick<Fetcher, 'fetch'>,
  ) {}

  async #request(path: string, request: RequestInit = {}, token?: string) {
    const headers = new Headers(request.headers);
    if (!headers.has('Accept')) headers.set('Accept', 'application/json');
    if (token) headers.set('Authorization', 'Bearer ' + token);
    let response: Response;
    try {
      const requestOptions: RequestInit = { ...request, headers, redirect: 'manual', signal: AbortSignal.timeout(12_000) };
      response = this.mock ? await this.mock.fetch(this.base + path, requestOptions) : await fetch(this.base + path, requestOptions);
    } catch {
      throw new AppError('ksef_unreachable', `Could not reach KSeF in ${operation(path)}.`, 502);
    }
    const text = await boundedText(response, limit);
    if (!response.ok) {
      const step = operation(path);
      const reason = response.status === 401 || response.status === 403 ? ' Check the credential and invoice read access.' : '';
      throw new AppError(`ksef_http_${response.status}`, `KSeF returned HTTP ${response.status} in ${step}.${reason}`, 502, response.status);
    }
    return text;
  }

  async #json<T>(path: string, request?: RequestInit, token?: string): Promise<T> {
    const body = await this.#request(path, request, token);
    try { return JSON.parse(body) as T; }
    catch { throw unexpected(operation(path)); }
  }

  async #startAuth() {
    const { challenge, timestampMs } = await this.#json<{ challenge: string; timestampMs: number }>('auth/challenge', { method: 'POST' });
    if (typeof challenge !== 'string' || !challenge || challenge.length > 512) throw unexpected('auth/challenge');
    if (this.credential.method === 'certificate') {
      const identity = openIdentity(this.credential);
      return this.#json<AuthInit>('auth/xades-signature', {
        method: 'POST', headers: { 'Content-Type': 'application/xml' },
        body: signChallenge(identity, this.credential.nip, challenge),
      });
    }
    if (!Number.isSafeInteger(timestampMs) || timestampMs <= 0) throw unexpected('auth/challenge');
    const keys = await this.#json<{ certificate: string; usage: string[]; publicKeyId?: string; validFrom: string; validTo: string }[]>(
      'security/public-key-certificates',
    );
    if (!Array.isArray(keys)) throw unexpected('security/public-key-certificates');
    const now = Date.now();
    for (const entry of keys.sort((a, b) => Date.parse(b.validFrom) - Date.parse(a.validFrom))) {
      if (!entry.usage?.includes('KsefTokenEncryption') || !(Date.parse(entry.validFrom) <= now && now < Date.parse(entry.validTo))) continue;
      let encryptedToken: string;
      try {
        const cert = readCertificate(entry.certificate);
        validateCertificateTime(cert);
        if (cert.publicKey.asymmetricKeyType !== 'rsa') continue;
        const plain = Buffer.from(`${this.credential.token}|${timestampMs}`);
        try {
          encryptedToken = publicEncrypt({
            key: cert.publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256',
          }, plain).toString('base64');
        } finally { plain.fill(0); }
      } catch { continue; }
      return this.#json<AuthInit>('auth/ksef-token', jsonPost({
        challenge, contextIdentifier: { type: 'Nip', value: this.credential.nip },
        encryptedToken, publicKeyId: entry.publicKeyId,
      }));
    }
    throw new AppError('token_encryption_failed', 'KSeF did not provide a usable token encryption key, or the token is too long.');
  }

  async #login() {
    const init = await this.#startAuth();
    if (!/^[\w-]{36}$/.test(init.referenceNumber ?? '') || !init.authenticationToken?.token) throw unexpected('auth');
    const auth = init.authenticationToken.token;
    for (let attempt = 0; attempt < 8; attempt++) {
      const result = await this.#json<{ status: { code: number } }>('auth/rev2/' + init.referenceNumber, {}, auth);
      if (result.status?.code === 200) {
        const { accessToken, refreshToken } = await this.#json<{ accessToken: SessionToken; refreshToken: SessionToken }>(
          'auth/token/redeem', { method: 'POST' }, auth,
        );
        if (!validToken(accessToken)) throw unexpected('auth/token/redeem');
        this.#access = accessToken;
        this.#refresh = refreshToken;
        return accessToken.token;
      }
      if (result.status?.code !== 100) {
        throw new AppError('authentication_failed', 'KSeF authentication failed. Check the credential and NIP.', 502);
      }
      await new Promise(resolve => setTimeout(resolve, Math.min(250 * 2 ** attempt, 1500)));
    }
    throw new AppError('authentication_pending', 'KSeF authentication is still pending. Try again shortly.', 502);
  }

  async #getToken(rejected?: string): Promise<string> {
    if (validToken(this.#access) && this.#access.token !== rejected) return this.#access.token;
    return this.#authenticate();
  }

  async #authenticate() {
    if (validToken(this.#refresh)) {
      try {
        const { accessToken } = await this.#json<{ accessToken: SessionToken }>('auth/token/refresh', { method: 'POST' }, this.#refresh.token);
        if (!validToken(accessToken)) throw unexpected('auth/token/refresh');
        this.#access = accessToken;
        return accessToken.token;
      } catch (error) {
        if (!(error instanceof AppError) || ![400, 401, 403, 404].includes(error.upstreamStatus ?? 0)) throw error;
      }
    }
    return this.#login();
  }

  async #invoiceRequest(path: string, request?: RequestInit) {
    const token = await this.#getToken();
    try { return await this.#request(path, request, token); }
    catch (error) {
      if (!(error instanceof AppError) || error.upstreamStatus !== 401) throw error;
      return this.#request(path, request, await this.#getToken(token));
    }
  }

  async #metadata(direction: 'incoming' | 'outgoing', dateRange: object, page: number, sort: 'Asc' | 'Desc') {
    const data = await this.#invoiceRequest(
      `invoices/query/metadata?pageOffset=${page}&pageSize=${pageSize}&sortOrder=${sort}`,
      jsonPost({ subjectType: direction === 'incoming' ? 'Subject2' : 'Subject1', dateRange }),
    );
    let value: MetadataPage;
    try { value = JSON.parse(data); }
    catch { throw unexpected('invoice metadata'); }
    if (!Array.isArray(value?.invoices) || value.invoices.length > pageSize) throw unexpected('invoice metadata');
    return value;
  }

  async list(direction: 'incoming' | 'outgoing', fromDate: string, toDate: string, page: number) {
    const first = invoiceDate(fromDate);
    const last = invoiceDate(toDate);
    const start = warsawMidnight(first);
    const tomorrow = warsawMidnight(new Date(last.valueOf() + day));
    const end = new Date(Math.min(Date.now(), tomorrow.valueOf() - 1));
    if (last.valueOf() - first.valueOf() >= day * 100 || end < start || end.valueOf() - start.valueOf() >= day * 100) {
      throw new AppError('invalid_dates', 'Choose a date range of up to 100 days that starts today or earlier.');
    }
    const result = await this.#metadata(direction, { dateType: 'Issue', from: start.toISOString(), to: end.toISOString() }, page, 'Desc');
    return {
      environment: this.credential.environment, page, invoices: result.invoices.map(summary),
      nextPage: result.hasMore && page < 499 ? page + 1 : null, isTruncated: result.isTruncated,
    };
  }

  async incoming(from: string, until: string) {
    let to = until;
    let queries = 0;
    for (let split = 0; split < 12; split++) {
      const invoices: InvoiceMeta[] = [];
      let effectiveEnd = to;
      for (let page = 0; page < 15; page++) {
        if (++queries > 25) throw new AppError('sync_query_limit', 'KSeF exceeded the request budget for one sync window.', 502);
        const result = await this.#metadata('incoming',
          { dateType: 'PermanentStorage', from, to: effectiveEnd, restrictToPermanentStorageHwmDate: true }, page, 'Asc');
        const watermark = Date.parse(result.permanentStorageHwmDate ?? '');
        if (!Number.isFinite(watermark)) throw unexpected('permanent storage watermark');
        if (watermark < Date.parse(effectiveEnd)) {
          if (page !== 0) throw unexpected('permanent storage watermark');
          effectiveEnd = new Date(watermark).toISOString();
        }
        if (Date.parse(effectiveEnd) < Date.parse(from)) {
          if (result.invoices.length || result.hasMore || result.isTruncated) throw unexpected('permanent storage watermark');
          return { invoices: [], checkpoint: from };
        }
        if (result.isTruncated) break;
        for (const invoice of result.invoices.map(summary)) {
          const time = Date.parse(invoice.receivedAt ?? '');
          if (!Number.isFinite(time) || time < Date.parse(from) || time > Date.parse(effectiveEnd)) {
            throw unexpected('permanent storage date');
          }
          invoices.push(invoice);
        }
        if (!result.hasMore) return { invoices, checkpoint: effectiveEnd };
        if (page === 14) throw new AppError('sync_page_limit', 'KSeF returned too many pages for one sync window.', 502);
      }
      const half = Math.floor((Date.parse(to) - Date.parse(from)) / 2);
      if (half < 1) break;
      to = new Date(Date.parse(from) + half).toISOString();
    }
    throw new AppError('sync_truncated', 'KSeF truncated the synchronization window. The previous checkpoint is retained.', 502);
  }

  xml(number: string) {
    if (!ksefReference.test(number)) throw new AppError('invalid_reference', 'Enter a valid KSeF invoice number.');
    return this.#invoiceRequest('invoices/ksef/' + number, { headers: { Accept: 'application/xml' } });
  }
}

export function jsonPost(value: unknown): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) };
}

function validToken(token?: SessionToken): token is SessionToken {
  return !!token?.token && Date.parse(token.validUntil) > Date.now() + 30_000;
}

function children(node: Element | undefined, name: string) {
  return node ? Array.from(node.childNodes).filter((child): child is Element => child.nodeType === 1 && child.localName === name) : [];
}

function field(node: Element | undefined, ...path: string[]): Element | undefined {
  return path.reduce<Element | undefined>((current, name) => children(current, name)[0], node);
}

function value(node: Element | undefined, ...path: string[]) {
  return field(node, ...path)?.textContent?.trim() || undefined;
}

export function readInvoice(xml: string, ksefNumber: string): InvoiceDetail {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw unexpected('invoice XML');
  let document;
  try { document = new DOMParser({ onError(level, message) { if (level !== 'warning') throw new Error(message); } })
    .parseFromString(xml, 'application/xml'); }
  catch { throw unexpected('invoice XML'); }
  const root = document.documentElement ?? undefined;
  const invoice = field(root, 'Fa');
  if (!invoice) throw new AppError('unsupported_invoice', 'This invoice format is available as original XML.', 422);
  const dates = children(field(invoice, 'Platnosc'), 'TerminPlatnosci')
    .map(row => value(row, 'Termin')).filter((date): date is string => !!date);
  const paid = value(invoice, 'Platnosc', 'Zaplacono') === '1';
  const paidOn = value(invoice, 'Platnosc', 'DataZaplaty');
  return {
    ksefNumber, invoiceNumber: value(invoice, 'P_2'), grossAmount: value(invoice, 'P_15'),
    issueDate: value(invoice, 'P_1'), currency: value(invoice, 'KodWaluty'),
    seller: value(root, 'Podmiot1', 'DaneIdentyfikacyjne', 'Nazwa'), sellerNip: value(root, 'Podmiot1', 'DaneIdentyfikacyjne', 'NIP'),
    buyer: value(root, 'Podmiot2', 'DaneIdentyfikacyjne', 'Nazwa'),
    dueDates: [...new Set(dates)].sort(),
    ...paid && { paidInInvoice: true, ...paidOn && dateOnly.test(paidOn) && { invoicePaidOn: paidOn } },
    lines: children(invoice, 'FaWiersz').map(row => ({
      description: value(row, 'P_7'), quantity: value(row, 'P_8B'), unit: value(row, 'P_8A'),
      net: value(row, 'P_11'), gross: lineGross(value(row, 'P_11'), value(row, 'P_11A'), value(row, 'P_12')), taxRate: value(row, 'P_12'),
    })),
  };
}
