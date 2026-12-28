import './figure.js'
import { $, calm } from './ui.js'
import { live, block, blockByHash, rpc, num, fmt, utc, short, CHAIN } from './net.js'
import { announcementsIn } from './pay.js'
import { formatEther } from 'viem'

let held = false, hist = [], hover = -1
const eth = (h) => (+formatEther(BigInt(h))).toLocaleString('en-US', { maximumFractionDigits: 6 }) + ' ETH'
$('#hold').addEventListener('click', (e) => { held = !held; e.target.textContent = held ? 'Resume' : 'Pause'; e.target.setAttribute('aria-pressed', held) })

live(({ ok, head, recent, pace }) => {
  const st = $('[data-status]')
  st.classList.toggle('off', !ok); st.textContent = ok ? 'Live' : head ? 'Connection lost. These are the last numbers we got.' : 'Can\'t reach the network right now. Retrying.'
  if (!head) { $('#rows').innerHTML = '<tr><td colspan="6" style="white-space:normal">Waiting for the network. Blocks will appear here.</td></tr>'; $('#cNow').textContent = 'Waiting for the network'; return }
  $('#xP').textContent = pace.toFixed(2) + ' s'; $('#xF').textContent = (head.fee / 1e9).toFixed(3) + ' gwei'; $('#xL').textContent = fmt(head.l1)
  for (const b of recent) if (!hist.some((h) => h.n === b.n)) hist.push(b)
  hist = hist.sort((a, b) => a.n - b.n).slice(-60)
  $('#xT').textContent = (hist.reduce((a, b) => a + b.txs, 0) / hist.length).toFixed(1)
  draw()
  if (!held && !$('#rows').contains(document.activeElement)) $('#rows').innerHTML = hist.slice(-16).reverse().map((b) => `<tr><td><a class="u" href="?q=${b.n}">${fmt(b.n)}</a></td><td>${utc(b.ts)}</td><td>${b.txs}</td><td>${fmt(b.gas)}</td><td>${fmt(b.size)} B</td><td>${short(b.hash, 14, 10)}</td></tr>`).join('')
}, (n) => { $('#xH').textContent = fmt(n) }, { count: 8, every: 6000 })

/* ---------- gas chart: one bar per block, height from zero ---------- */
const cv = $('#chart'), LEFT = 58, slots = () => Math.max(16, hist.length) // the bars fill the width from the start
function draw() {
  if (!hist.length) return
  const r = Math.min(devicePixelRatio || 1, 2), W = cv.clientWidth, H = cv.clientHeight
  cv.width = W * r; cv.height = H * r
  const x = cv.getContext('2d'); x.scale(r, r); x.font = '12px "JetBrains Mono Variable",monospace'
  const max = Math.max(...hist.map((b) => b.gas), 1), step = 10 ** Math.floor(Math.log10(max)) / 2, top = Math.ceil(max / step) * step, base = H - 24, tall = base - 12
  for (let k = 0; k <= 2; k++) {
    const y = Math.round(base - (tall * k) / 2) + 0.5
    x.strokeStyle = 'rgba(250,238,233,.1)'; x.beginPath(); x.moveTo(LEFT, y); x.lineTo(W, y); x.stroke()
    x.fillStyle = '#96807B'; x.fillText(((top * k) / 2 / 1e6).toFixed(2) + 'M', 0, y + 4)
  }
  const w = (W - LEFT) / slots()
  hist.forEach((b, i) => {
    const h = Math.max(2, tall * (b.gas / top))
    x.fillStyle = i === hover ? '#FFE3D8' : '#FF7A68'
    x.beginPath(); x.roundRect(LEFT + i * w + 1, base - h, Math.max(2, w - 2), h, [3, 3, 0, 0]); x.fill()
  })
  x.fillStyle = '#96807B'; x.fillText('from block ' + fmt(hist[0].n), LEFT, H - 4)
  const b = hist[hover]
  $('#cNow').textContent = b ? `Block ${fmt(b.n)}: ${fmt(b.gas)} gas` : 'Newest blocks, as they arrive'
}
cv.addEventListener('pointermove', (e) => { const b = cv.getBoundingClientRect(); hover = Math.floor((e.clientX - b.left - LEFT) / ((b.width - LEFT) / slots())); if (hover >= hist.length) hover = -1; draw() })
cv.addEventListener('pointerleave', () => { hover = -1; draw() })
addEventListener('resize', draw)

/* ---------- lookup ---------- */
function table(title, rows, link) {
  const h = document.createElement('h3'), dl = document.createElement('dl'), a = document.createElement('a')
  h.textContent = title; h.style.marginBottom = '10px'; dl.className = 'kv'
  for (const [k, v] of rows) { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; d.append(dt, dd); dl.append(d) }
  a.className = 'more'; a.href = CHAIN.explorer + link; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = 'Open in Blockscout'
  $('#res').replaceChildren(h, dl, a)
}
const note = (t) => { const p = document.createElement('p'); p.className = 'msg bad'; p.textContent = t; $('#res').replaceChildren(p) }
const showBlock = (b) => table('Block ' + fmt(b.n), [
  ['Time', new Date(b.ts * 1000).toISOString().replace('T', ' ').slice(0, 19) + ' UTC'], ['Transactions', b.txs], ['Gas used', fmt(b.gas)], ['Size', fmt(b.size) + ' bytes'],
  ['Base fee', (b.fee / 1e9).toFixed(4) + ' gwei'], ['Ethereum block', fmt(b.l1)], ['Hash', b.hash], ['Parent', b.parent]], '/block/' + b.n)

async function find(q) {
  q = q.trim().replace(/,/g, ''); if (!q) return
  try {
    if (/^\d{1,15}$/.test(q)) { const b = await block(Number(q)); return b ? showBlock(b) : note('That block does not exist yet.') }
    if (/^0x[0-9a-f]{40}$/i.test(q)) {
      const [bal, n, code] = await Promise.all([rpc('eth_getBalance', [q, 'latest']), rpc('eth_getTransactionCount', [q, 'latest']), rpc('eth_getCode', [q, 'latest'])])
      return table(code === '0x' ? 'Address' : 'Contract', [['Address', q], ['Balance', eth(bal)], ['Transactions sent', fmt(num(n))]], '/address/' + q)
    }
    if (/^0x[0-9a-f]{64}$/i.test(q)) {
      const t = await rpc('eth_getTransactionByHash', [q])
      if (!t) { const b = await blockByHash(q); return b ? showBlock(b) : note('No block or transaction has that hash.') }
      const list = (await announcementsIn(q).catch(() => null)) || []
      const rows = [['From', t.from], ['To', t.to || 'New contract'], ['Value', eth(t.value)], ['Block', t.blockNumber ? fmt(num(t.blockNumber)) : 'Pending']]
      for (const a of list) rows.push(['One-time address', a.address], ['Ephemeral key', a.ephemeralPub], ['Recipient', 'Not published'])
      return table(list.length ? 'Quiet payment' : 'Transaction', rows, '/tx/' + q)
    }
    note('Enter a block number, a 0x hash of 64 characters, or a 0x address of 40.')
  } catch { note("Couldn't reach the network. Wait a moment and try again.") }
}
$('#q').addEventListener('submit', (e) => { e.preventDefault(); find($('#qi').value) })
const q0 = new URLSearchParams(location.search).get('q')
if (q0) { $('#qi').value = q0.slice(0, 80); find(q0).then(() => $('#q').scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' })) }
