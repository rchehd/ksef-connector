import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout } from 'node:timers/promises';

const worker = fileURLToPath(new URL('../', import.meta.url));
const widgets = fileURLToPath(new URL('../../widgets/sunpeak/', import.meta.url));
const wrangler = join(worker, 'node_modules/wrangler/bin/wrangler.js');
const storage = mkdtempSync(join(tmpdir(), 'ksef-worker-widget-'));
const variables = { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_LOG_PATH: join(storage, 'wrangler.log') };
const ownerCode = 'ksef-worker-local-preview-owner-code-only';
const mcpCode = 'ksef-worker-local-preview-mcp-code-only';
const children = [];

async function localPort() {
  const reservation = createServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const { port } = reservation.address();
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  return port;
}

async function ready(server, url) {
  for (let attempt = 0; attempt < 80; attempt++) {
    if (server.exitCode !== null || server.signalCode !== null) throw new Error(`The mock server exited while starting ${url}`);
    try { if ((await fetch(url)).ok) return; }
    catch {}
    await setTimeout(250);
  }
  throw new Error(`The mock server did not start at ${url}`);
}

function runTests(workerURL) {
  const playwright = join(widgets, 'node_modules/@playwright/test/cli.js');
  for (const [suite, simulations] of [['worker', '0'], ['simulations', '1']]) {
    const tests = spawnSync(process.execPath, [playwright, 'test', '--reporter=line', '--output', `test-results/${suite}`], {
      cwd: widgets,
      env: { ...process.env, KSEF_WIDGET_MOCK_MCP: workerURL + '/mcp', KSEF_WIDGET_SIMULATIONS: simulations },
      stdio: 'inherit',
    });
    process.exitCode = tests.status ?? 1;
    if (process.exitCode !== 0) break;
  }
}

async function preview(workerURL) {
  const credentials = new FormData();
  for (const [field, value] of Object.entries({
    environment: 'demo', nip: '1234567890', method: 'token', token: 'ksef-dot-synthetic-only',
  })) credentials.set(field, value);
  const connection = await fetch(workerURL + '/api/settings', {
    method: 'POST', headers: { Authorization: 'Bearer ' + ownerCode, 'Accept-Language': 'pl-PL' },
    body: credentials,
  });
  if (!connection.ok) throw new Error('The fictional KSeF connection could not be initialized.');

  const port = await localPort();
  const sandboxPort = await localPort();
  const url = `http://127.0.0.1:${port}/`;
  const inspector = spawn(process.execPath, [join(widgets, 'node_modules/sunpeak/bin/sunpeak.js'), 'inspect',
    '--server', workerURL + '/mcp', '--header', 'Authorization: Bearer ' + mcpCode,
    '--port', String(port), '--simulations', join(widgets, 'tests/simulations'),
  ], {
    cwd: widgets, env: { ...variables, SUNPEAK_HOST: '127.0.0.1', SUNPEAK_SANDBOX_PORT: String(sandboxPort) }, stdio: 'inherit',
  });
  children.push(inspector);
  await ready(inspector, url + 'health');
  const options = { autoRun: 'true', host: 'chatgpt', locale: 'pl-PL' };
  console.log('Settings: ' + url + '?' + new URLSearchParams({ ...options, simulation: 'ksef_open_setup' }));
  console.log('Demo invoice: ' + url + '?' + new URLSearchParams({ ...options, simulation: 'invoice-example' }));
  console.log('Demo settings: ' + url + '?' + new URLSearchParams({ ...options, simulation: 'settings-example' }));
  console.log('Mock owner access code: ' + ownerCode);
  await new Promise(resolve => {
    process.once('SIGINT', resolve);
    process.once('SIGTERM', resolve);
    inspector.once('exit', resolve);
  });
}

try {
  const mockPort = await localPort();
  const workerPort = await localPort();
  const mockURL = `http://127.0.0.1:${mockPort}`;
  const workerURL = `http://127.0.0.1:${workerPort}`;
  const d1 = join(storage, 'd1');
  const mock = spawn(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'mock-server.mjs'), String(mockPort)], { stdio: 'inherit' });
  children.push(mock);
  await ready(mock, mockURL + '/health');
  const migrate = spawnSync(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', d1],
    { cwd: worker, env: variables, stdio: ['ignore', 'inherit', 'inherit'] });
  if (migrate.status !== 0) throw new Error('The local mock database could not be initialized.');
  const app = spawn(process.execPath, [wrangler, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(workerPort),
    '--persist-to', d1, '--var', 'KSEF_MOCK_URL:' + mockURL + '/v2/',
    '--var', 'OWNER_KEY:' + ownerCode,
    '--var', 'MCP_API_KEY:' + mcpCode,
    '--var', 'CREDENTIAL_KEY:' + randomBytes(32).toString('hex')],
  { cwd: worker, env: variables, stdio: ['ignore', 'inherit', 'inherit'] });
  children.push(app);
  await ready(app, workerURL + '/');
  if (process.argv.includes('--preview')) await preview(workerURL);
  else runTests(workerURL);
} finally {
  await Promise.all(children.map(child => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    return new Promise(resolve => {
      child.once('exit', resolve);
      child.kill();
    });
  }));
  rmSync(storage, { recursive: true, force: true });
}
