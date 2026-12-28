import { $, $$ } from './ui.js'
import { CHAIN, rpc, ask, num, fmt, short, block, customRpc, setCustomRpc } from './net.js'
import { keysFromSignature } from './stealth.js'
import { resolveRecipient, registerTx, buildPayment, announcementsIn, searchBack, mine, balance, sweep, waitFor } from './pay.js'
import { parseEther, formatEther, recoverMessageAddress } from 'viem'

const MESSAGE = `Subrosa, version 1

Sign to make your payment keys. They are made from this signature and stay in your browser.

Only sign this on the Subrosa site. Anyone who has this signature can spend your quiet payments.

Network: Robinhood Chain (4663)`

const state = { provider: null, account: null, keys: null, viewer: null, draft: null }
const reader = () => state.viewer || state.keys // an accountant's viewing key, or your own keys
const eth = (wei) => { const s = formatEther(wei), [a, b = ''] = s.split('.'); if (wei > 0n && wei < 10n ** 10n) return '<0.00000001 ETH'; return (b ? a + '.' + b.slice(0, 8).replace(/0+$/, '') : a).replace(/\.$/, '') + ' ETH' }

/* ---------- messages ---------- */
function say(id, text, kind = '', hash = '') {
  const box = $(id); if (!box) return; box.replaceChildren(); if (!text) return
  const m = document.createElement('p'); m.className = 'msg ' + kind; m.textContent = text
  if (hash) { const a = document.createElement('a'); a.href = `${CHAIN.explorer}/tx/${hash}`; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'See the transaction'; m.append(' ', a) }
  box.append(m)
}
function why(e) {
  const t = `${e?.shortMessage || e?.message || e}`
  if (e?.code === 4001 || /user rejected|user denied/i.test(t)) return 'You cancelled it in your wallet.'
  if (/insufficient funds|exceeds.*balance|gas required exceeds/i.test(t)) return "You don't have enough ETH on Robinhood Chain for this amount plus gas."
  if (/failed to fetch|fetch failed|load failed|networkerror|network error|did not answer|timeout|timed out|aborted/i.test(t)) return "Couldn't reach the network. Wait a moment and try again."
  return t.slice(0, 220)
}
/** One run at a time, counted from the click itself: a double click must never ask the wallet twice. */
const once = (fn) => { let on = false; return async (e) => { e.preventDefault(); if (on) return; on = true; try { await fn(e, e.currentTarget) } finally { on = false } } }
async function busy(btn, label, fn) {
  const was = btn.textContent, had = document.activeElement === btn; btn.disabled = true; btn.textContent = label
  try { return await fn() } finally { btn.disabled = false; if (btn.textContent === label) btn.textContent = was; if (had && document.activeElement === document.body && btn.offsetParent) btn.focus({ preventScroll: true }) }
}

/* ---------- tabs ---------- */
const tabs = $$('[role=tab]')
function show(tab) {
  for (const t of tabs) { const on = t === tab; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $('#' + t.getAttribute('aria-controls')).hidden = !on }
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => show(t))
  t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; show(n); n.focus() } })
})
// Payment links look like /app/find/0x… and older ones used #find=0x…
const linked = location.pathname.split('/')[3] || new URLSearchParams(location.hash.slice(1)).get('find') || ''
if (/^0x[0-9a-f]{64}$/i.test(linked)) { $('#txh').value = linked; show($('#t-find')); if (location.hash) history.replaceState(null, '', '/app/find/' + linked); say('#mFind', 'Someone sent you this payment link. Connect your wallet and make your keys on the Receive tab, then come back here and choose Check this payment.') }

/* ---------- wallet ---------- */
const wallets = new Map()
function listWallets() {
  const box = $('#wPick'), had = box.contains(document.activeElement); box.replaceChildren(); if (had) queueMicrotask(() => $('button', box)?.focus({ preventScroll: true }))
  if (state.account) {
    const b = document.createElement('button'); b.className = 'btn line sm'; b.textContent = 'Disconnect here'; b.onclick = () => { state.off = true; setAccount(null) }; box.append(b); return
  }
  const list = wallets.size ? [...wallets.values()] : window.ethereum ? [{ info: { name: 'Browser wallet' }, provider: window.ethereum }] : []
  if (!list.length) { const p = document.createElement('p'); p.textContent = 'No wallet found in this browser. Install one that supports custom networks, or open this page in your wallet\'s own browser.'; box.append(p) }
  for (const w of list) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn pri sm'; b.textContent = `Connect ${w.info.name}`; b.onclick = () => connect(w.provider).catch((e) => say('#mWallet', why(e), 'bad')); box.append(b) }
}
addEventListener('eip6963:announceProvider', (e) => { wallets.set(e.detail.info.uuid, e.detail); listWallets() })
dispatchEvent(new Event('eip6963:requestProvider')); listWallets()

