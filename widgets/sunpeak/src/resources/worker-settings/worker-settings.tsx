import { useEffect, useRef, useState } from 'react';
import { useApp, useOpenLink, useTheme, useToolData, useUpdateModelContext, type ResourceConfig } from 'sunpeak';
import { translatedError } from '../../../../../shared/errors';
import { isLanguage, languages } from '../../../../../shared/language';
import type { LanguagePreference } from '../../../../../shared/language';
import { useLanguage } from '../../copy';
import type { LanguageSettings } from '../../copy';

export const resource: ResourceConfig = {
  title: 'KSeF Connector settings',
  description: 'Manage your KSeF credentials and invoice notifications.',
};

interface Settings extends LanguageSettings {
  connected: boolean;
  mockMode?: boolean;
  environment?: string;
  nip?: string;
  method?: 'token' | 'certificate';
  certificateExpiry?: string | null;
  lastConnectionCheck?: string | null;
  notificationsEnabled?: boolean;
  alerts?: 'waiting' | 'active' | 'paused';
  lastSync?: string | null;
  lastSyncError?: string | null;
  previewCount?: number;
  version?: string;
  update?: { version: string; url: string };
  license?: {
    state: 'active' | 'expiring' | 'grace' | 'blocked' | 'unchecked';
    kind?: 'demo' | 'paid';
    expiresAt?: string;
    graceUntil?: string;
    accountId?: string;
    contact?: string;
  };
}

type Success = 'ownerLoaded' | 'credentialsSaved' | 'accessVerified' | 'languageSaved' | 'alertsPaused' | 'alertsEnabled' | 'disconnectedSuccess' | 'licenseSaved';
type Feedback = { kind: 'success'; key: Success } | { kind: 'preview'; count: number } |
  { kind: 'error'; code?: string; text?: string };

const contextChanges: Partial<Record<Success, (state: Settings) => string>> = {
  credentialsSaved: state => `connected to ${state.environment}`,
  disconnectedSuccess: () => 'KSeF disconnected',
  alertsEnabled: () => 'alerts enabled',
  alertsPaused: () => 'alerts paused',
  languageSaved: state => `language ${state.language}`,
};

function contextText(success: Success | undefined, state: Settings) {
  const change = success && contextChanges[success]?.(state);
  if (!change) return undefined;

  return `KSeF Connector settings changed: ${change}.`;
}

