export const licenseProduct = 'ksef';
export const licenseKeyPattern = /^ksef_[A-Za-z0-9_-]{22}$/;
export const accountPattern = /^[a-f0-9]{32}$/;
export type LicenseReason = 'invalid_input' | 'unknown' | 'wrong_product' | 'revoked' | 'expired' | 'wrong_account' | 'unavailable';
export type LicenseCheck =
  { valid: true; kind: 'demo' | 'paid'; expiresAt: string } |
  { valid: false; reason: LicenseReason };
export type DemoResult = { key: string; expiresAt: string } | { error: 'demo_used' | 'unknown_product' | 'invalid_input' | 'unavailable' };
export interface LicenseRPC {
  check(product: string, key: string, account: string): Promise<LicenseCheck>;
  account(product: string, account: string): Promise<LicenseCheck>;
  demo(product: string, account: string): Promise<DemoResult>;
}
