import { expect, test } from 'sunpeak/test';

const ownerCode = 'ksef-worker-local-preview-owner-code-only';
const token = 'ksef-dot-synthetic-only';
const nip = '1234567890';
const origin = new URL(process.env.KSEF_WIDGET_MOCK_MCP ?? 'http://127.0.0.1:42178/mcp').origin;

test.describe.configure({ mode: 'serial' });

test('submits mock credentials directly to the Worker and preserves a working setup after a failed certificate upload', async ({ inspector, mcp, page }) => {
  const certificate = 'worker-synthetic-crt';
  const privateKey = 'worker-synthetic-key';
  const password = 'worker-synthetic-password';
  const credentials = [ownerCode, token, nip, certificate, privateKey, password];
  const tool = (await mcp.listTools()).find(candidate => candidate.name === 'ksef_open_setup');
  expect(tool?._meta).toMatchObject({ ui: { resourceUri: 'ui://ksef/settings.html' } });
  expect(Object.keys(tool?.inputSchema.properties ?? {})).toEqual([]);
  const calls: string[] = [];
  const certificatePosts: { url: string; matches: boolean }[] = [];
  let bridgeMessages = 0;
  let bridgeLeak = false;
  await page.exposeFunction('auditWorkerBridge', (serialized: string) => {
    bridgeMessages++;
    bridgeLeak ||= credentials.some(value => serialized.includes(value));
  });
  await page.exposeFunction('auditWorkerCertificate', (url: string, matches: boolean) => {
    certificatePosts.push({ url, matches });
  });
  await page.addInitScript(fields => {
    const fetch = window.fetch;
    window.fetch = (input, init) => {
      if (init?.body instanceof FormData && init.body.get('method') === 'certificate') {
        const form = init.body;
        const url = input instanceof Request ? input.url : String(input);
        const checks = Object.entries(fields).map(async ([name, expected]) => {
          const value = form.get(name);
          return (value instanceof File ? await value.text() : value) === expected;
        });
        void Promise.all(checks).then(results => window.auditWorkerCertificate(url, results.every(Boolean)));
      }
      return fetch(input, init);
    };
    window.addEventListener('message', event => {
      if (event.data?.jsonrpc !== '2.0') return;
      void window.auditWorkerBridge(JSON.stringify(event.data));
    });
  }, { nip, certificate, key: privateKey, password });
  page.on('request', request => {
    if (request.url() === origin + '/api/settings' && request.method() === 'POST') {
      calls.push(request.url());
    }
  });

  const app = (await inspector.renderTool('ksef_open_setup', {})).app();
  await expect(app.getByRole('heading', { name: 'KSeF Connector settings' })).toBeVisible();
  await expect(app.getByText('Synthetic KSeF test. Use demo credentials.')).toBeVisible();
  await app.getByLabel('Worker owner access code').fill(ownerCode);
  await app.getByLabel('Company NIP').fill(nip);
  await app.getByLabel('Authentication method').selectOption('token');
  await app.getByLabel('KSeF token', { exact: true }).fill(token);
  await app.getByRole('button', { name: 'Verify and save' }).click();
  await expect(app.getByText('KSeF credentials verified and saved.')).toBeVisible();
  await expect(app.getByText(`Connected to DEMO · NIP ${nip}`)).toBeVisible();

  await app.getByLabel('Authentication method').selectOption('certificate');
  await app.getByLabel('Certificate (.crt)').setInputFiles({
    name: 'synthetic.crt', mimeType: 'application/octet-stream', buffer: Buffer.from(certificate),
  });
  await app.getByLabel('Private key (.key)').setInputFiles({
    name: 'synthetic.key', mimeType: 'application/octet-stream', buffer: Buffer.from(privateKey),
  });
  await app.getByLabel('Private key password').fill(password);
  await app.getByRole('button', { name: 'Verify and save' }).click();
  await expect(app.getByText('Choose a valid KSeF authentication certificate (.crt).')).toBeVisible();
  await expect(app.getByText(`Connected to DEMO · NIP ${nip}`)).toBeVisible();
  await app.getByRole('button', { name: 'Enable alerts' }).click();
  await expect(app.getByRole('status').filter({ hasText: /^Alerts enabled$/ })).toBeVisible();
  await app.getByRole('button', { name: 'Preview alert check' }).click();
  await expect(app.getByText('Preview found 0 new incoming invoices.')).toBeVisible();
  expect(calls).toEqual([origin + '/api/settings', origin + '/api/settings']);
  await expect.poll(() => certificatePosts).toEqual([{ url: origin + '/api/settings', matches: true }]);
  expect(bridgeMessages).toBeGreaterThan(0);
  expect(bridgeLeak).toBe(false);
});

