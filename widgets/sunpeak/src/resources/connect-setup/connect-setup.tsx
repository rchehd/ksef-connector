import { useRef, useState } from 'react';
import { detectHost, useOpenLink, useTheme, useToolData, useUpdateModelContext, type ResourceConfig } from 'sunpeak';
import { translatedError } from '../../../../../shared/errors';
import { useLanguage } from '../../copy';
import type { Copy } from '../../copy';
import { connectorGuide } from './connector-guide';
import { guide } from './guide';
import { GuideView } from './guide-view';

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
  license?: { kind: string; expiresAt: string };
}

function TokenGuide({ t }: { t: Copy }) {
  return <details className="mt-2">
    <summary className="link-primary">{t.showHow}</summary>
    <GuideView shots={guide} t={t} />
  </details>;
}

function deployedContext(endpoint: string, license?: Deployment['license']) {
  const note = license ? ` License: ${license.kind} until ${license.expiresAt.slice(0, 10)}.` : '';

  return `KSeF Connector Worker deployed.${note} MCP address: ${endpoint}. Next the user adds it as a custom connector (OAuth) using the instructions shown in the widget and signs in with the owner access code on the Worker's sign-in page. Do not deploy again and do not ask for the owner access code.`;
}

function execCopy() {
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  }
}

type Feedback = { kind: 'copied' } | { kind: 'error'; code?: string; text?: string };

function CopyField({ id, label, value, t, onCopy }: {
  id: string; label: string; value: string; t: Copy; onCopy: (field: HTMLInputElement | null) => void;
}) {
  const field = useRef<HTMLInputElement>(null);

  return <div className="mb-3">
    <label className="form-label" htmlFor={id}>{label}</label>
    <div className="input-group flex-nowrap">
      <input className="form-control font-monospace text-truncate" id={id} ref={field} readOnly value={value} autoComplete="off"
        onFocus={event => event.currentTarget.select()} onClick={event => event.currentTarget.select()} />
      <button className="btn btn-outline-secondary" type="button" onClick={() => onCopy(field.current)}>{t.copy}</button>
    </div>
  </div>;
}

type OnCopy = (field: HTMLInputElement | null) => void;

function ConnectorGuide({ t, endpoint, onCopy }: { t: Copy; endpoint: string; onCopy: OnCopy }) {
  const host = detectHost();
  const sections = [
    host !== 'claude' && { title: t.guideChatgpt, shots: connectorGuide.chatgpt, id: 'chatgpt' },
    host !== 'chatgpt' && { title: t.guideClaude, shots: connectorGuide.claude, id: 'claude' },
  ].filter(section => !!section);

  return <>
    <ul className="list-unstyled mt-2 mb-2">
      <li className="mb-2">{t.fieldName}: <strong>KSeF Connector</strong></li>
      <li><CopyField id="guide-endpoint" label={t.fieldUrl} value={endpoint} t={t} onCopy={onCopy} /></li>
      {host !== 'claude' && <li className="mb-2">{t.fieldAuth}: <strong>OAuth</strong></li>}
      {host !== 'claude' && <li className="mb-2">{t.chatgptConfirm}</li>}
      {host !== 'chatgpt' && <li className="mb-2">{t.claudeFinish}</li>}
    </ul>
    <p className="form-text">{t.ownerCodeNote}</p>
    {sections.map(({ title, shots, id }) => shots.length > 0 && <section key={id}>
      {sections.length > 1 && <h3 className="h6 mt-3 mb-0">{title}</h3>}
      <GuideView shots={shots} t={t} />
    </section>)}
  </>;
}

function ComputerGuide({ t, endpoint, onCopy }: { t: Copy; endpoint: string; onCopy: OnCopy }) {
  return <details className="mt-3">
    <summary className="link-primary">{t.computerTitle}</summary>
    <div className="mt-2">
      <CopyField id="codex-command" label={t.codexCommand} value={`codex mcp add ksef --url ${endpoint}`} t={t} onCopy={onCopy} />
      <CopyField id="claude-code-command" label={t.claudeCodeCommand}
        value={`claude mcp add --transport http ksef ${endpoint}`} t={t} onCopy={onCopy} />
      <p className="form-text">{t.claudeCodeAuth}</p>
    </div>
  </details>;
}

