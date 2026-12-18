import { useState } from 'react';
import { useCallServerTool, useOpenLink, useTheme, useToolData, useUpdateModelContext, type ResourceConfig } from 'sunpeak';
import { translatedError } from '../../../../../shared/errors';
import type { Language } from '../../../../../shared/language';
import { useLanguage } from '../../copy';
import type { Copy, LanguageSettings } from '../../copy';

export const resource: ResourceConfig = {
  title: 'KSeF invoices and notifications',
  description: 'View invoice summaries and recent confirmed notifications.',
};

interface Invoice {
  ksefNumber: string;
  invoiceNumber?: string;
  seller?: string;
  buyer?: string;
  grossAmount?: string;
  currency?: string;
  issueDate?: string;
  dueDates?: string[];
  openUrl?: string;
  xmlUrl?: string;
  ksefUrl?: string;
  message?: string;
  messageCode?: string;
  payment?: { status: 'paid' | 'unpaid' | 'overdue'; source?: 'invoice' | 'manual'; paidOn?: string };
  lines?: Array<{ description?: string; quantity?: string; unit?: string; net?: string; gross?: string; taxRate?: string }>;
}

interface Notification extends Invoice {
  notifiedAt: string;
}

type InvoiceList = {
  invoices: Invoice[]; page?: number; nextPage?: number | null; isTruncated?: boolean;
  direction?: 'incoming' | 'outgoing'; fromDate?: string; toDate?: string;
};
type History = { notifications: Notification[]; page?: number; nextPage?: number | null };
type Preview = (Invoice | InvoiceList | History) & LanguageSettings;

const workerOrigin = typeof document === 'undefined' ? undefined :
  document.querySelector<HTMLMetaElement>('meta[name="ksef-worker-origin"]')?.content;

function amount(invoice: Invoice) {
  if (!invoice.grossAmount) return '—';
  const [whole, fraction = ''] = invoice.grossAmount.split('.');
  const value = invoice.currency === 'PLN' ? `${whole}.${fraction.padEnd(2, '0')}` : invoice.grossAmount;
  return [value, invoice.currency].filter(Boolean).join(' ');
}

function validLink(url: string) {
  if (!workerOrigin) return false;
  try {
    const target = new URL(url);
    return target.origin === workerOrigin && !target.username && !target.password && !target.search && !target.hash &&
      /^\/invoice\/[1-9]\d{9}-\d{8}-[0-9A-F]{6}-?[0-9A-F]{6}-[0-9A-F]{2}(\/xml)?$/.test(target.pathname);
  } catch { return false; }
}

function validKsefLink(url: string) {
  try {
    const target = new URL(url);
    return target.protocol === 'https:' && /^qr(?:-test|-demo)?\.ksef\.mf\.gov\.pl$/.test(target.hostname) && !target.search && !target.hash &&
      /^\/invoice\/\d{10}\/\d{2}-\d{2}-\d{4}\/[A-Za-z0-9_-]{43}$/.test(target.pathname);
  } catch { return false; }
}

function lineText(invoice: Invoice) {
  return invoice.invoiceNumber || invoice.ksefNumber;
}

function listContext(list: InvoiceList) {
  const lines = list.invoices.slice(0, 20).map(invoice => [
    lineText(invoice), invoice.seller ?? '', invoice.issueDate ?? '', amount(invoice),
  ].join(' | ') + (invoice.payment?.status === 'paid' ? ' | paid' : ''));

  return [
    `KSeF invoices widget now shows ${list.direction ?? 'incoming'} invoices from ${list.fromDate ?? ''} to ${list.toDate ?? ''}, ` +
      `page ${(list.page ?? 0) + 1}, ${list.invoices.length} invoices:`,
    ...lines,
  ].join('\n');
}

function historyContext(history: History) {
  return `KSeF notification history page ${(history.page ?? 0) + 1}, ${history.notifications.length} entries.`;
}

function paymentContext(payment: Invoice['payment']) {
  if (!payment) return '';
  const detail = [payment.source, payment.paidOn].filter(Boolean).join(', ');

  return `, payment: ${payment.status}${detail ? ` (${detail})` : ''}`;
}

function detailContext(invoice: Invoice) {
  return `KSeF invoice widget now shows invoice ${lineText(invoice)} from ${invoice.seller ?? ''}, ` +
    `issued ${invoice.issueDate ?? ''}, gross ${amount(invoice)}${paymentContext(invoice.payment)}.`;
}

function previewContext(result: Preview) {
  if ('notifications' in result) return historyContext(result);
  if ('invoices' in result) return listContext(result);

  return '';
}

