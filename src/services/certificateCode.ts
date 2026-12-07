import { randomBytes } from 'node:crypto'

/** Format of every certificate code, e.g. EDL-A7F2-9C1B. */
export const CERTIFICATE_CODE_PATTERN = /^EDL-[0-9A-F]{4}-[0-9A-F]{4}$/

/** 32 bits from the operating system's secure random generator - not guessable from a name or date. */
export function generateCertificateCode(): string {
  const hex = randomBytes(4).toString('hex').toUpperCase()
  return `EDL-${hex.slice(0, 4)}-${hex.slice(4)}`
}