async function connect(provider) {
  say('#mWallet', '')
  const [a] = await provider.request({ method: 'eth_requestAccounts' })
  if (state.provider !== provider) provider.on?.('accountsChanged', (x) => { if (state.provider === provider && !state.off) setAccount(x[0] || null) })
  state.provider = provider; state.off = false; setAccount(a); await rightChain()
}
async function rightChain() {
  const p = state.provider
  if (num(await p.request({ method: 'eth_chainId' })) === CHAIN.id) return
  try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: CHAIN.hex }] }) } catch (e) {
    if (e.code !== 4902 && e.data?.originalError?.code !== 4902) throw e
    await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: CHAIN.hex, chainName: CHAIN.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [customRpc() || CHAIN.rpcs[0]], blockExplorerUrls: [CHAIN.explorer] }] })
  }
  if (num(await p.request({ method: 'eth_chainId' })) !== CHAIN.id) throw new Error('Switch your wallet to Robinhood Chain to continue.')
}
async function setAccount(a) {
  if (a !== state.account) { state.keys = null; state.draft = null; $('#found').replaceChildren(); for (const m of ['#mReceive', '#mSend', '#mFind']) say(m, ''); resetDraft(); showKeys() }
  state.account = a
  $('#wState').textContent = a ? 'Connected' : 'Not connected'; $('#wInfo').hidden = !a; listWallets()
  if (!a) return
  $('#wAddr').textContent = short(a, 8, 6); $('#wBal').textContent = '…'
  let t; try { t = eth(await balance(a)) } catch { t = 'Unavailable' }
  if (state.account === a) $('#wBal').textContent = t
}
async function need(where) {
  if (state.account) { await rightChain(); return true }
  say(where, 'Connect a wallet first.', 'bad'); $('#wPick button')?.focus(); return false
}

