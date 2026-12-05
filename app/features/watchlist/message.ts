import { getBase58Decoder } from '@solana/kit'

/**
 * The text the wallet signs to save or load a watchlist. It must match server/launch_alerts/watchlist.py byte for byte.
 * Plain text on purpose: the user reads exactly what they sign. It is not a transaction and moves no money.
 */
export function buildWatchlistMessage(
  action: 'save' | 'load',
  wallet: string,
  tokens: string[],
  at: Date = new Date(),
): string {
  const issued = at.toISOString().replace(/\.\d{3}Z$/, 'Z')
  const lines = [`Launch Alerts: ${action} my watchlist`, `Wallet: ${wallet}`]
  if (action === 'save') lines.push(`Tokens: ${tokens.join(',')}`)
  lines.push(`Issued: ${issued}`)
  return lines.join('\n')
}

/**
 * Mobile Wallet Adapter returns a "signed payload". Depending on the wallet it is the message with the 64-byte ed25519
 * signature appended, or the signature alone. Either way the signature is the last 64 bytes.
 */
export function signatureFromSignedPayload(signed: Uint8Array, message: Uint8Array): Uint8Array {
  if (signed.length === 64) return signed
  if (signed.length === message.length + 64) return signed.slice(message.length)
  throw new Error(`Unexpected signed payload length ${signed.length}`)
}

export function toBase58(bytes: Uint8Array): string {
  return getBase58Decoder().decode(bytes)
}