export function WorkerSettingsResource() {
  const { output } = useToolData<unknown, Settings>();
  const [updated, setUpdated] = useState<Settings>();
  const [method, setMethod] = useState<'token' | 'certificate'>();
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const [languageDraft, setLanguageDraft] = useState<LanguagePreference>();
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const owner = useRef<HTMLInputElement>(null);
  const licenseKey = useRef<HTMLInputElement>(null);
  const app = useApp();
  const openLink = useOpenLink();
  const updateModelContext = useUpdateModelContext();
  const [session, setSession] = useState<string>();
  const theme = useTheme();
  const state = updated ?? output;
  const { language, detected, copy: t } = useLanguage(state);
  const selectedLanguage = languageDraft ?? state?.language ?? 'auto';
  const selectedMethod = method ?? state?.method ?? 'token';
  const origin = document.querySelector<HTMLMetaElement>('meta[name="ksef-worker-origin"]')?.content;

  useEffect(() => {
    if (!app) return;
    const read = (result: { _meta?: Record<string, unknown> }) => {
      const value = result._meta?.['ksef/session'];
      if (typeof value === 'string') setSession(value);
    };
    app.addEventListener('toolresult', read);

    return () => app.removeEventListener('toolresult', read);
  }, [app]);

  useEffect(() => {
    if (session) void send('/api/settings', 'GET');
  }, [session]);

  async function send(path: string, method: 'GET' | 'POST' | 'DELETE', body?: FormData | string, success?: Success) {
    if (!origin || pending || (!session && !owner.current?.reportValidity())) return;
    setPending(true);
    try {
      const target = new URL(path, origin);
      if (target.origin !== origin || (target.protocol !== 'https:' &&
        !(target.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(target.hostname)))) {
        setFeedback({ kind: 'error', text: t.openSettings });
        return;
      }
      const headers = new Headers({ Authorization: `Bearer ${session ?? owner.current?.value}` });
      if (detected) headers.set('Accept-Language', detected);
      if (typeof body === 'string') headers.set('Content-Type', 'application/json');
      const request: RequestInit = { method, headers, credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' };
      if (method === 'POST' && body !== undefined) request.body = body;
      const reply = await fetch(target, request);
      const result = await reply.json() as Settings & { error?: string; message?: string };
      if (!reply.ok) {
        if (reply.status === 401) setSession(undefined);
        setFeedback({ kind: 'error', code: result.error, text: result.message });
        return;
      }
      setUpdated(result);
      const change = contextText(success, result);
      if (change) void updateModelContext({ content: [{ type: 'text', text: change }] }).catch(() => undefined);
      if (path === '/api/language') setLanguageDraft(undefined);
      if (path === '/api/license' && licenseKey.current) licenseKey.current.value = '';
      setFeedback(result.previewCount !== undefined ? { kind: 'preview', count: result.previewCount } :
        success ? { kind: 'success', key: success } : undefined);
      if (path === '/api/settings') {
        for (const name of ['token', 'certificate', 'key', 'password']) {
          const field = form.current?.elements.namedItem(name);
          if (field instanceof HTMLInputElement) field.value = '';
        }
      }
    } catch {
      setFeedback({ kind: 'error' });
    } finally { setPending(false); setConfirmDisconnect(false); }
  }

  function save() {
    if (form.current?.reportValidity()) void send('/api/settings', 'POST', new FormData(form.current), 'credentialsSaved');
  }

  const feedbackText = feedback?.kind === 'success' ? t[feedback.key] :
    feedback?.kind === 'preview' ? t.previewCount(feedback.count) :
      feedback?.kind === 'error' ? translatedError(language, feedback.code, feedback.text || t.settingsError) : undefined;
  const license = state?.license;
  const day = (value?: string) => value?.slice(0, 10) ?? '';
  const requestLicense = () => {
    if (!license?.contact) return;
    const subject = encodeURIComponent('KSeF Connector license');
    const body = encodeURIComponent(t.requestLicenseBody(license.accountId ?? ''));

    void openLink({ url: `mailto:${license.contact}?subject=${subject}&body=${body}` }).catch(() => setFeedback({ kind: 'error', text: t.openFailed }));
  };
  const alertsStatus = state?.alerts ?? (state?.notificationsEnabled ? 'active' : 'paused');
  const environment = state?.environment === 'production' ? t.production : state?.environment?.toUpperCase();

  return <main lang={language} className="p-3 p-sm-4 bg-body text-body" data-bs-theme={theme}>
    <h1 className="k-title">{t.settings}</h1>
    {state?.version && <p className="text-body-secondary">{t.version} {state.version}</p>}
    {state?.update && <div className="alert alert-info" role="status">
      <p className="mb-2">{t.updateAvailable(state.update.version)}</p>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => void openLink({ url: state.update!.url })
        .catch(() => setFeedback({ kind: 'error', text: t.openFailed }))}>{t.update}</button>
      <p className="small mt-2 mb-0">{t.updateHint}</p>
    </div>}
    {license && <section className="mb-3">
      {license.state === 'active' && <p className="text-body-secondary mb-2">{t.licenseActive(license.kind ?? 'demo', day(license.expiresAt))}</p>}
      {license.state === 'expiring' && <div className="alert alert-warning" role="status">{t.licenseExpiring(day(license.expiresAt))}</div>}
      {license.state === 'grace' && <div className="alert alert-warning" role="status">{t.licenseGrace(day(license.graceUntil))}</div>}
      {license.state === 'blocked' && <div className="alert alert-danger" role="alert">{t.licenseBlocked}</div>}
      <label className="form-label" htmlFor="license-key">{t.licenseKey}</label>
      <div className="d-grid gap-2 d-sm-flex">
        <input className="form-control w-auto" id="license-key" ref={licenseKey} type="text" autoComplete="off" spellCheck={false} maxLength={64} />
        <button type="button" className="btn btn-outline-primary" disabled={pending || !origin} onClick={() => {
          const key = licenseKey.current?.value.trim();

          if (key) void send('/api/license', 'POST', JSON.stringify({ key }), 'licenseSaved');
        }}>{t.saveLicense}</button>
        {license.contact && <button type="button" className="btn btn-link" onClick={requestLicense}>{t.requestLicense}</button>}
      </div>
    </section>}
    {state?.mockMode && <p className="text-body-secondary">{t.demo}</p>}
    <p role="status" className="text-break">{state?.connected ? `${t.connected} ${environment}${state.nip ? ` · NIP ${state.nip}` : ''}` : t.disconnected}</p>
    {state?.certificateExpiry && <p className="text-body-secondary">{t.expires} {state.certificateExpiry}</p>}
    {state?.lastConnectionCheck && <p className="text-body-secondary">{t.checked} {new Date(state.lastConnectionCheck).toLocaleString(language)}</p>}
    {!session && <div className="mb-3">
      <label className="form-label" htmlFor="owner-access">{t.ownerCode}</label>
      <input className="form-control" id="owner-access" ref={owner} type="password" autoComplete="off" minLength={32} maxLength={256} required />
    </div>}
    {!session && state?.connected && !state.nip && <button className="btn btn-link px-0 mb-3" type="button" disabled={pending}
      onClick={() => void send('/api/settings', 'GET', undefined, 'ownerLoaded')}>{t.loadCompany}</button>}
    <div className="mb-3">
      <label className="form-label" htmlFor="ksef-language">{t.language}</label>
      <div className="d-grid gap-2 d-sm-flex">
        <select className="form-select w-auto" id="ksef-language" disabled={pending || !origin} value={selectedLanguage} onChange={event => {
          const value = event.currentTarget.value;
          if (value === 'auto' || isLanguage(value)) setLanguageDraft(value);
        }}>
          <option value="auto">{t.automatic}</option>
          {Object.entries(languages).map(([code, name]) => <option key={code} value={code} lang={code}>{name}</option>)}
        </select>
        <button className="btn btn-outline-primary" type="button" disabled={pending || !origin}
          onClick={() => void send('/api/language', 'POST', JSON.stringify({ language: selectedLanguage }), 'languageSaved')}>{t.saveLanguage}</button>
      </div>
    </div>
    <form ref={form} autoComplete="off" onSubmit={event => { event.preventDefault(); save(); }}>
      <fieldset disabled={pending || !origin}>
        <div className="row g-3 mb-3">
          <div className="col-sm-6">
            <label className="form-label" htmlFor="worker-environment">{t.environment}</label>
            <select className="form-select" id="worker-environment" name="environment" key={`${state?.environment}/${state?.mockMode}`}
              defaultValue={state?.environment ?? (state?.mockMode ? 'demo' : 'test')}>
              {!state?.mockMode && <option value="test">TEST</option>}
              <option value="demo">DEMO</option>
              {!state?.mockMode && <option value="production">{t.production}</option>}
            </select>
          </div>
          <div className="col-sm-6">
            <label className="form-label" htmlFor="worker-nip">{t.nip}</label>
            <input id="worker-nip" className="form-control" name="nip" inputMode="numeric" pattern="[0-9]{10}" maxLength={10}
              key={state?.nip} defaultValue={state?.nip} required />
          </div>
        </div>
        <div className="mb-3">
          <label className="form-label" htmlFor="worker-method">{t.authMethod}</label>
          <select className="form-select" id="worker-method" name="method" value={selectedMethod}
            onChange={event => setMethod(event.target.value === 'certificate' ? 'certificate' : 'token')}>
            <option value="token">{t.token}</option><option value="certificate">{t.certificate}</option>
          </select>
        </div>
        {selectedMethod === 'token' ? <div className="mb-3">
          <label className="form-label" htmlFor="worker-token">{t.token}</label>
          <input className="form-control" id="worker-token" name="token" type="password" maxLength={4096} required />
        </div> : <>
          <div className="mb-3">
            <label className="form-label" htmlFor="worker-certificate">{t.certificateFile}</label>
            <input className="form-control" id="worker-certificate" name="certificate" type="file" accept=".crt,.cer,.pem" required />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="worker-key">{t.privateKey}</label>
            <input className="form-control" id="worker-key" name="key" type="file" accept=".key,.pem" required />
          </div>
          <div className="mb-3">
            <label className="form-label" htmlFor="worker-password">{t.password}</label>
            <input className="form-control" id="worker-password" name="password" type="password" maxLength={1024} required />
          </div>
        </>}
        <div className="d-grid gap-2 d-sm-flex">
          <button type="button" className="btn btn-primary" onClick={save}>{t.verifySave}</button>
          {state?.connected && <button type="button" className="btn btn-outline-secondary"
            onClick={() => void send('/api/check', 'POST', undefined, 'accessVerified')}>{t.checkSaved}</button>}
        </div>
      </fieldset>
    </form>
    {state?.connected && <section className="border-top mt-4 pt-3">
      <h2 className="h5">{t.alerts}</h2>
      <p className="text-body-secondary">{t.schedule}</p>
      <p>{alertsStatus === 'waiting' ? t.alertsWaiting : alertsStatus === 'active' ? t.alertsOn : t.alertsPaused}
        {alertsStatus !== 'waiting' && state.lastSync ? ` · ${t.lastCheck} ${new Date(state.lastSync).toLocaleString(language)}` : ''}</p>
      {state.lastSyncError && <p className="text-danger">{t.syncError} {translatedError(language, state.lastSyncError, state.lastSyncError)}</p>}
      <div className="d-grid gap-2 d-sm-flex">
        {alertsStatus === 'active' && <button type="button" className="btn btn-outline-primary" disabled={pending}
          onClick={() => void send('/api/notifications', 'POST', JSON.stringify({ enabled: false }), 'alertsPaused')}>{t.pauseAlerts}</button>}
        {alertsStatus === 'paused' && <button type="button" className="btn btn-outline-primary" disabled={pending}
          onClick={() => void send('/api/notifications', 'POST', JSON.stringify({ enabled: true }), 'alertsEnabled')}>{t.resumeAlerts}</button>}
        {alertsStatus === 'active' && <button type="button" className="btn btn-outline-secondary" disabled={pending}
          onClick={() => void send('/api/notifications/check', 'POST')}>{t.previewCheck}</button>}
        {!confirmDisconnect ? <button type="button" className="btn btn-outline-danger" disabled={pending}
          onClick={() => setConfirmDisconnect(true)}>{t.disconnect}</button> : <>
          <button type="button" className="btn btn-danger" disabled={pending}
            onClick={() => void send('/api/settings', 'DELETE', undefined, 'disconnectedSuccess')}>{t.confirmDisconnect}</button>
          <button type="button" className="btn btn-outline-secondary" onClick={() => setConfirmDisconnect(false)}>{t.cancel}</button>
        </>}
      </div>
    </section>}
    <p className={`mt-3 mb-0 ${feedback?.kind === 'error' ? 'text-danger' : 'text-body-secondary'}`} role="status">
      {pending ? t.working : feedbackText}
    </p>
  </main>;
}
