// What a Subrosa payment is on chain: building it, reading it back, and emptying a one-time address.
import { encodeFunctionData, decodeFunctionResult, decodeEventLog, encodeEventTopics, parseAbi, isAddress, getAddress } from 'viem'
import { privateKeyToAccount } from 'viem/accounts'
import { rpc, ask, num, customRpc, toHex, ADDR, CHAIN, WIDE } from './net.js'
import { makeStealth, isMine, stealthKey, metaBytes, parseMeta } from './stealth.js'

export const ABI = parseAbi([
  'event Announcement(uint256 indexed schemeId, address indexed stealthAddress, address indexed caller, bytes ephemeralPubKey, bytes metadata)',
  'function announce(uint256 schemeId, address stealthAddress, bytes ephemeralPubKey, bytes metadata)',
  'function registerKeys(uint256 schemeId, bytes stealthMetaAddress)',
  'function stealthMetaAddressOf(address registrant, uint256 schemeId) view returns (bytes)',
  'struct Call3Value { address target; bool allowFailure; uint256 value; bytes callData; }',
  'struct Result { bool success; bytes returnData; }',
  'function aggregate3Value(Call3Value[] calls) payable returns (Result[] returnData)'
])
const enc = (functionName, args) => encodeFunctionData({ abi: ABI, functionName, args })

/** A quiet address as given, or the one a wallet address has linked in the registry. */
export async function resolveRecipient(input) {
  const s = input.trim()
  if (!isAddress(s, { strict: false })) { parseMeta(s); return s }
  if (!isAddress(s)) throw new Error('That wallet address has a typing mistake: its checksum does not match.')
  const out = await rpc('eth_call', [{ to: ADDR.registry, data: enc('stealthMetaAddressOf', [getAddress(s), 1n]) }, 'latest'])
  const meta = decodeFunctionResult({ abi: ABI, functionName: 'stealthMetaAddressOf', data: out })
  if (!meta || meta === '0x') throw new Error('This wallet has not linked a quiet address yet. Ask them for the one that starts with st:')
  parseMeta(meta)
  return meta
}
export const registerTx = (from, meta) => ({ from, to: ADDR.registry, data: enc('registerKeys', [1n, metaBytes(meta)]) })

/** One transaction, two calls through Multicall3: pay the one-time address, then announce it. Both or neither. */
export function buildPayment(from, meta, wei) {
  const pay = makeStealth(meta)
  // metadata as ERC-5564 recommends for the native token: tag, 0xeeeeeeee, the 0xEeee… placeholder, amount
  const metadata = pay.viewTag + 'ee'.repeat(4) + 'ee'.repeat(20) + wei.toString(16).padStart(64, '0')
  const data = enc('aggregate3Value', [[
    { target: pay.address, allowFailure: false, value: wei, callData: '0x' },
    { target: ADDR.announcer, allowFailure: false, value: 0n, callData: enc('announce', [1n, pay.address, pay.ephemeralPub, metadata]) }
  ]])
  return { pay, tx: { from, to: ADDR.multicall, value: toHex(wei), data } }
}

const TOPICS = encodeEventTopics({ abi: ABI, eventName: 'Announcement', args: { schemeId: 1n } })
function readLog(log) {
  if (log.address.toLowerCase() !== ADDR.announcer.toLowerCase()) return null
  try {
    const { args } = decodeEventLog({ abi: ABI, data: log.data, topics: log.topics })
    if (args.schemeId !== 1n) return null
    return { address: args.stealthAddress, ephemeralPub: args.ephemeralPubKey, viewTag: args.metadata.length >= 4 ? args.metadata.slice(0, 4) : '', tx: log.transactionHash, block: Number(BigInt(log.blockNumber)) }
  } catch { return null }
}
export async function announcementsIn(hash) {
  const r = await rpc('eth_getTransactionReceipt', [hash])
  if (!r) return null
  return r.logs.map(readLog).filter(Boolean)
}
export async function announcementsBetween(from, to, url) {
  const q = [{ address: ADDR.announcer, topics: TOPICS, fromBlock: toHex(from), toBlock: toHex(to) }]
  const logs = await (url ? ask(url, 'eth_getLogs', q) : rpc('eth_getLogs', q))
  return logs.map(readLog).filter(Boolean)
}
/**
 * Reads announcements from the newest block backwards. Public endpoints: about 12 hours through WIDE, or a
 * short stretch elsewhere if it is down. Your own endpoint: up to 5 million blocks.
 * onStep(list, share) runs after each range. Resolves to { seen, oldest, full }.
 */
