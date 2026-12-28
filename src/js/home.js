import { $, $$, cipher, calm } from './ui.js'
import { createFilm } from './film.js'
import { ss } from './film-world.js'
import { live, fmt, utc, short } from './net.js'
import { randomKeys, makeStealth } from './stealth.js'

const root = document.documentElement, film = $('#film'), stage = $('#stage'), flash = $('.flash'), tag = $('#tag'), bar = $('#bar')
const movie = createFilm($('#gl'), { label: tag })
const NAMES = ['Subrosa', 'Exposure', 'Standards', 'Payment', 'Announcement', 'Search', 'Crowd', 'Disclosure', 'Chain']
const STOPS = [0, 1.15, 2.48, 3.5, 4.55, 5.45, 6.26, 7.5, 8.2]
const caps = $$('.cap').map((el) => ({ el, a: +el.dataset.in, b: +el.dataset.out }))
const marks = [film, $('#network'), $('#seen'), $('#privacy'), $('#run'), $('#research')]

/* ---------- scroll -> p ---------- */
let edges = []
const measure = () => { edges = [...marks.slice(1).map((e) => e.offsetTop), root.scrollHeight - innerHeight] }
addEventListener('resize', measure); addEventListener('load', measure); measure()
const scene = () => edges[0] / 9
function pAt(y) {
  if (y < edges[0]) return y / scene()
  for (let i = 1; i < edges.length; i++) if (y < edges[i]) {
    const f = (y - edges[i - 1]) / (edges[i] - edges[i - 1])
    return i === 3 ? (f < 0.01 ? 11 : 11.5 + f / 2) : 8 + i + f // the film changes scene while the ledger covers it
  }
  return 14
}

const ol = $('#scenes ol')
NAMES.forEach((n, i) => {
  const li = document.createElement('li'); li.innerHTML = `<button><span>${n}</span><i></i></button>`
  li.firstChild.addEventListener('click', () => { stop(); scrollTo({ top: STOPS[i] * scene(), behavior: calm ? 'instant' : 'smooth' }) }); ol.append(li)
})
const dots = $$('button', ol)
let audit = false, cur = -1
const menu = $('#menu')
function update() {
  const p = pAt(scrollY); let top = Infinity; if (movie) movie.p = p
  bar.style.transform = `scaleX(${Math.min(1, p / 14)})`
  for (const { el, a, b } of caps) {
    const o = ss(a - 0.07, a + 0.07, p) * (1 - ss(b - 0.05, b + 0.06, p)), on = o > 0.01
    if (o > 0.5) top = el.firstElementChild.getBoundingClientRect().top
    // faded, not hidden: screen readers and Tab still reach every caption
    if (on || el.dataset.on !== '0') { el.dataset.on = on ? 1 : 0; el.style.opacity = o.toFixed(3); el.style.pointerEvents = on ? 'auto' : 'none'; if (!calm) el.style.transform = `translateY(${((1 - o) * (p < (a + b) / 2 ? 18 : -14)).toFixed(1)}px)` }
  }
  const i = Math.min(8, Math.max(0, Math.floor(p + 0.08)))
  $('#scenes').classList.toggle('on', p > 0.5 && p < 8.93)
  if (i !== cur) { dots[cur]?.removeAttribute('aria-current'); dots[i].setAttribute('aria-current', 'true'); cur = i }
  dots[i].style.setProperty('--sp', Math.min(1, Math.max(0, p - i)).toFixed(3))
  $('#key').classList.toggle('on', (p > 3.05 && p < 8.45) || (p > 9.75 && p < 10.9))
  const d = p > 7.1 && p < 7.9; $('#audit').hidden = !d; if (!d && audit) setAudit(false)
  stage.classList.toggle('text', p > 9.02); $('.scrim', stage).style.opacity = p > 9.8 && p < 11.4 ? 0 : 1
  if (movie) { movie.on = menu.hidden; movie.textTop = top } // no drawing behind the open menu
}
addEventListener('scroll', update, { passive: true }); addEventListener('resize', update); update()
new MutationObserver(update).observe(menu, { attributeFilter: ['hidden'] })
film.addEventListener('focusin', (e) => { // Tab brings the caption it lands on into view
  const c = caps.find((x) => x.el.contains(e.target)); if (!c || +c.el.style.opacity > 0.5 || getComputedStyle(c.el).position !== 'fixed') return
  stop(); scrollTo({ top: c.a <= 0 ? 0 : ((c.a + c.b) / 2) * scene(), behavior: 'instant' })
})
if (movie) movie.onframe = (s) => { flash.style.opacity = s.flash.toFixed(3) }

