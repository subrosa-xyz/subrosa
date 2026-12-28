// Robinhood Chain mainnet over public JSON-RPC, with failover. Read only.
export const CHAIN = {
  id: 4663, hex: '0x1237', name: 'Robinhood Chain',
  rpcs: ['https://robinhood-rpc.publicnode.com', 'https://robinhood.drpc.org', 'https://robinhood.daybreak-rpc.network', 'https://rpc.mainnet.chain.robinhood.com'],
  explorer: 'https://robinhoodchain.blockscout.com'
}
// The one public endpoint that answers log queries over a wide range. It refuses parallel calls.
export const WIDE = { url: 'https://robinhood.daybreak-rpc.network', range: 2000 }
export const ADDR = {
  announcer: '0x55649E01B5Df198D18D95b5cc5051630cfD45564',
  registry: '0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538',
  multicall: '0xcA11bde05977b3631167028862bE2a173976CA11'
}
const KEY = 'subrosa.rpc'
export const customRpc = () => { try { return localStorage.getItem(KEY) || '' } catch { return '' } }
export const setCustomRpc = (u) => { try { u ? localStorage.setItem(KEY, u) : localStorage.removeItem(KEY) } catch {} }

let good = 0, id = 0
export async function ask(url, method, params = [], ms = 12000) {
  const r = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }), signal: AbortSignal.timeout(ms)
  })
  const j = await r.json().catch(() => { throw new Error(`Endpoint did not answer (${r.status})`) })
  if (j.error) throw Object.assign(new Error(j.error.message || 'RPC error'), { code: j.error.code, data: j.error.data })
  return j.result
}
export async function rpc(method, params = []) {
  const own = customRpc(), list = own ? [own] : CHAIN.rpcs
  let last
  for (let i = 0; i < list.length; i++) {
    const k = own ? 0 : (good + i) % list.length
    try {
      const v = await ask(list[k], method, params)
      if (!own) good = k
      return v
    } catch (e) {
      last = e
      // a real answer from the chain, not a bad endpoint: do not ask the next one
      if (e.code === 3 || /revert|insufficient funds|nonce too low|already known/i.test(e.message)) throw e
    }
  }
  throw last
}
/** A receipt from any endpoint that has it: public ones differ in how far back they keep them. */
export async function receipt(hash, everywhere = true) {
  let r = await rpc('eth_getTransactionReceipt', [hash])
  if (!r && everywhere && !customRpc()) for (const u of CHAIN.rpcs) { r = await ask(u, 'eth_getTransactionReceipt', [hash]).catch(() => null); if (r) break }
  return r
}
export const toHex = (n) => '0x' + BigInt(n).toString(16)
export const num = (h) => Number(BigInt(h))
export const fmt = (n) => Number(n).toLocaleString('en-US')
export const utc = (ts) => new Date(ts * 1000).toISOString().slice(11, 19)
export const short = (h, a = 10, b = 8) => h.slice(0, a) + '…' + h.slice(-b)

const tidy = (b) => ({
  n: num(b.number), hash: b.hash, parent: b.parentHash, ts: num(b.timestamp), txs: b.transactions.length, tx: b.transactions,
  gas: num(b.gasUsed), size: num(b.size), fee: num(b.baseFeePerGas || '0x0'), l1: b.l1BlockNumber ? num(b.l1BlockNumber) : 0
})
export async function block(at) {
  const b = await rpc('eth_getBlockByNumber', [typeof at === 'number' ? toHex(at) : at, false])
  return b && tidy(b)
}
export async function blockByHash(h) { const b = await rpc('eth_getBlockByHash', [h, false]); return b && tidy(b) }

/** Polls the newest blocks; between polls the height keeps counting at the measured block time. */
export function live(onData, onTick, { count = 4, every = 5000 } = {}) {
  let head = null, pace = 0.12, at = 0, recent = [], busy = false
  const pull = async () => {
    if (busy || document.hidden) return
    busy = true
    try {
      const tip = await block('latest')
      const rest = await Promise.all(Array.from({ length: count - 1 }, (_, i) => block(tip.n - i - 1).catch(() => null)))
      if (!head) { const old = await block(tip.n - 1000).catch(() => null); if (old) pace = Math.max(0.02, (tip.ts - old.ts) / 1000) }
      head = tip; at = performance.now(); recent = [tip, ...rest.filter(Boolean)]
      onData?.({ ok: true, head, recent, pace })
    } catch { onData?.({ ok: false, head, recent, pace }) } finally { busy = false }
  }
  setInterval(pull, every)
  setInterval(() => {
    if (!head || document.hidden) return
    const most = every / 1000 / pace
    onTick?.(head.n + Math.floor(Math.min((performance.now() - at) / 1000 / pace, most)))
  }, 240)
  document.addEventListener('visibilitychange', pull)
  pull()
}
