// Text pages: the rose figure, the protocol demonstration, and the docs reader.
import { $, $$ } from './ui.js'
import { randomKeys, makeStealth, isMine, stealthKey, privToAddress } from './stealth.js'

/* the rose on each page's first screen, petal ring by petal ring */
const g = $('#petals')
if (g) for (let k = 1; k <= 7; k++) {
  const size = 20 + k * 15
  const pts = Array.from({ length: 181 }, (_, i) => {
    const t = (i / 180) * Math.PI * 2, r = size * (0.84 + 0.16 * Math.abs(Math.sin(t * 2.5 + k * 1.1)))
    return (200 + r * Math.cos(t)).toFixed(1) + ' ' + (200 + r * Math.sin(t)).toFixed(1)
  })
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', 'M' + pts.join('L')); p.setAttribute('opacity', (1.05 - k * 0.11).toFixed(2)); g.append(p)
}

if ($('#dAgain')) {
  const run = () => {
    const t = performance.now(), me = randomKeys(), you = randomKeys(), pay = makeStealth(me.meta)
    const ok = isMine(pay, me.viewKey, me.spendPub), no = isMine(pay, you.viewKey, you.spendPub)
    const key = privToAddress(stealthKey(pay.ephemeralPub, me.viewKey, me.spendKey)) === pay.address
    $('#dMs').textContent = `${Math.max(1, Math.round(performance.now() - t))} ms`
    $('#dMeta').textContent = me.meta; $('#dAddr').textContent = pay.address; $('#dTag').textContent = pay.viewTag
    $('#dMine').textContent = ok ? 'Yes' : 'No'; $('#dOther').textContent = no ? 'Yes' : 'No'; $('#dKey').textContent = key ? 'Yes' : 'No'
  }
  $('#dAgain').addEventListener('click', run); run()
}

/* docs: one document at a time, chosen by the address: /docs, /docs/guide and so on */
const docs = $$('.doc')
if (docs.length) {
  const at = (d) => (d === docs[0] ? '/docs' : '/docs/' + d.id)
  const old = docs.find((x) => x.id === location.hash.slice(1)) // links from before the addresses changed
  if (old) history.replaceState(null, '', at(old))
  const open = () => {
    const d = docs.find((x) => x.id === location.pathname.split('/')[2]) || docs[0]
    docs.forEach((x) => { x.hidden = x !== d })
    $$('.toc a').forEach((a) => (a.getAttribute('href') === at(d) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current')))
    document.title = `${$('h1', d).textContent} | Subrosa docs`; scrollTo({ top: 0, behavior: 'instant' })
  }
  $$('.toc a').forEach((a) => a.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return
    e.preventDefault(); if (a.pathname !== location.pathname) history.pushState(null, '', a.pathname)
    open()
  }))
  addEventListener('popstate', open); open()
}
