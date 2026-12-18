import { execFileSync } from 'node:child_process';
import { constants, createPrivateKey, privateDecrypt, X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'ksef-widget-synthetic-'));
const certFile = join(directory, 'synthetic.crt');
const keyFile = join(directory, 'synthetic.key');
let certificate, key;
try {
  execFileSync('openssl', ['req', '-new', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2',
    '-out', certFile, '-keyout', keyFile, '-subj', '/C=PL/CN=KSeF browser mock'], { stdio: 'ignore' });
  certificate = new X509Certificate(readFileSync(certFile));
  key = createPrivateKey(readFileSync(keyFile));
} finally { rmSync(directory, { recursive: true, force: true }); }

const arrival = new Date().toISOString();
const invoice = {
  ksefNumber: '1234567890-20261217-ABCDEF789013-92',
  invoiceNumber: 'WORKER-MOCK/001',
  issueDate: arrival.slice(0, 10),
  permanentStorageDate: arrival,
  seller: { name: 'Mock Office' },
  grossAmount: 247.8,
  currency: 'PLN',
};
const reference = '12345678-1234-1234-1234-123456789012';
const timestamp = 1797500000000;
const token = value => ({ token: value, validUntil: new Date(Date.now() + 3_600_000).toISOString() });

createServer(async (request, response) => {
  const json = (body, status = 200) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(body));
  const auth = request.headers.authorization;
  const path = new URL(request.url, 'http://127.0.0.1').pathname;
  let raw = '';
  for await (const chunk of request) {
    raw += chunk.toString();
    if (raw.length > 32_768) return json({}, 413);
  }
  try {
    switch (`${request.method} ${path}`) {
      case 'GET /health': return json({ synthetic: true });
      case 'POST /v2/auth/challenge': return json({ challenge: 'mock-challenge', timestampMs: timestamp });
      case 'GET /v2/security/public-key-certificates':
        return json([{
          certificate: certificate.raw.toString('base64'), publicKeyId: 'mock-key', usage: ['KsefTokenEncryption'],
          validFrom: new Date(Date.now() - 3_600_000).toISOString(), validTo: token('').validUntil,
        }]);
      case 'POST /v2/auth/ksef-token': {
        const body = JSON.parse(raw);
        const value = privateDecrypt({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' },
          Buffer.from(body.encryptedToken, 'base64')).toString();
        if (value !== `ksef-dot-synthetic-only|${timestamp}` || body.contextIdentifier?.value !== '1234567890') return json({}, 403);
        return json({ referenceNumber: reference, authenticationToken: token('mock-auth') });
      }
      case `GET /v2/auth/rev2/${reference}`: return auth === 'Bearer mock-auth' ? json({ status: { code: 200 } }) : json({}, 403);
      case 'POST /v2/auth/token/redeem': return auth === 'Bearer mock-auth' ? json({ accessToken: token('mock-access') }) : json({}, 403);
      case 'POST /v2/invoices/query/metadata': {
        if (auth !== 'Bearer mock-access') return json({}, 403);
        const { dateRange, subjectType } = JSON.parse(raw);
        const inRange = subjectType === 'Subject2' && Date.parse(dateRange.from) <= Date.parse(arrival) &&
          Date.parse(arrival) <= Date.parse(dateRange.to);
        return json({ invoices: inRange ? [invoice] : [], hasMore: false, isTruncated: false, permanentStorageHwmDate: new Date().toISOString() });
      }
      case `GET /v2/invoices/ksef/${invoice.ksefNumber}`:
        if (auth !== 'Bearer mock-access') return json({}, 403);
        return response.writeHead(200, { 'Content-Type': 'application/xml' }).end(
          `<Faktura><Podmiot1><DaneIdentyfikacyjne><Nazwa>Mock Office</Nazwa></DaneIdentyfikacyjne></Podmiot1>` +
          `<Fa><P_1>${invoice.issueDate}</P_1><P_2>${invoice.invoiceNumber}</P_2><KodWaluty>PLN</KodWaluty><P_15>247.80</P_15>` +
          '<FaWiersz><P_7>Mock Printer Toner</P_7><P_8B>2</P_8B><P_12>23</P_12></FaWiersz></Fa></Faktura>',
        );
      default: return json({}, 404);
    }
  } catch { return json({}, 400); }
}).listen(Number(process.argv[2] ?? 42177), '127.0.0.1');