test('opens the actual mock invoice as a widget with line items and XML action', async ({ inspector }) => {
  const result = await inspector.renderTool('ksef_get_invoice', { ksef_number: '1234567890-20261217-ABCDEF789013-92' });
  expect(result.source).toBe('server');
  const app = result.app();
  await expect(app.getByRole('heading', { name: 'WORKER-MOCK/001' })).toBeVisible();
  await expect(app.getByText('247.80 PLN', { exact: true })).toBeVisible();
  await expect(app.getByText('Mock Printer Toner', { exact: true })).toBeVisible();
  await expect(app.getByRole('button', { name: 'Download original XML' })).toBeVisible();
});

test('filters the invoice list, opens its detail and shows the notification journal', async ({ inspector }) => {
  const date = (delta: number) => new Date(Date.now() + delta * 86_400_000).toISOString().slice(0, 10);
  const app = (await inspector.renderTool('ksef_list_invoices', {
    direction: 'incoming', from_date: date(-1), to_date: date(1),
  })).app();
  await expect(app.getByRole('heading', { name: 'Invoices' })).toBeVisible();
  await app.getByLabel('Direction').selectOption('outgoing');
  await app.getByRole('button', { name: 'Filter' }).click();
  await expect(app.getByText('No invoices in this date range.')).toBeVisible();
  await app.getByLabel('Direction').selectOption('incoming');
  await app.getByRole('button', { name: 'Filter' }).click();
  await app.getByRole('button', { name: 'WORKER-MOCK/001' }).click();
  await expect(app.getByRole('heading', { name: 'WORKER-MOCK/001' })).toBeVisible();
  await app.getByRole('button', { name: 'Back to results' }).click();
  await expect(app.getByRole('heading', { name: 'Invoices' })).toBeVisible();

  const history = (await inspector.renderTool('ksef_open_history', {})).app();
  await expect(history.getByRole('heading', { name: 'Notification history' })).toBeVisible();
  await expect(history.getByText('No confirmed notifications yet.')).toBeVisible();
});

test('follows the host locale and applies the saved language in a separate invoice widget', async ({ inspector }) => {
  const settings = (await inspector.renderTool('ksef_open_setup', {}, { locale: 'pl-PL' })).app();
  await expect(settings.getByRole('heading', { name: 'Ustawienia KSeF Connector' })).toBeVisible();
  await expect(settings.getByLabel('Język')).toHaveValue('auto');
  await settings.getByLabel('Kod dostępu właściciela Workera').fill(ownerCode);
  await settings.getByLabel('Język').selectOption('ru');
  await settings.getByRole('button', { name: 'Zapisz język' }).click();
  await expect(settings.getByText('Язык сохранён.')).toBeVisible();

  const invoice = (await inspector.renderTool('ksef_get_invoice', {
    ksef_number: '1234567890-20261217-ABCDEF789013-92',
  }, { locale: 'en-US' })).app();
  await expect(invoice.getByText('Позиции фактуры', { exact: true })).toBeVisible();
  await expect(invoice.getByText('Mock Printer Toner', { exact: true })).toBeVisible();

  const reopened = (await inspector.renderTool('ksef_open_setup', {}, { locale: 'uk-UA' })).app();
  await expect(reopened.getByLabel('Язык')).toHaveValue('ru');
  await reopened.getByLabel('Код доступа владельца Worker').fill(ownerCode);
  await reopened.getByLabel('Язык').selectOption('auto');
  await reopened.getByRole('button', { name: 'Сохранить язык' }).click();
  await expect(reopened.getByRole('heading', { name: 'Налаштування KSeF Connector' })).toBeVisible();
  await expect(reopened.getByText('Мову збережено.')).toBeVisible();
});

declare global {
  interface Window {
    auditWorkerBridge(serialized: string): Promise<void>;
    auditWorkerCertificate(url: string, matches: boolean): Promise<void>;
  }
}
