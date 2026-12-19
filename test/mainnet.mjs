// Read only: simulates a whole payment against live Robinhood Chain state. Sends nothing.
import { parseEther, decodeFunctionResult } from 'viem'
import { rpc } from '../src/js/net.js'
import { randomKeys, isMine } from '../src/js/stealth.js'
import { buildPayment, ABI, sweep, resolveRecipient } from '../src/js/pay.js'
const me = randomKeys(), from = '0x00000000000000000000000000000000005ab105', wei = parseEther('0.25')
const { tx, pay } = buildPayment(from, me.meta, wei)
const rich = { [from]: { balance: '0x' + parseEther('1').toString(16) } }
const out = decodeFunctionResult({ abi: ABI, functionName: 'aggregate3Value', data: await rpc('eth_call', [tx, 'latest', rich]) })
console.log('both calls succeed:', out.every((r) => r.success), '| recipient finds it:', isMine(pay, me.viewKey, me.spendPub))
try {
  const sim = await rpc('eth_simulateV1', [{ blockStateCalls: [{ stateOverrides: rich, calls: [tx] }], traceTransfers: true }, 'latest'])
  const c = sim[0].calls[0]; console.log('simulated status', c.status, 'gas', Number(c.gasUsed), 'logs', c.logs.map((l) => [l.address, l.topics.length, l.topics.slice(0, 3).map((t) => t.slice(0, 12) + '…' + t.slice(-40))]), 'expected stealth', pay.address.toLowerCase())
} catch (e) { console.log('simulateV1:', e.message) }
try { await rpc('eth_call', [tx, 'latest']); console.log('BAD: unfunded call passed') } catch (e) { console.log('unfunded sender refused:', e.message.slice(0, 90)) }
await resolveRecipient('0x000000000000000000000000000000000000dEaD').catch((e) => console.log('unlinked wallet:', e.message))
await sweep({ address: pay.address, ephemeralPub: pay.ephemeralPub }, me, '0x000000000000000000000000000000000000dEaD').catch((e) => console.log('empty sweep:', e.message))
process.exit(0)