/* ---------- hold the key ---------- */
const keyB = $('#keyB')
const net = (on) => { root.classList.toggle('net', on); keyB.setAttribute('aria-pressed', on); if (movie) movie.net = on }
keyB.addEventListener('pointerdown', (e) => { keyB.setPointerCapture(e.pointerId); net(true) })
for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) keyB.addEventListener(t, () => net(false))
keyB.addEventListener('contextmenu', (e) => e.preventDefault())
const typing = (e) => /INPUT|TEXTAREA/.test(e.target.tagName)
addEventListener('keydown', (e) => { if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return; if (e.key.toLowerCase() === 'n' || (e.target === keyB && (e.key === ' ' || e.key === 'Enter'))) { if (e.target === keyB) e.preventDefault(); net(true) } })
addEventListener('keyup', () => net(false)); addEventListener('blur', () => net(false))
function setAudit(on) { audit = on; $('#panel').classList.toggle('on', on); root.classList.toggle('audit', on); $('#audit').setAttribute('aria-expanded', on); $('#audit').textContent = on ? 'Close the view' : "Auditor's view" }
addEventListener('keydown', (e) => { if (e.key === 'Escape' && audit) { setAudit(false); $('#audit').focus() } })
$('#audit').addEventListener('click', () => setAudit(!audit))

/* ---------- play the film ---------- */
let playing = 0
function stop() { playing = 0; $('#pc').hidden = true }
$('#play').addEventListener('click', () => {
  playing = performance.now(); $('#pc').hidden = false
  let last = playing, y = scrollY; const id = playing
  const step = (now) => { if (playing !== id) return; y += ((now - last) / 1000) * scene() / 5.2; last = now; scrollTo(0, y); y >= edges[0] + innerHeight * 0.3 ? stop() : requestAnimationFrame(step) }
  requestAnimationFrame(step)
})
$('#pcB').addEventListener('click', stop)
for (const t of ['wheel', 'touchstart']) addEventListener(t, () => playing && stop(), { passive: true })
addEventListener('keydown', (e) => { if (playing && /Arrow|Page|Home|End|Escape/.test(e.key)) stop() })

/* ---------- one real one-time address, made here ---------- */
const fill = (k, v) => $$(`[data-f="${k}"]`).forEach((e) => { e.textContent = v })
const amt = $('#amt'); let pay
function make() {
  const t = performance.now(), n = Number(amt.value.replace(',', '.'))
  pay = { ...makeStealth(randomKeys().meta), at: new Date(), eth: n > 0 && n < 1e6 ? +n.toFixed(4) : 0.25 }
  fill('addr', pay.address); fill('eph', pay.ephemeralPub); fill('tag', pay.viewTag); fill('short', short(pay.address, 6, 4)); fill('amount', pay.eth + ' ETH'); fill('time', pay.at.toISOString().slice(11, 19))
  drawn = false
  return Math.max(1, Math.round(performance.now() - t))
}
let drawn = false
make()
$('#maker').addEventListener('submit', (e) => { e.preventDefault(); const ms = make(); $('#made').hidden = false; $('#madeNote').textContent = `That took ${ms} ms on your device. The recipient is made up and nothing was sent.`; update() })

$('#plain').addEventListener('click', (e) => {
  const b = e.currentTarget, on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', on)
  $('#rWho').innerHTML = on ? '0x9bE0…47c1' : '<span data-cipher="15"></span>'; $('#rMore').innerHTML = on ? '317, all of them' : '<span data-cipher="18"></span>'; cipher()
})

