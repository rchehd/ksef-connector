import { useRef, useState } from 'react';
import { useOpenLink, useTheme, useToolData, type ResourceConfig } from 'sunpeak';
import { translatedError } from '../../../../../shared/errors';
import { useLanguage } from '../../copy';
import type { Copy } from '../../copy';
import { guide } from './guide';

export const resource: ResourceConfig = {
  title: 'KSeF Connector setup',
  description: 'Deploy KSeF Connector to your own Cloudflare account.',
};

interface Links {
  signupURL?: string;
  tokenURL?: string;
  tokensURL?: string;
}

interface Deployment {
  endpoint: string;
  ownerKey: string;
}

const notes = [['guideFilled', 'guideAccount'], ['guideExpiry', 'guideContinue'], ['guidePermissions', 'guideCreate']] as const;

function Guide({ t }: { t: Copy }) {
  return <details className="mt-2">
    <summary className="link-primary">{t.showHow}</summary>
    {guide.map((shot, index) => <figure className="mt-2 mb-3" key={index}>
      <div className="position-relative border rounded overflow-hidden">
        <img className="d-block w-100 h-auto" src={shot.src} width={shot.width} height={shot.height} alt={t[notes[index][1]]} />
        {shot.marks.map((mark, key) => <span key={key} className="position-absolute border border-2 border-danger rounded"
          style={{ left: `${mark.x}%`, top: `${mark.y}%`, width: `${mark.w}%`, height: `${mark.h}%` }}>
          <span className="position-absolute top-50 end-100 translate-middle-y me-1 badge rounded-pill bg-danger">{mark.n}</span>
        </span>)}
      </div>
      <figcaption className="small mt-2">
        {notes[index].map((note, key) => <div className="d-flex align-items-start gap-2 mb-1" key={note}>
          <span className="badge rounded-pill bg-danger mt-1">{index * 2 + key + 1}</span><span>{t[note]}</span>
        </div>)}
      </figcaption>
    </figure>)}
  </details>;
}

type Feedback = { kind: 'copied' } | { kind: 'error'; code?: string; text?: string };

function CopyField({ id, label, value, t, onCopy }: {
  id: string; label: string; value: string; t: Copy; onCopy: (field: HTMLInputElement | null) => void;
}) {
  const field = useRef<HTMLInputElement>(null);

  return <div className="mb-3">
    <label className="form-label" htmlFor={id}>{label}</label>
    <div className="input-group">
      <input className="form-control font-monospace" id={id} ref={field} readOnly value={value} autoComplete="off" />
      <button className="btn btn-outline-secondary" type="button" onClick={() => onCopy(field.current)}>{t.copy}</button>
    </div>
  </div>;
}

export function ConnectSetupResource() {
  const { output } = useToolData<unknown, Links>();
  const [deployment, setDeployment] = useState<Deployment>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const token = useRef<HTMLInputElement>(null);
  const open = useOpenLink();
  const theme = useTheme();
  const { language, copy: t } = useLanguage(undefined);
  const origin = document.querySelector<HTMLMetaElement>('meta[name="ksef-worker-origin"]')?.content;

  function link(url: string | undefined, label: string) {
    return <button type="button" className="btn btn-link p-0 align-baseline" disabled={!url}
      onClick={() => url && void open({ url }).catch(() => setFeedback({ kind: 'error', text: t.openFailed }))}>{label}</button>;
  }

  async function deploy() {
    const value = token.current?.value.trim();
    if (!origin || pending || !token.current?.reportValidity() || !value) return;
    setPending(true);
    setFeedback(undefined);
    try {
      const reply = await fetch(new URL('/api/deploy', origin), {
        method: 'POST', headers: { Authorization: `Bearer ${value}` },
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      });
      const result = await reply.json() as Partial<Deployment> & { error?: string; message?: string };
      if (!reply.ok || !result.endpoint || !result.ownerKey) {
        setFeedback({ kind: 'error', code: result.error, text: result.message });
        return;
      }
      setDeployment({ endpoint: result.endpoint, ownerKey: result.ownerKey });
      if (token.current) token.current.value = '';
    } catch {
      setFeedback({ kind: 'error' });
    } finally { setPending(false); }
  }

  async function copy(field: HTMLInputElement | null) {
    if (!field) return;
    try {
      await navigator.clipboard.writeText(field.value);
      setFeedback({ kind: 'copied' });
    } catch {
      field.select();
      setFeedback({ kind: 'error', text: t.copyManual });
    }
  }

  const feedbackText = feedback?.kind === 'copied' ? t.copied :
    feedback?.kind === 'error' ? translatedError(language, feedback.code, feedback.text || t.setupError) : undefined;

  return <main lang={language} className="p-3 p-sm-4 bg-body text-body rounded" data-bs-theme={theme}>
    <h1 className="h4">{t.setup}</h1>
    {!deployment ? <>
      <p className="text-body-secondary">{t.setupIntro}</p>
      <ol className="ps-3">
        <li className="mb-2">{t.noAccount} {link(output?.signupURL, t.createAccount)}</li>
        <li className="mb-2">{link(output?.tokenURL, t.createToken)}<div className="form-text">{t.tokenHint}</div><Guide t={t} /></li>
        <li className="mb-2">{t.pasteToken}</li>
      </ol>
      <form autoComplete="off" onSubmit={event => { event.preventDefault(); void deploy(); }}>
        <fieldset disabled={pending || !origin}>
          <label className="form-label" htmlFor="cloudflare-token">{t.cloudflareToken}</label>
          <input className="form-control mb-3" id="cloudflare-token" ref={token} type="password" autoComplete="off"
            spellCheck={false} minLength={32} maxLength={128} required />
          <button type="submit" className="btn btn-primary">{t.deploy}</button>
        </fieldset>
      </form>
    </> : <>
      <p className="text-success fw-semibold">{t.deployed}</p>
      <p className="text-body-secondary">{t.saveValues}</p>
      <CopyField id="connector-address" label={t.connectorAddress} value={deployment.endpoint} t={t} onCopy={field => void copy(field)} />
      <CopyField id="owner-code" label={t.ownerCode} value={deployment.ownerKey} t={t} onCopy={field => void copy(field)} />
      <h2 className="h5 mt-4">{t.nextSteps}</h2>
      <ol className="ps-3 mb-0">
        <li className="mb-2">{link(output?.tokensURL, t.deleteToken)}<div className="form-text">{t.deleteTokenHint}</div></li>
        <li className="mb-2">{t.addConnector}</li>
        <li className="mb-2">{t.signIn}</li>
        <li className="mb-2">{t.openSettingsStep}</li>
      </ol>
    </>}
    <p className={`mt-3 mb-0 ${feedback?.kind === 'error' ? 'text-danger' : 'text-body-secondary'}`} role="status">
      {pending ? t.deploying : feedbackText}
    </p>
  </main>;
}