/* ---------- receive ---------- */
const toHexText = (s) => '0x' + [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('')
function showKeys() {
  const k = state.keys; $('#noKeys').hidden = !!k; $('#hasKeys').hidden = !k
  $('#meta').textContent = k ? k.meta : ''; $('#vk').textContent = ''; $('#vk').hidden = $('#copyVk').hidden = true; $('#showVk').hidden = false
}
async function makeKeys() {
  const account = state.account
  const sign = () => state.provider.request({ method: 'personal_sign', params: [toHexText(MESSAGE), account] })
  const a = await sign(), b = await sign()
  const ka = keysFromSignature(a), kb = keysFromSignature(b)
  if (ka.spendKey !== kb.spendKey) throw new Error("Your wallet gives a different signature each time, so you wouldn't be able to get back to your payments. Please use a different wallet to receive.")
  if ((await recoverMessageAddress({ message: MESSAGE, signature: a })).toLowerCase() !== account.toLowerCase()) throw new Error('This looks like a smart contract wallet. Its signatures can change, so you could lose access to your payments. Please use a normal wallet.')
  if (state.account !== account) throw new Error('The wallet account changed. Try again.')
  state.keys = ka; showKeys(); $('#hasKeys button').focus({ preventScroll: true }); if (state.viewer) useViewer(null)
  if ($('#txh').value) say('#mReceive', 'Your keys are ready. Open Find and withdraw, then choose Check this payment.', 'good')
}
$('#makeKeys').addEventListener('click', once(async (e, b) => {
  say('#mReceive', '')
  try { if (await need('#mReceive')) await busy(b, 'Sign twice in your wallet…', makeKeys) } catch (x) { say('#mReceive', why(x), 'bad') }
}))
$('#showVk').addEventListener('click', () => { $('#vk').textContent = state.keys.viewKey + state.keys.spendPub.slice(2); $('#vk').hidden = $('#copyVk').hidden = false; $('#showVk').hidden = true })
$('#register').addEventListener('click', once(async (e, b) => {
  try {
    if (!await need('#mReceive') || !state.keys) return
    await busy(b, 'Confirm in your wallet…', async () => {
      const h = await state.provider.request({ method: 'eth_sendTransaction', params: [registerTx(state.account, state.keys.meta)] })
      say('#mReceive', 'Sent. Waiting for the network.', '', h)
      const ok = await waitFor(h); say('#mReceive', ok ? 'Linked. People can now pay you using your wallet address.' : 'Not confirmed yet. Check it in the explorer.', ok ? 'good' : '', h)
    })
  } catch (x) { say('#mReceive', why(x), 'bad') }
}))

/* ---------- send ---------- */
let round = 0 // goes up whenever a draft is dropped, so a check that started before it can't bring one back
function resetDraft() {
  round++; state.draft = null; $('#preview').hidden = $('#cancel').hidden = true; $('#sendBtn').textContent = 'Review payment'
  $('#to').readOnly = $('#amount').readOnly = false
}
for (const id of ['#to', '#amount']) $(id).addEventListener('input', () => { if (state.draft) { resetDraft(); say('#mSend', '') } })
$('#cancel').addEventListener('click', () => { resetDraft(); say('#mSend', '') })
async function review() {
  const to = $('#to'), am = $('#amount'); to.readOnly = am.readOnly = true // what gets checked is what gets sent
  try { await check(state.account, to.value.trim(), am.value.trim()) } catch (e) { to.readOnly = am.readOnly = false; throw e }
}
async function check(from, to, typed) {
  const mine = round
  if (/^[1-9]\d{0,2}(,\d{3})+$/.test(typed)) throw new Error('Use a point for decimals, such as 0.01, and leave out thousands separators.')
  const a = typed.replace(',', '.')
  if (!/^\d*\.?\d{1,18}$/.test(a) || parseEther(a) <= 0n) throw new Error('Enter an amount in ETH, such as 0.01.')
  const wei = parseEther(a), meta = await resolveRecipient(to)
  const d = buildPayment(from, meta, wei)
  const [gas, price] = await Promise.all([rpc('eth_estimateGas', [d.tx]), rpc('eth_gasPrice', [])]) // also proves the payment would succeed
  if (state.account !== from || round !== mine) throw new Error('The wallet account changed. Review the payment again.')
  state.draft = { ...d, wei }
  $('#pTo').textContent = to; $('#pAmt').textContent = formatEther(wei) + ' ETH'; $('#pAddr').textContent = d.pay.address; $('#pFee').textContent = eth(BigInt(gas) * BigInt(price))
  $('#preview').hidden = $('#cancel').hidden = false
}
async function send() {
  const d = state.draft
  let h; $('#cancel').disabled = true // the wallet has it now: cancelling happens there
  try { h = await state.provider.request({ method: 'eth_sendTransaction', params: [{ ...d.tx, chainId: CHAIN.hex }] }) } finally { $('#cancel').disabled = false }
  resetDraft(); $('#sendForm').reset()
  say('#mSend', 'Sent. Waiting for the network.', '', h)
  const ok = await waitFor(h)
  say('#mSend', ok ? `Paid ${formatEther(d.wei)} ETH. Send the recipient this link so they can find it:` : 'Not confirmed yet. Check it in the explorer before you send again.', ok ? 'good' : '', h)
  const link = `${location.origin}/app/find/${h}`, v = document.createElement('div'), b = document.createElement('button')
  v.className = 'val'; v.textContent = link; v.style.margin = '12px 0'; b.type = 'button'; b.className = 'btn line sm'; b.dataset.copy = link; b.textContent = 'Copy link'
  $('#mSend').append(v, b); setAccount(state.account)
}
$('#sendForm').addEventListener('submit', once(async () => {
  const draft = state.draft, first = !draft; say('#mSend', '')
  try {
    if (!await need('#mSend')) return
    if (state.draft !== draft) return say('#mSend', 'Something changed. Review the payment again.', 'bad')
    await busy($('#sendBtn'), first ? 'Checking…' : 'Confirm in your wallet…', first ? review : send)
    if (first && state.draft) { $('#sendBtn').textContent = 'Send payment'; say('#mSend', `Ready to send ${formatEther(state.draft.wei)} ETH. Check the details above, then choose Send payment.`) }
  } catch (x) { say('#mSend', why(x), 'bad') }
}))

/* ---------- find and withdraw ---------- */
const needKeys = () => { if (reader()) return true; say('#mFind', 'Make your keys on the Receive tab first. You need them to find your payments.', 'bad'); return false }
async function addFound(list) {
  for (const f of list) {
    const old = $(`[data-a="${f.address}"]`); if (old) { old.refresh?.(); continue }
    const li = document.createElement('li'); li.dataset.a = f.address
    li.innerHTML = '<p class="amt">…</p><p class="hint st">Still here</p><dl class="kv"><div class="pd" hidden><dt>Amount announced</dt><dd></dd></div><div><dt>Time UTC</dt><dd class="t">…</dd></div><div><dt>One-time address</dt><dd class="a"></dd></div><div><dt>Block</dt><dd class="b"></dd></div></dl><form class="form"><label class="fld">Withdraw to<input class="in" placeholder="0x…" autocomplete="off" spellcheck="false" required></label><p class="hint warn" hidden></p><div class="btns"><button class="btn pri sm">Review withdrawal</button></div><div class="m" role="status"></div></form>'
    $('.a', li).textContent = f.address; $('.b', li).textContent = fmt(f.block); $('#found').prepend(li)
    if (f.amount !== null) { $('.pd', li).hidden = false; $('.pd dd', li).textContent = formatEther(f.amount) + ' ETH' }
    block(f.block).then((b) => { $('.t', li).textContent = new Date(b.ts * 1000).toISOString().slice(0, 19).replace('T', ' ') }).catch(() => { $('.t', li).textContent = 'Unavailable' })
    const form = $('form', li), to = $('input', li), btn = $('button', li), warn = $('.warn', li), out = $('.m', li); out.id = 'm' + f.address
    let ready = null, kept = 0n, was = -1n // after a withdrawal: the fee it set aside, and the balance before it, which a slow endpoint may still report
    const tell = (t, k, h) => say(li.isConnected ? '#' + out.id : '#mFind', t, k, h) // the item can go away while its withdrawal is under way
    const readOnly = !!state.viewer; form.hidden = readOnly
    const refresh = li.refresh = async () => {
      try {
        const b = await balance(f.address); $('.amt', li).textContent = eth(b); form.hidden = b <= kept || b === was || readOnly
        $('.st', li).textContent = b === was ? 'Withdrawn. The balance will update in a moment.' : b > 0n ? b <= kept ? 'Left over from the network fee' : 'Still here' : 'Nothing here right now. It may already be withdrawn. If it was just sent, check again in a few seconds.'
      } catch { $('.amt', li).textContent = 'Balance unavailable' }
    }
    to.addEventListener('input', () => { ready = null; btn.textContent = 'Review withdrawal'; say('#' + out.id, ''); const own = to.value.trim().toLowerCase() === state.account?.toLowerCase(); warn.hidden = !own; warn.textContent = own ? 'This is your connected wallet. If you withdraw here, everyone can see the payment was yours.' : '' })
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); if (btn.disabled) return
      try {
        if (!ready) {
          to.readOnly = true // what gets checked is what gets sent
          try { await busy(btn, 'Checking…', async () => { ready = await sweep(f, state.keys, to.value.trim()) }) } finally { to.readOnly = false }
          btn.textContent = 'Withdraw now'; tell(`${eth(ready.value)} will arrive at ${ready.to}. Up to ${eth(ready.fee)} is kept for the network fee.`); return
        }
        to.readOnly = true
        try { await busy(btn, 'Sending…', async () => {
          const go = ready; ready = null
          let h; try { h = await go.send() } catch (x) { if (x.hash && li.isConnected) ready = go; throw x }
          tell('Sent. Waiting for the network.', '', h)
          const ok = await waitFor(h); if (ok) { kept = go.fee; was = go.value + go.fee } say('#mFind', ok ? `Withdrawn: ${eth(go.value)}.` : 'Not confirmed yet. Check it in the explorer.', ok ? 'good' : '', h); if (li.isConnected) tell(''); refresh(); setTimeout(refresh, 3000)
        }) } finally { to.readOnly = false }
        btn.textContent = 'Review withdrawal'
      } catch (x) { if (!x.hash) ready = null; btn.textContent = ready ? 'Send again' : 'Review withdrawal'; tell(why(x), 'bad', x.hash) }
    })
    refresh()
  }
}
$('#findForm').addEventListener('submit', async (e) => {
  e.preventDefault(); say('#mFind', ''); if (!needKeys()) return
  const h = $('#txh').value.trim()
  if (!/^0x[0-9a-f]{64}$/i.test(h)) return say('#mFind', 'Enter the full transaction hash: 0x and 64 characters.', 'bad')
  try {
    await busy(e.submitter || $('#findForm button'), 'Checking…', async () => {
      const keys = reader(), list = await announcementsIn(h)
      if (reader() !== keys) return
      if (!list) return say('#mFind', "We can't find that transaction on Robinhood Chain. If it was just sent, try again in a few seconds.", 'bad')
      const own = mine(list, keys)
      say('#mFind', own.length ? 'This payment is yours.' : list.length ? `There's a quiet payment in this transaction, but it doesn't match ${state.viewer ? 'this viewing key' : 'your keys'}.` : "There's no quiet payment in this transaction.", own.length ? 'good' : '')
      await addFound(own)
    })
  } catch (x) { say('#mFind', why(x), 'bad') }
})
function useViewer(v) { state.viewer = v; $('#viewOn').hidden = !v; $('#found').replaceChildren(); say('#mFind', '') }
$('#viewOff').addEventListener('click', () => { useViewer(null); say('#mFind', 'Back to your own keys.') })
$('#viewForm').addEventListener('submit', (e) => {
  e.preventDefault(); const v = $('#viewIn').value.trim().replace(/^0x/, ''); say('#mFind', '')
  if (!v) { useViewer(null); return say('#mFind', 'Back to your own keys.') }
  if (!/^[0-9a-f]{64}0[23][0-9a-f]{64}$/i.test(v)) return say('#mFind', 'That is not a viewing key from Subrosa.', 'bad')
  useViewer({ viewKey: '0x' + v.slice(0, 64), spendPub: '0x' + v.slice(64).toLowerCase() }); $('#viewIn').value = ''
  say('#mFind', 'Viewing key loaded. You can see its payments but not spend them.', 'good')
})
let scanning = null
$('#scan').addEventListener('click', async (e) => {
  if (scanning) { scanning.stop = true; return }
  say('#mFind', ''); if (!needKeys()) return
  const btn = e.currentTarget, was = btn.textContent, run = scanning = { stop: false }, keys = reader()
  btn.textContent = 'Stop searching'
  let found = 0
  try {
    const r = await searchBack((list, share) => {
      if (reader() !== keys) { run.stop = true; return }
      const own = mine(list, keys); found += own.length; if (own.length) addFound(own)
      say('#mFind', `Searching, ${Math.round(share * 100)}% done. ${found ? `Found ${found} so far.` : 'Nothing yet.'}`)
    }, () => run.stop)
    if (reader() !== keys) return
    const b = r.seen && await block(r.oldest).catch(() => null), since = b ? `since ${new Date(b.ts * 1000).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}` : `in the last ${fmt(r.seen)} blocks`
    say('#mFind', `${found ? `Found ${found} payment${found === 1 ? '' : 's'}` : 'No payments for you'} ${since}.${r.full ? '' : run.stop ? ' You stopped the search early.' : ' The network stopped answering, so the search ended early.'}${found ? '' : ' If yours is older, use its transaction hash.'}`, found ? 'good' : '')
  } catch (x) { say('#mFind', why(x), 'bad') } finally { scanning = null; btn.textContent = was }
})

/* ---------- network ---------- */
$('#rpcUrl').value = customRpc()
$('#rpcForm').addEventListener('submit', async (e) => {
  e.preventDefault(); const u = $('#rpcUrl').value.trim()
  if (!u) { setCustomRpc(''); say('#mRpc', 'Back to the public endpoints.', 'good'); return tick() }
  try {
    if (!/^https:\/\//.test(u)) throw new Error('The address must start with https://')
    if (num(await ask(u, 'eth_chainId')) !== CHAIN.id) throw new Error('That endpoint is for a different network.')
    setCustomRpc(u); say('#mRpc', 'Saved.', 'good'); tick()
  } catch (x) { say('#mRpc', why(x), 'bad') }
})
async function tick() {
  if (document.hidden) return
  try { $('#nBlock').textContent = fmt(num(await rpc('eth_blockNumber'))); $('#nState').textContent = customRpc() ? 'Your endpoint' : 'Public endpoint' } catch { $('#nState').textContent = 'Not reachable' }
}
tick(); setInterval(tick, 6000)