/* ---------- the card ---------- */
async function card() {
  if (drawn) return
  drawn = true; await document.fonts.ready
  const c = $('#card'), x = c.getContext('2d'), W = c.width, H = c.height
  x.fillStyle = '#0A0607'; x.fillRect(0, 0, W, H)
  if (movie) x.drawImage(movie.photo(0.34, W, H), W * 0.2, -H * 0.03)
  else { const r = x.createRadialGradient(W * 0.72, H * 0.45, 0, W * 0.72, H * 0.45, W * 0.4); r.addColorStop(0, 'rgba(163,42,72,.55)'); r.addColorStop(1, 'rgba(163,42,72,0)'); x.fillStyle = r; x.fillRect(0, 0, W, H) }
  const g = x.createLinearGradient(0, 0, W * 0.75, 0); g.addColorStop(0, '#0A0607'); g.addColorStop(0.27, '#0A0607'); g.addColorStop(1, 'rgba(10,6,7,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H)
  const sans = '"Instrument Sans Variable",sans-serif', mono = '"JetBrains Mono Variable",monospace'
  x.fillStyle = '#FAEEE9'; x.font = `600 24px ${sans}`; x.letterSpacing = '8px'; x.fillText('SUBROSA', 64, 88)
  x.font = `600 92px ${sans}`; x.letterSpacing = '-4px'; x.fillText('Pay someone without', 60, H - 270); x.fillText('telling everyone.', 60, H - 176)
  x.letterSpacing = '0px'; x.font = `400 21px ${mono}`; x.fillStyle = '#FF7A68'; x.fillText(`${pay.eth} ETH to ${short(pay.address, 10, 8)}`, 64, H - 108)
  x.fillStyle = '#96807B'; x.fillText(`${pay.at.toISOString().slice(11, 19)} UTC. Example only, nothing was sent.`, 64, H - 70)
}
new IntersectionObserver((e) => e[0].isIntersecting && card(), { rootMargin: '30%' }).observe($('#card'))
$('#save').addEventListener('click', () => $('#card').toBlob((b) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'subrosa-payment.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }))
$('#again').addEventListener('click', () => { make(); $('#made').hidden = true; scrollTo({ top: 0, behavior: 'instant' }); update() })

/* ---------- the chain, live ---------- */
const set = (sel, v) => $$(sel).forEach((e) => { e.textContent = v })
let rows = false
live(({ ok, head, recent, pace }) => {
  $$('[data-status]').forEach((e) => { e.classList.toggle('off', !ok); e.textContent = ok ? 'Live' : head ? 'Connection lost. These are the last numbers we got.' : 'Can\'t reach the network right now. Retrying.' })
  if (!head) { $('#ledger').innerHTML = '<tr><td colspan="7" style="white-space:normal;font:400 14px/1.5 var(--mono)">Waiting for the network. Blocks will appear here.</td></tr>'; return }
  set('[data-pace]', pace.toFixed(2)); set('[data-fee]', (head.fee / 1e9).toFixed(3))
  if (!$('#blocks').contains(document.activeElement)) $('#blocks').innerHTML = recent.map((b) => `<li><a href="/explorer?q=${b.n}"><span>${String(b.txs).padStart(2, '0')} tx</span><span><b>${fmt(b.n)}</b>${utc(b.ts)} UTC</span><span class="h">${short(b.hash)}</span></a></li>`).join('')
  if (!rows) { $('#ledger').innerHTML = recent.map(() => '<tr><td></td><td></td><td></td><td></td><td></td><td class="hid f"><span data-cipher="16"></span></td><td class="hid"><span data-cipher="20"></span></td></tr>').join(''); cipher($('#ledger')); rows = true; measure() }
  $$('#ledger tr').forEach((tr, i) => { const b = recent[i]; if (!b) return; [fmt(b.n), utc(b.ts), b.txs, fmt(b.gas)].forEach((v, k) => { tr.cells[k].textContent = v }); tr.cells[4].innerHTML = `${fmt(b.size)}<small>bytes</small>` })
}, (n) => set('[data-height]', fmt(n)))
