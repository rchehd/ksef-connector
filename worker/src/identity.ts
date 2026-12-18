import { Buffer } from 'node:buffer';
import { createHash, createPrivateKey, createPublicKey, sign, X509Certificate } from 'node:crypto';
import { AppError } from './types';
import type { Credential } from './types';

type CertificateCredential = Extract<Credential, { method: 'certificate' }>;

const ds = 'http://www.w3.org/2000/09/xmldsig#';
const xades = 'http://uri.etsi.org/01903/v1.3.2#';
const exclusive = 'http://www.w3.org/2001/10/xml-exc-c14n#';
const digestAlgorithm = 'http://www.w3.org/2001/04/xmlenc#sha256';

function digest(value: string | Buffer) {
  return createHash('sha256').update(value).digest('base64');
}

function xmlText(value: string) {
  return value.replace(/[&<>\r]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '\r': '&#xD;',
  }[character] ?? character));
}

function pemOrDER(base64: string) {
  const data = Buffer.from(base64, 'base64');
  return data.subarray(0, 10).toString() === '-----BEGIN' ? { key: data, format: 'pem' as const } :
    { key: data, format: 'der' as const, type: 'pkcs8' as const };
}

export function readCertificate(base64: string) {
  try { return new X509Certificate(Buffer.from(base64, 'base64')); }
  catch { throw new AppError('invalid_certificate', 'Choose a valid KSeF authentication certificate (.crt).'); }
}

export function validateCertificateTime(certificate: X509Certificate) {
  const now = Date.now();
  if (Date.parse(certificate.validFrom) > now || Date.parse(certificate.validTo) <= now) {
    throw new AppError('certificate_expired', 'This certificate is expired or is not valid yet.');
  }
}

export function openIdentity(credential: CertificateCredential) {
  const certificate = readCertificate(credential.certificate);
  validateCertificateTime(certificate);
  const encoded = pemOrDER(credential.key);
  let key;
  try {
    if (encoded.format === 'pem' && !encoded.key.toString().startsWith('-----BEGIN ENCRYPTED PRIVATE KEY-----')) {
      throw new Error('Expected encrypted PKCS#8');
    }
    if (encoded.format === 'der') {
      try {
        const unprotectedKey = createPrivateKey(encoded);
        if (unprotectedKey) throw new AppError('unencrypted_key', 'Choose a password-protected PKCS#8 private key.');
      } catch (error) {
        if (error instanceof AppError) throw error;
      }
    }
    key = createPrivateKey({ ...encoded, passphrase: credential.password });
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('invalid_key', 'Cannot unlock the key. Choose an encrypted PKCS#8 key and check its password.');
  }
  if (key.asymmetricKeyType !== 'rsa' && key.asymmetricKeyType !== 'ec') {
    throw new AppError('unsupported_key', 'Choose a KSeF certificate with an RSA or EC key.');
  }
  const expected = certificate.publicKey.export({ format: 'der', type: 'spki' });
  const actual = createPublicKey(key).export({ format: 'der', type: 'spki' });
  if (!expected.equals(actual)) {
    throw new AppError('key_mismatch', 'The certificate and private key do not match.');
  }
  return { certificate, key };
}

function formatIssuer(certificate: X509Certificate) {
  const attributes = new Map(certificate.issuer.split('\n').map(attribute => {
    const equals = attribute.indexOf('=');
    return [attribute.slice(0, equals), attribute.slice(equals + 1)];
  }));
  return ['G', 'SN', 'SERIALNUMBER', 'CN', 'C']
    .map(name => `${name}=${attributes.get(name) ?? ''}`).join(', ');
}

export function signChallenge(identity: ReturnType<typeof openIdentity>, nip: string, challenge: string) {
  const { certificate, key } = identity;
  const signatureId = 'Signature';
  const propertiesId = 'SignedProperties';
  const signatureMethod = key.asymmetricKeyType === 'ec' ? 'ecdsa-sha256' : 'rsa-sha256';
  const open = '<AuthTokenRequest xmlns="http://ksef.mf.gov.pl/auth/token/2.0">';
  const body = `<Challenge>${xmlText(challenge)}</Challenge><ContextIdentifier><Nip>${nip}</Nip></ContextIdentifier>` +
    '<SubjectIdentifierType>certificateSubject</SubjectIdentifierType>';
  const close = '</AuthTokenRequest>';
  const properties = `<xades:SignedProperties xmlns:xades="${xades}" Id="${propertiesId}"><xades:SignedSignatureProperties>` +
    `<xades:SigningTime>${new Date().toISOString()}</xades:SigningTime><xades:SigningCertificate><xades:Cert>` +
    `<xades:CertDigest><ds:DigestMethod xmlns:ds="${ds}" Algorithm="${digestAlgorithm}"></ds:DigestMethod>` +
    `<ds:DigestValue xmlns:ds="${ds}">${digest(certificate.raw)}</ds:DigestValue></xades:CertDigest>` +
    `<xades:IssuerSerial><ds:X509IssuerName xmlns:ds="${ds}">${xmlText(formatIssuer(certificate))}</ds:X509IssuerName>` +
    `<ds:X509SerialNumber xmlns:ds="${ds}">${BigInt('0x' + certificate.serialNumber)}</ds:X509SerialNumber></xades:IssuerSerial>` +
    '</xades:Cert></xades:SigningCertificate></xades:SignedSignatureProperties></xades:SignedProperties>';
  const signedInfo = `<ds:SignedInfo xmlns:ds="${ds}"><ds:CanonicalizationMethod Algorithm="${exclusive}"></ds:CanonicalizationMethod>` +
    `<ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#${signatureMethod}"></ds:SignatureMethod>` +
    `<ds:Reference URI=""><ds:Transforms><ds:Transform Algorithm="${ds}enveloped-signature"></ds:Transform>` +
    `<ds:Transform Algorithm="${exclusive}"></ds:Transform></ds:Transforms><ds:DigestMethod Algorithm="${digestAlgorithm}"></ds:DigestMethod>` +
    `<ds:DigestValue>${digest(open + body + close)}</ds:DigestValue></ds:Reference>` +
    `<ds:Reference Type="http://uri.etsi.org/01903#SignedProperties" URI="#${propertiesId}"><ds:Transforms>` +
    `<ds:Transform Algorithm="${exclusive}"></ds:Transform></ds:Transforms><ds:DigestMethod Algorithm="${digestAlgorithm}"></ds:DigestMethod>` +
    `<ds:DigestValue>${digest(properties)}</ds:DigestValue></ds:Reference></ds:SignedInfo>`;
  const signature = sign('sha256', Buffer.from(signedInfo), key.asymmetricKeyType === 'ec' ? { key, dsaEncoding: 'ieee-p1363' } : key);
  return open + body + `<ds:Signature xmlns:ds="${ds}" Id="${signatureId}">${signedInfo}` +
    `<ds:SignatureValue>${signature.toString('base64')}</ds:SignatureValue><ds:KeyInfo><ds:X509Data>` +
    `<ds:X509Certificate>${certificate.raw.toString('base64')}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>` +
    `<ds:Object><xades:QualifyingProperties xmlns:xades="${xades}" Target="#${signatureId}">${properties}` +
    '</xades:QualifyingProperties></ds:Object></ds:Signature>' + close;
}
