import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../../worker/src/generated/', import.meta.url);
const bootstrap = readFileSync(new URL('./vendor/bootstrap/bootstrap.min.css', import.meta.url), 'utf8');
const theme = readFileSync(new URL('./keledones.css', import.meta.url), 'utf8');
const css = `${bootstrap}
${theme}
html, body { background-color: #fff; }
html { color-scheme: light; }
html:has(main[data-bs-theme="dark"]), html:has(main[data-bs-theme="dark"]) body { color-scheme: dark; background-color: #212529; }
`;
const hash = text => createHash('sha256').update(text).digest('base64');
mkdirSync(target, { recursive: true });

for (const name of ['worker-settings', 'invoice-preview', 'connect-setup']) {
  const source = new URL(`./dist/${name}/${name}.html`, import.meta.url);
  const html = readFileSync(source, 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script || !html.includes('</head>')) throw new Error(`Expected self-contained Sunpeak resource ${name}`);
  const csp = `default-src 'none'; script-src 'sha256-${hash(script)}'; style-src 'sha256-${hash(css)}'; img-src data:; connect-src __KSEF_WORKER_ORIGIN__; form-action 'none'; base-uri 'none'`;
  writeFileSync(new URL(`${name}.html`, target), html.replace('</head>',
    `<meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="ksef-worker-origin" content="__KSEF_WORKER_ORIGIN__"><style>${css}</style></head>`));
}
