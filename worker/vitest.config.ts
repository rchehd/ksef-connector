import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

const temporary = mkdtempSync(join(tmpdir(), 'ksef-worker-test-'));
const certificatePath = join(temporary, 'mock.crt');
const keyPath = join(temporary, 'mock.key');
let certificate: string;
let privateKey: string;
try {
  execFileSync('openssl', ['req', '-new', '-x509', '-newkey', 'rsa:2048', '-passout', 'pass:synthetic-password',
    '-keyout', keyPath, '-out', certificatePath, '-days', '2', '-subj', '/C=PL/CN=KSeF synthetic fixture'],
  { stdio: 'ignore' });
  certificate = readFileSync(certificatePath, 'utf8');
  privateKey = readFileSync(keyPath, 'utf8');
} finally { rmSync(temporary, { recursive: true, force: true }); }

export default defineConfig({
  plugins: [cloudflareTest({
    wrangler: { configPath: './wrangler.jsonc' },
    miniflare: {
      bindings: {
        OWNER_KEY: 'synthetic-owner-key-for-local-test-only',
        MCP_API_KEY: 'synthetic-mcp-client-key-for-local-test-only',
        CREDENTIAL_KEY: 'c1'.repeat(32),
        KSEF_MOCK_URL: 'http://127.0.0.1:41230/v2/',
        KSEF_TEST_CERTIFICATE: certificate,
        KSEF_TEST_PRIVATE_KEY: privateKey,
        TEST_MIGRATIONS: await readD1Migrations('./migrations'),
      },
    },
  })],
  test: { testTimeout: 15_000 },
});
