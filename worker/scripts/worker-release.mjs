import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'ksef-release-'));
const release = join(root, 'release');
const asset = 'ksef-worker.json';

try {
  const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const config = JSON.parse(readFileSync(join(root, 'wrangler.jsonc'), 'utf8'));
  const wizard = process.env.KSEF_WIZARD_ORIGIN?.trim();
  if (wizard && !/^https:\/\/[a-z0-9.-]+$/.test(wizard)) throw new Error('KSEF_WIZARD_ORIGIN must be an https origin without a path.');
  const licenseKey = process.env.KSEF_LICENSE_PUBLIC_KEY?.trim();
  if (licenseKey && !/^[A-Za-z0-9+/]{59}=$/.test(licenseKey)) throw new Error('KSEF_LICENSE_PUBLIC_KEY must be the base64 Ed25519 public key.');
  const define = [
    ...(wizard ? ['--define', `KSEF_WIZARD_ORIGIN:${JSON.stringify(wizard)}`] : []),
    ...(licenseKey ? ['--define', `KSEF_LICENSE_PUBLIC_KEY:${JSON.stringify(licenseKey)}`] : []),
  ];
  execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'deploy', '--dry-run', '--outdir', out, ...define], {
    cwd: root, env: { ...process.env, WRANGLER_SEND_METRICS: 'false' }, stdio: 'inherit',
  });
  const names = readdirSync(out).filter(name => /\.(js|html)$/.test(name)).sort();
  if (!names.includes('index.js')) throw new Error('Wrangler did not produce the Worker entry point.');
  const migrationsDir = join(root, 'migrations');
  const migrations = readdirSync(migrationsDir).filter(name => name.endsWith('.sql')).sort()
    .map(name => ({ name, sql: readFileSync(join(migrationsDir, name), 'utf8') }));
  if (!migrations.length) throw new Error('D1 migrations are missing.');
  const payload = JSON.stringify({
    version,
    compatibilityDate: config.compatibility_date,
    compatibilityFlags: config.compatibility_flags ?? [],
    main: 'index.js',
    modules: names.map(name => ({
      name, content: readFileSync(join(out, name), 'utf8'),
    })),
    migrations,
  });
  mkdirSync(release, { recursive: true });
  writeFileSync(join(release, asset), payload);
  const sha256 = createHash('sha256').update(payload).digest('hex');
  writeFileSync(join(release, asset + '.sha256'), `${sha256}  ${asset}\n`);
  console.log(`Packaged KSeF Worker ${version} in ${release}`);
} finally {
  rmSync(out, { recursive: true, force: true });
}