function InvoiceLink({ url, label, openInBrowser, ksef }: { url?: string; label: string; openInBrowser: string; ksef?: boolean }) {
  const open = useOpenLink();
  const [failed, setFailed] = useState(false);
  if (!url || !(ksef ? validKsefLink(url) : validLink(url))) return null;

  return <>
    <button className="btn btn-outline-primary" type="button"
      onClick={() => void open({ url }).catch(() => setFailed(true))}>{label}</button>
    {failed && <small className="text-body-secondary d-block" role="status">
      <a href={url} target="_blank" rel="noopener noreferrer">{openInBrowser}</a>
    </small>}
  </>;
}

type Line = NonNullable<Invoice['lines']>[number];

function LineItems({ lines, t }: { lines: Line[]; t: Copy }) {
  const quantity = (line: Line) => [line.quantity, line.unit].filter(Boolean).join(' ');

  return <>
    <h2 className="h6 mb-2">{t.lineItems}</h2>
    <ul className="list-unstyled d-sm-none mb-3">
      {lines.map((line, index) => <li className="border-top py-2" key={index}>
        <div className="fw-semibold text-break">{line.description}</div>
        <div className="small text-body-secondary text-break">
          {[
            `${t.quantity}: ${quantity(line)}`, `${t.net}: ${line.net ?? ''}`,
            `${t.gross}: ${line.gross ?? ''}`, `${t.vat}: ${line.taxRate ?? ''}`,
          ].join(' · ')}
        </div>
      </li>)}
    </ul>
    <div className="table-responsive d-none d-sm-block">
      <table className="table table-sm">
        <thead><tr>{[t.description, t.quantity, t.net, t.gross, t.vat].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{lines.map((line, index) => <tr key={index}><td>{line.description}</td>
          <td>{quantity(line)}</td><td>{line.net}</td><td>{line.gross}</td><td>{line.taxRate}</td></tr>)}</tbody>
      </table>
    </div>
  </>;
}

function PaymentStatus({ invoice, t, pending, onMark, onUnmark }: {
  invoice: Invoice; t: Copy; pending: boolean; onMark: () => void; onUnmark: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const payment = invoice.payment;

  if (!payment) return null;

  const paidText = ['✓ ' + t.paid, payment.paidOn].filter(Boolean).join(' · ');
  const dueText = payment.status === 'overdue' ? '! ' + t.overdue : '✕ ' + t.unpaid;
  const prefix = <span className="visually-hidden">{t.payment}: </span>;

  if (payment.source === 'invoice') return <div className="mt-2">
    {prefix}<span className="badge text-bg-success">{paidText}</span>
    <small className="d-block text-body-secondary">{t.paidInInvoice}</small>
  </div>;

  if (!workerOrigin) {
    const label = payment.status === 'paid' ? paidText : dueText;

    return <div className="mt-2">
      {prefix}<span className={`badge ${payment.status === 'paid' ? 'text-bg-success' : 'text-bg-danger'}`}>{label}</span>
    </div>;
  }

  return <div className="mt-2">
    {prefix}
    {payment.status === 'paid' ? (confirming ? <span className="d-inline-flex flex-wrap align-items-center gap-2 justify-content-sm-end">
      <span>{t.unmarkConfirm}</span>
      <button type="button" className="btn btn-outline-danger btn-sm" disabled={pending}
        onClick={() => { setConfirming(false); onUnmark(); }}>{t.yes}</button>
      <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setConfirming(false)}>{t.no}</button>
    </span> : <button type="button" className="btn btn-success btn-sm" disabled={pending}
      onClick={() => setConfirming(true)}>{paidText}</button>) :
      <button type="button" className="btn btn-danger btn-sm" disabled={pending} title={t.markPaid}
        aria-label={`${payment.status === 'overdue' ? t.overdue : t.unpaid}. ${t.markPaid}`} onClick={onMark}>
        {dueText}
      </button>}
    <small className="d-block text-body-secondary">{t.paymentLocal}</small>
  </div>;
}

function InvoiceDetails({ invoice, t, language, pending, onMark, onUnmark }: {
  invoice: Invoice; t: Copy; language: Language; pending: boolean; onMark: () => void; onUnmark: () => void;
}) {
  const details = [
    { label: t.supplier, value: invoice.seller },
    { label: t.buyer, value: invoice.buyer },
    { label: t.issueDate, value: invoice.issueDate },
    { label: t.paymentDue, value: invoice.dueDates?.join(', ') },
  ].filter(detail => detail.value);

  return <article>
    <header className="d-flex flex-column flex-sm-row justify-content-sm-between gap-3 mb-3">
      <div>
        <p className="text-body-secondary mb-1">{t.invoice}</p>
        <h1 className="k-title text-break mb-1">{invoice.invoiceNumber || invoice.ksefNumber}</h1>
        <p className="small text-body-secondary text-break mb-0">{invoice.ksefNumber}</p>
      </div>
      <div className="text-sm-end"><p className="small text-body-secondary mb-1">{t.grossTotal}</p><p className="h5 mb-0">{amount(invoice)}</p>
        <PaymentStatus invoice={invoice} t={t} pending={pending} onMark={onMark} onUnmark={onUnmark} /></div>
    </header>
    <dl className="row row-cols-1 row-cols-sm-2 border-top pt-3 mb-2">
      {details.map(({ label, value }) => <div className="col" key={label}>
        <dt>{label}</dt><dd className="text-break">{value}</dd>
      </div>)}
    </dl>
    {invoice.message && <p className="text-body-secondary">{translatedError(language, invoice.messageCode, invoice.message)}</p>}
    {!!invoice.lines?.length && <LineItems lines={invoice.lines} t={t} />}
    <div className="d-grid gap-2 d-sm-flex">
      {invoice.ksefUrl && validKsefLink(invoice.ksefUrl) ?
        <InvoiceLink url={invoice.ksefUrl} label={t.openInKsef} openInBrowser={t.openInBrowser} ksef /> :
        <InvoiceLink url={invoice.openUrl} label={t.openInBrowser} openInBrowser={t.openInBrowser} />}
      <InvoiceLink url={invoice.xmlUrl} label={t.downloadXml} openInBrowser={t.openInBrowser} />
    </div>
  </article>;
}

function InvoiceRows({ invoices, empty, onOpen, t }: {
  invoices: (Invoice | Notification)[]; empty: string; onOpen?: (number: string) => void; t: Copy;
}) {
  if (!invoices.length) return <p className="text-body-secondary mb-0">
    {empty}
  </p>;

  return <ul className="list-group list-group-flush">
    {invoices.map(invoice => <li className="list-group-item px-0 d-flex justify-content-between align-items-start gap-3"
      key={invoice.ksefNumber}>
      <div className="flex-grow-1 text-break" style={{ minWidth: 0 }}>
        <div className="fw-semibold">
          {onOpen ? <button className="btn btn-link p-0 text-start" type="button" onClick={() => onOpen(invoice.ksefNumber)}>
            {invoice.invoiceNumber || invoice.ksefNumber}
          </button> : invoice.invoiceNumber || invoice.ksefNumber}
        </div>
        <div className="small text-body-secondary">{[invoice.seller, 'notifiedAt' in invoice ? invoice.notifiedAt : invoice.issueDate].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="text-end">
        <span className="text-nowrap">{amount(invoice)}</span>
        {invoice.payment?.status === 'paid' && <div><span className="badge text-bg-success">✓ {t.paid}</span></div>}
      </div>
    </li>)}
  </ul>;
}

function Pages({ page = 0, nextPage, pending, select, t }: {
  page?: number; nextPage?: number | null; pending: boolean; select: (next: number) => void; t: Copy;
}) {
  if (page === 0 && nextPage == null) return null;
  return <nav className="d-flex gap-2 mt-3" aria-label={t.pages}>
    <button type="button" className="btn btn-outline-secondary flex-fill flex-sm-grow-0" disabled={pending || page === 0} onClick={() => select(page - 1)}>{t.previous}</button>
    <button type="button" className="btn btn-outline-secondary flex-fill flex-sm-grow-0" disabled={pending || nextPage == null}
      onClick={() => { if (nextPage != null) select(nextPage); }}>{t.next}</button>
  </nav>;
}

export function InvoicePreviewResource() {
  const theme = useTheme();
  const { output, isError } = useToolData<unknown, Preview>();
  const call = useCallServerTool();
  const updateModelContext = useUpdateModelContext();
  const [results, setResults] = useState<{ initial: Preview | null; result: Preview }>();
  const [detail, setDetail] = useState<{ parent: Preview | null; invoice: Invoice }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const current = results && results.initial === output ? results.result : output;
  const { language, copy: t } = useLanguage(current);

  function announce(text: string) {
    if (!text) return;
    void updateModelContext({ content: [{ type: 'text', text }] }).catch(() => undefined);
  }

  async function load(name: string, args: Record<string, unknown>, showDetail = false) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const result = await call({ name, arguments: args });
      if (result?.isError || !result?.structuredContent) {
        const code = result?.structuredContent?.error;
        throw new Error(translatedError(language, typeof code === 'string' ? code : undefined, t.invoiceError));
      }
      if (showDetail) {
        const invoice = result.structuredContent as Invoice;
        setDetail({ parent: current, invoice });
        announce(detailContext(invoice));
      } else {
        const next = result.structuredContent as Preview;
        setResults({ initial: output, result: next });
        setDetail(undefined);
        announce(previewContext(next));
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : t.invoiceError); }
    finally { setPending(false); }
  }

  async function setPayment(name: 'ksef_mark_paid' | 'ksef_unmark_paid', number: string) {
    if (pending) return;
    setPending(true);
    setError('');
    try {
      const result = await call({ name, arguments: { ksef_number: number } });

      if (result?.isError || !result?.structuredContent) {
        const code = result?.structuredContent?.error;
        throw new Error(translatedError(language, typeof code === 'string' ? code : undefined, t.invoiceError));
      }
      const invoice = result.structuredContent as Invoice;

      if (selected && detail) setDetail({ parent: detail.parent, invoice });
      else if (output) setResults({ initial: output, result: invoice });
      announce(detailContext(invoice));
    } catch (reason) { setError(reason instanceof Error ? reason.message : t.invoiceError); }
    finally { setPending(false); }
  }

  const open = workerOrigin ? (number: string) => void load('ksef_get_invoice', { ksef_number: number }, true) : undefined;
  const selected = detail && detail.parent === current ? detail.invoice : undefined;

  return <main lang={language} className="p-3 p-sm-4 bg-body text-body" data-bs-theme={theme}>
    {error && <p className="alert alert-warning" role="status">{error}</p>}
    <div className="position-relative" aria-busy={pending}>
      {pending && <div className="position-absolute top-50 start-50 translate-middle" style={{ zIndex: 1 }}>
        <div className="spinner-border text-primary" role="status"><span className="visually-hidden">{t.loading}</span></div>
      </div>}
      <div className={pending ? 'k-busy' : 'k-idle'}>
        {isError ? <p className="alert alert-warning mb-0" role="status">{t.invoiceError}</p> :
          !current || Array.isArray(current) ? <p className="text-body-secondary mb-0" role="status">{t.loading}</p> :
          selected ? <>
            <button type="button" className="btn btn-link ps-0 mb-2" onClick={() => setDetail(undefined)}>{t.back}</button>
            <InvoiceDetails invoice={selected} language={language} t={t} pending={pending}
              onMark={() => void setPayment('ksef_mark_paid', selected.ksefNumber)}
              onUnmark={() => void setPayment('ksef_unmark_paid', selected.ksefNumber)} />
          </> :
          'notifications' in current ? <section>
            <h1 className="k-title mb-3">{t.history}</h1>
            <InvoiceRows invoices={current.notifications} empty={t.noNotifications} onOpen={open} t={t} />
            {workerOrigin && <Pages {...current} t={t} pending={pending} select={page => void load('ksef_open_history', { page })} />}
          </section> :
          'invoices' in current ? <section>
            <h1 className="k-title mb-3">{t.invoices}</h1>
            {workerOrigin && <form className="row g-2 align-items-end mb-3" key={`${current.direction}/${current.fromDate}/${current.toDate}`}
              onSubmit={event => {
                event.preventDefault();
                const fields = new FormData(event.currentTarget);
                void load('ksef_list_invoices', Object.fromEntries(fields.entries()));
              }}>
              <div className="col-12 col-md"><label className="form-label" htmlFor="invoice-direction">{t.direction}</label>
                <select className="form-select" id="invoice-direction" name="direction" defaultValue={current.direction ?? 'incoming'}>
                  <option value="incoming">{t.incoming}</option><option value="outgoing">{t.outgoing}</option>
                </select></div>
              <div className="col-6 col-md"><label className="form-label" htmlFor="invoice-from">{t.from}</label>
                <input id="invoice-from" className="form-control" type="date" name="from_date" required defaultValue={current.fromDate} /></div>
              <div className="col-6 col-md"><label className="form-label" htmlFor="invoice-to">{t.to}</label>
                <input id="invoice-to" className="form-control" type="date" name="to_date" required defaultValue={current.toDate} /></div>
              <div className="col-12 col-md-auto d-grid"><button type="submit" className="btn btn-primary" disabled={pending}
                onClick={event => {
                  const parent = event.currentTarget.form;
                  if (!parent?.reportValidity()) return;
                  event.preventDefault();
                  void load('ksef_list_invoices', Object.fromEntries(new FormData(parent).entries()));
                }}>{t.filter}</button></div>
            </form>}
            <InvoiceRows invoices={current.invoices} empty={t.noInvoices} onOpen={open} t={t} />
            {workerOrigin && <Pages {...current} t={t} pending={pending} select={page => void load('ksef_list_invoices', {
              direction: current.direction, from_date: current.fromDate, to_date: current.toDate, page,
            })} />}
            {(current.isTruncated || (!workerOrigin && current.nextPage != null)) && <p className="small text-body-secondary mt-2 mb-0">
              {t.moreInvoices}
            </p>}
          </section> : <InvoiceDetails invoice={current} language={language} t={t} pending={pending}
            onMark={() => void setPayment('ksef_mark_paid', current.ksefNumber)}
            onUnmark={() => void setPayment('ksef_unmark_paid', current.ksefNumber)} />}
      </div>
    </div>
  </main>;
}