export function ConnectSetupResource() {
  const { output } = useToolData<unknown, Links>();
  const [deployment, setDeployment] = useState<Deployment>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const token = useRef<HTMLInputElement>(null);
  const licenseKey = useRef<HTMLInputElement>(null);
  const open = useOpenLink();
  const updateModelContext = useUpdateModelContext();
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
    const entered = licenseKey.current?.value.trim();
    try {
      const reply = await fetch(new URL('/api/deploy', origin), {
        method: 'POST', headers: { Authorization: `Bearer ${value}`, ...entered ? { 'X-License-Key': entered } : {} },
        credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store',
      });
      const result = await reply.json() as Partial<Deployment> & { error?: string; message?: string };
      if (!reply.ok || !result.endpoint || !result.ownerKey) {
        setFeedback({ kind: 'error', code: result.error, text: result.message });

        if (result.error === 'demo_used' || result.error?.startsWith('license_')) licenseKey.current?.focus();

        return;
      }
      setDeployment({ endpoint: result.endpoint, ownerKey: result.ownerKey, license: result.license });
      void updateModelContext({ content: [{ type: 'text', text: deployedContext(result.endpoint, result.license) }] }).catch(() => undefined);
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
      setFeedback(execCopy() ? { kind: 'copied' } : { kind: 'error', text: t.copyManual });
    }
  }

  const feedbackText = feedback?.kind === 'copied' ? t.copied :
    feedback?.kind === 'error' ? translatedError(language, feedback.code, feedback.text || t.setupError) : undefined;

  return <main lang={language} className="p-3 p-sm-4 bg-body text-body" data-bs-theme={theme}>
    <h1 className="k-title">{t.setup}</h1>
    {!deployment ? <>
      <p className="text-body-secondary">{t.setupIntro}</p>
      <ol className="ps-3">
        <li className="mb-2">{t.noAccount} {link(output?.signupURL, t.createAccount)}</li>
        <li className="mb-2">{link(output?.tokenURL, t.createToken)}<div className="form-text">{t.tokenHint}</div><TokenGuide t={t} /></li>
        <li className="mb-2">{t.pasteToken}</li>
      </ol>
      <form autoComplete="off" onSubmit={event => { event.preventDefault(); void deploy(); }}>
        <fieldset disabled={pending || !origin}>
          <label className="form-label" htmlFor="cloudflare-token">{t.cloudflareToken}</label>
          <input className="form-control mb-3" id="cloudflare-token" ref={token} type="password" autoComplete="off"
            spellCheck={false} minLength={32} maxLength={128} required />
          <label className="form-label" htmlFor="license-key">{t.licenseKey}</label>
          <input className="form-control" id="license-key" ref={licenseKey} type="text" autoComplete="off"
            spellCheck={false} maxLength={64} />
          <div className="form-text mb-3">{t.licenseKeyHint}</div>
          <button type="submit" className="btn btn-primary">{t.deploy}</button>
        </fieldset>
      </form>
    </> : <>
      <p className="text-success fw-semibold">{t.deployed}</p>
      {deployment.license && <p className="text-body-secondary">{t.licenseActive(deployment.license.kind, deployment.license.expiresAt.slice(0, 10))}</p>}
      <p className="text-body-secondary">{t.saveValues}</p>
      <CopyField id="connector-address" label={t.connectorAddress} value={deployment.endpoint} t={t} onCopy={field => void copy(field)} />
      <CopyField id="owner-code" label={t.ownerCode} value={deployment.ownerKey} t={t} onCopy={field => void copy(field)} />
      <h2 className="h5 mt-4">{t.nextSteps}</h2>
      <ol className="ps-3 mb-0">
        <li className="mb-2">{link(output?.tokensURL, t.deleteToken)}<div className="form-text">{t.deleteTokenHint}</div></li>
        <li className="mb-2">{t.addConnector}
          <ConnectorGuide t={t} endpoint={deployment.endpoint} onCopy={field => void copy(field)} />
          <ComputerGuide t={t} endpoint={deployment.endpoint} onCopy={field => void copy(field)} />
        </li>
        <li className="mb-2">{t.signIn}</li>
        <li className="mb-2">{t.openSettingsStep}</li>
      </ol>
    </>}
    <p className={`mt-3 mb-0 ${feedback?.kind === 'error' ? 'text-danger' : 'text-body-secondary'}`} role="status">
      {pending ? t.deploying : feedbackText}
    </p>
  </main>;
}
