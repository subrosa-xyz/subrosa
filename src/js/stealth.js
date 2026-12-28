// Stealth addresses, ERC-5564 scheme 1 (secp256k1 with view tags). Pure functions, no network, no storage.
import { secp256k1 } from '@noble/curves/secp256k1.js'
import { keccak_256 } from '@noble/hashes/sha3.js'
import { bytesToHex, hexToBytes, concatBytes, utf8ToBytes } from '@noble/hashes/utils.js'

const { Point } = secp256k1
const N = Point.Fn.ORDER
export const CHAIN_SHORT = 'robinhoodchain'

export const hex = (b) => '0x' + bytesToHex(b)
export const bytes = (h) => hexToBytes(h.replace(/^0x/, ''))
const big = (b) => BigInt('0x' + bytesToHex(b))
const scalar = (n) => hexToBytes(n.toString(16).padStart(64, '0'))

/** A hash as a valid private key: 1..N-1, with negligible bias. */
const toScalar = (b) => scalar((big(b) % (N - 1n)) + 1n)

export function checksum(addrBytes) {
  const a = bytesToHex(addrBytes), h = bytesToHex(keccak_256(utf8ToBytes(a)))
  return '0x' + [...a].map((c, i) => (parseInt(h[i], 16) > 7 ? c.toUpperCase() : c)).join('')
}
export const pointToAddress = (p) => checksum(keccak_256(p.toBytes(false).slice(1)).slice(12))
export const privToAddress = (k) => pointToAddress(Point.fromBytes(secp256k1.getPublicKey(bytes(k), true)))

const pair = (spend, view) => {
  const spendPub = secp256k1.getPublicKey(spend, true), viewPub = secp256k1.getPublicKey(view, true)
  return {
    spendKey: hex(spend), viewKey: hex(view), spendPub: hex(spendPub), viewPub: hex(viewPub),
    meta: `st:${CHAIN_SHORT}:0x${bytesToHex(spendPub)}${bytesToHex(viewPub)}`
  }
}
export const randomKeys = () => pair(secp256k1.utils.randomSecretKey(), secp256k1.utils.randomSecretKey())

/** Both keys from one wallet signature, so the same wallet always gets the same keys back. */
export function keysFromSignature(sig) {
  const s = bytes(sig)
  if (s.length !== 65) throw new Error('This wallet returned a signature in a format that cannot be used to make keys. Use a standard (non smart contract) wallet.')
  const rs = s.slice(0, 64) // v differs between wallets (0/1 or 27/28), so it is left out
  return pair(
    toScalar(keccak_256(concatBytes(utf8ToBytes('subrosa/v1/spend'), rs))),
    toScalar(keccak_256(concatBytes(utf8ToBytes('subrosa/v1/view'), rs)))
  )
}

/** Accepts st:<chain>:0x… or bare hex; one key (33 bytes) serves as both, as the ERC allows. */
export function parseMeta(str) {
  const m = /^(?:st:[a-z0-9-]+:)?0x([0-9a-f]+)$/i.exec(String(str).trim())
  if (!m || (m[1].length !== 132 && m[1].length !== 66)) throw new Error('That is not a full quiet address or wallet address. Copy the whole address and paste it again.')
  const spendPub = m[1].slice(0, 66), viewPub = m[1].length === 132 ? m[1].slice(66) : spendPub
  for (const k of [spendPub, viewPub]) {
    try { Point.fromHex(k).assertValidity() } catch { throw new Error('That quiet address has a mistake in it. Ask for it again.') }
  }
  return { spendPub: '0x' + spendPub.toLowerCase(), viewPub: '0x' + viewPub.toLowerCase() }
}
export const metaBytes = (meta) => { const p = parseMeta(meta); return p.spendPub + p.viewPub.slice(2) }

const secretHash = (priv, pub) => keccak_256(secp256k1.getSharedSecret(bytes(priv), bytes(pub), true))
const tweak = (spendPub, h) => Point.fromHex(spendPub.slice(2)).add(Point.BASE.multiply(Point.Fn.fromBytes(h)))

/** Sender: a fresh one-time address for this recipient. */
export function makeStealth(meta, ephemeralPriv = hex(secp256k1.utils.randomSecretKey())) {
  const { spendPub, viewPub } = parseMeta(meta)
  const h = secretHash(ephemeralPriv, viewPub)
  return {
    address: pointToAddress(tweak(spendPub, h)),
    ephemeralPub: hex(secp256k1.getPublicKey(bytes(ephemeralPriv), true)),
    viewTag: hex(h.slice(0, 1))
  }
}

/** Recipient: is this announcement mine? Needs the viewing key only. */
export function isMine({ address, ephemeralPub, viewTag }, viewKey, spendPub) {
  let h
  try { h = secretHash(viewKey, ephemeralPub) } catch { return false } // anyone can announce garbage
  if (viewTag && hex(h.slice(0, 1)) !== viewTag.toLowerCase()) return false
  return pointToAddress(tweak(spendPub, h)).toLowerCase() === address.toLowerCase()
}

/** Recipient: the private key of a one-time address. Needs both keys. */
export function stealthKey(ephemeralPub, viewKey, spendKey) {
  const k = (big(bytes(spendKey)) + big(secretHash(viewKey, ephemeralPub))) % N
  return hex(scalar(k))
}
