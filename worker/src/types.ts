export type Environment = 'test' | 'demo' | 'production';

export interface Env {
  DB: D1Database;
  OAUTH_KV?: KVNamespace;
  OWNER_KEY?: string;
  MCP_API_KEY?: string;
  CREDENTIAL_KEY?: string;
  KSEF_WIZARD_URL?: string;
  KSEF_MOCK_URL?: string;
  LICENSE_KEY?: string;
  KSEF_ACCOUNT_ID?: string;
  KSEF_LICENSE_EMAIL?: string;
  KSEF_MOCK?: Pick<Fetcher, 'fetch'>;
}

interface Context {
  environment: Environment;
  nip: string;
}

export type Credential = Context & (
  { method: 'token'; token: string } |
  { method: 'certificate'; certificate: string; key: string; password: string }
);

export interface PaymentStatus {
  status: 'paid' | 'unpaid' | 'overdue';
  source?: 'invoice' | 'manual';
  paidOn?: string;
  note?: string;
}

export interface InvoiceSummary {
  ksefNumber: string;
  invoiceNumber?: string;
  seller?: string;
  buyer?: string;
  issueDate?: string;
  dueDates?: string[];
  grossAmount?: string;
  currency?: string;
  openUrl?: string;
  xmlUrl?: string;
  ksefUrl?: string;
  sellerNip?: string;
  invoiceHash?: string;
  payment?: PaymentStatus;
}

export interface InvoiceLine {
  description?: string;
  quantity?: string;
  unit?: string;
  net?: string;
  gross?: string;
  taxRate?: string;
}

export interface InvoiceDetail extends InvoiceSummary {
  lines?: InvoiceLine[];
  paidInInvoice?: boolean;
  invoicePaidOn?: string;
}

export interface InvoiceMeta extends InvoiceSummary {
  receivedAt?: string;
}

export const ksefReference = /^[1-9]\d{9}-\d{8}-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}$/;
export const dateOnly = /^\d{4}-\d{2}-\d{2}$/;
export const idPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function scopeOf(context: Context) {
  return `${context.environment}/${context.nip}`;
}

export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
    public readonly upstreamStatus?: number,
  ) { super(message); }
}

export function publicError(error: unknown) {
  if (error instanceof AppError) return error;
  const reference = crypto.randomUUID();
  console.error(JSON.stringify({ operation: 'connector', code: 'internal_error', reference }));
  return new AppError('internal_error', `KSeF Connector could not complete the request. Reference ${reference}.`, 500);
}

export function escapeHTML(value: string) {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[character] ?? character));
}
