import { expect, test } from 'sunpeak/test';

test('renders a demo invoice with the gross amount and due date', async ({ inspector }) => {
  const result = await inspector.renderTool('invoice-example', undefined, { theme: 'dark' });
  const app = result.app();
  await expect(app.getByRole('heading', { name: 'DEMO/2026/002' })).toBeVisible();
  await expect(app.getByText('247.80 PLN', { exact: true })).toBeVisible();
  await expect(app.getByText('2026-12-31', { exact: true })).toBeVisible();
});

test('previews two Polish demo invoices with clean corners in dark mode', async ({ inspector }) => {
  const app = (await inspector.renderTool('invoices-example', undefined, { theme: 'dark', locale: 'pl-PL' })).app();
  await expect(app.getByRole('heading', { name: 'Faktury' })).toBeVisible();
  await expect(app.locator('html')).toHaveCSS('color-scheme', 'dark');
  await expect(app.locator('body')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(app.getByRole('listitem')).toHaveCount(2);
  await expect(app.getByText('Example Office Supply', { exact: false })).toBeVisible();
});

test('previews notification history with and without entries', async ({ inspector }) => {
  const app = (await inspector.renderTool('history-example')).app();
  await expect(app.getByRole('heading', { name: 'Notification history' })).toBeVisible();
  await expect(app.getByRole('listitem')).toHaveCount(2);
  await expect(app.getByText('2026-12-17 09:02 CET', { exact: false })).toBeVisible();

  const empty = (await inspector.renderTool('history-empty')).app();
  await expect(empty.getByText('No confirmed notifications yet.')).toBeVisible();
});