export async function searchBack(onStep, stopped = () => false) {
  const own = !!customRpc()
  let wide = !own, want = own ? 5_000_000 : 400_000, step = own ? 100_000 : WIDE.range, seen = 0, tries = 0, tip
  // ask the endpoint that will be searched for its own newest block, so a slower one cannot skip the latest payments
  if (wide) { try { tip = num(await ask(WIDE.url, 'eth_blockNumber')) } catch { wide = false } }
  if (!own && !wide) { want = 1000; step = 90 }
  tip ??= num(await rpc('eth_blockNumber'))
  let end = tip
  while (seen < want && end >= 0 && !stopped()) {
    const from = Math.max(0, end - step + 1)
    let got
    try { got = await announcementsBetween(from, end, wide ? WIDE.url : '') } catch (x) {
      const busy = /rate.?limit|too many requests|429/i.test(x.message)
      if (tries < (busy ? 6 : 2)) { await new Promise((f) => setTimeout(f, 500 * 2 ** tries++)); continue }
      tries = 0
      if (wide) { wide = false; want = Math.min(want, seen + 1000); step = 90; continue }
      if (own && !busy && step > 100) { step = Math.max(90, Math.floor(step / 5)); continue }
      if (seen) break
      throw x
    }
    tries = 0; seen += end - from + 1; end = from - 1
    onStep(got, Math.min(1, seen / want))
  }
  return { seen, oldest: end + 1, full: seen >= (own ? 5_000_000 : 400_000) || end < 0 }
}
export const mine = (list, keys) => list.filter((a) => isMine(a, keys.viewKey, keys.spendPub))
export const balance = async (a) => BigInt(await rpc('eth_getBalance', [a, 'latest']))

/** Signs a transfer of everything a one-time address holds, less the fee. The key never leaves this page. */
export async function sweep(found, keys, to) {
  if (!isAddress(to)) throw new Error('Enter a valid destination address.')
  const account = privateKeyToAccount(stealthKey(found.ephemeralPub, keys.viewKey, keys.spendKey))
  if (account.address.toLowerCase() !== found.address.toLowerCase()) throw new Error('These keys do not open this address.')
  const [bal, nonce, gasPrice] = await Promise.all([balance(account.address), rpc('eth_getTransactionCount', [account.address, 'pending']), rpc('eth_gasPrice', [])])
  if (bal === 0n) throw new Error('This address is already empty.')
  const est = BigInt(await rpc('eth_estimateGas', [{ from: account.address, to: getAddress(to), value: '0x1' }]))
  const gas = (est * 12n) / 10n, maxFeePerGas = (BigInt(gasPrice) * 13n) / 10n, value = bal - gas * maxFeePerGas
  if (value <= 0n) throw new Error('What is left here is less than the network fee to move it.')
  const raw = await account.signTransaction({ type: 'eip1559', chainId: CHAIN.id, nonce: Number(BigInt(nonce)), to: getAddress(to), value, gas, maxFeePerGas, maxPriorityFeePerGas: 0n })
  return { value, fee: gas * maxFeePerGas, raw, send: () => rpc('eth_sendRawTransaction', [raw]) }
}
export async function waitFor(hash, tries = 40) {
  for (let i = 0; i < tries; i++) {
    const r = await rpc('eth_getTransactionReceipt', [hash]).catch(() => null)
    if (r) { if (r.status !== '0x1') throw new Error('The network rejected this transaction. Nothing was paid except the fee.'); return r }
    await new Promise((f) => setTimeout(f, 1200))
  }
  return null
}
