// Shared by every page: header, menu, text that never settles, copy buttons, reveals.
export const $ = (s, r = document) => r.querySelector(s)
export const $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const nav = $('#nav'), menu = $('#menu'), btn = $('#menuBtn')

let y0 = scrollY
const onScroll = () => {
  const y = scrollY
  nav.classList.toggle('solid', y > 40)
  if (document.body.classList.contains('home')) { // the header steps back while the film runs forward
    const film = y > innerHeight * 0.5 && y < $('.film').offsetHeight - innerHeight * 0.3
    if (Math.abs(y - y0) > 6 || !film) document.documentElement.classList.toggle('away', film && y > y0)
  }
  y0 = y
}
addEventListener('scroll', onScroll, { passive: true }); onScroll()

$('.skip').addEventListener('click', (e) => { e.preventDefault(); const m = $('#main'); m.tabIndex = -1; m.focus(); m.scrollIntoView() })

function setMenu(open) {
  btn.setAttribute('aria-expanded', open); document.documentElement.style.overflow = open ? 'hidden' : ''
  for (const s of ['#main', '.foot', '#scenes', '#key', '#panel', '#pc']) { const e = $(s); if (e) e.inert = open } // Tab stays in the menu
  if (open) { menu.hidden = false; requestAnimationFrame(() => menu.classList.add('open')) } else { menu.classList.remove('open'); setTimeout(() => { if (btn.getAttribute('aria-expanded') === 'false') menu.hidden = true }, 300) }
}
btn.addEventListener('click', () => setMenu(btn.getAttribute('aria-expanded') !== 'true'))
matchMedia('(min-width:981px)').addEventListener('change', (e) => e.matches && !menu.hidden && setMenu(false))
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); btn.focus() } })

/* Cipher: what is never published is drawn as characters that never settle. Decorative, so hidden from readers. */
const H = '0123456789abcdef', ch = () => H[(Math.random() * 16) | 0]
export function cipher(root = document) {
  for (const el of $$('[data-cipher]', root)) {
    if (el.dataset.on) continue
    el.dataset.on = 1; el.classList.add('cipher'); el.setAttribute('aria-hidden', 'true')
    el.innerHTML = Array.from({ length: +el.dataset.cipher }, () => `<i style="opacity:${(0.15 + Math.random() * 0.85).toFixed(2)}">${ch()}</i>`).join('')
    el.insertAdjacentHTML('beforebegin', '<span class="sr">Not published</span>')
  }
}
cipher()
if (!calm) setInterval(() => {
  if (document.hidden) return
  for (const el of $$('.cipher')) {
    const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue
    for (let k = 0; k < 3; k++) { const i = el.children[(Math.random() * el.children.length) | 0]; if (i) { i.textContent = ch(); i.style.opacity = (0.12 + Math.random() ** 2 * 0.88).toFixed(2) } }
  }
}, 90)

document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]'); if (!b) return
  const t = b.dataset.copy || $(b.dataset.from)?.textContent || ''
  try { await navigator.clipboard.writeText(t); const o = b.textContent; b.textContent = 'Copied'; setTimeout(() => { b.textContent = o }, 1400) } catch { b.textContent = 'Select and copy by hand' }
})

const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { rootMargin: '0px 0px -8% 0px' })
$$('.rv').forEach((e) => io.observe(e))
