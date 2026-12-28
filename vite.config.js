import { defineConfig } from 'vite'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'

const pages = ['index', 'protocol', 'privacy', 'research', 'app', 'docs', 'explorer', '404']
const part = (n) => readFileSync(resolve('src/partials', n + '.html'), 'utf8')

// Link preview tags for X, WhatsApp and the rest, made from the page's own title and description. A page can set its own og:title.
// No og:url: /docs/limits and /app/find/… are served by docs.html and app.html, and one fixed address would replace theirs.
const preview = (html) => {
  if (!html.includes('</head>')) return html // brand/make.html
  const title = html.match(/<title>(.*?)<\/title>/)[1], text = html.match(/<meta name="description" content="(.*?)">/)[1]
  const tags = {
    'og:site_name': 'Subrosa', 'og:type': 'website', 'og:title': title, 'og:description': text,
    'og:image': 'https://usesubrosa.xyz/preview.jpg', 'og:image:type': 'image/jpeg', 'og:image:width': '1200', 'og:image:height': '630',
    'og:image:alt': 'Subrosa: pay someone without telling everyone. Private ETH payments on Robinhood Chain.'
  }
  const out = Object.entries(tags).filter(([k]) => !html.includes(`property="${k}"`)).map(([k, v]) => `  <meta property="${k}" content="${v}">`)
  return html.replace('</head>', () => [...out, '  <meta name="twitter:card" content="summary_large_image">', '</head>'].join('\n'))
}

// Shared header and footer: <!-- @head -->, <!-- @nav --> and <!-- @foot --> in any page.
const partials = {
  name: 'partials',
  transformIndexHtml: {
    order: 'pre',
    handler(html, ctx) {
      const page = ctx.path.replace(/^\/|\.html$/g, '') || 'index'
      const out = preview(html).replace(/<!-- @(\w+) -->/g, (_, n) => part(n))
      return out.replaceAll(`data-p="${page}"`, 'aria-current="page"').replace(/ data-p="\w+"/g, '')
    }
  },
  handleHotUpdate({ file, server }) { if (file.includes('partials')) server.ws.send({ type: 'full-reload' }) }
}

// /docs/guide and the rest get a file of their own, so each has its own title and description in searches and link previews.
const DOCS = {
  guide: ['App guide', 'How to receive, send, find and withdraw ETH with Subrosa, step by step.'],
  contracts: ['Contracts and network', 'The Robinhood Chain contracts and endpoints Subrosa uses, and how a payment is built.'],
  threats: ['Threat model', 'What other people can and can\'t learn from a Subrosa payment.'],
  limits: ['Limits', 'What Subrosa supports today, how far back it searches, and what stays public.']
}
const docs = {
  name: 'docs',
  writeBundle(o, bundle) {
    const src = bundle['docs.html'].source, title = src.match(/<title>(.*?)<\/title>/)[1], text = src.match(/<meta name="description" content="(.*?)">/)[1]
    mkdirSync(join(o.dir, 'docs'), { recursive: true })
    for (const [id, [t, d]] of Object.entries(DOCS)) writeFileSync(join(o.dir, 'docs', id + '.html'), src
      .replaceAll(`>${title}<`, `>${t} | Subrosa docs<`).replaceAll(`"${title}"`, `"${t} | Subrosa docs"`).replaceAll(`"${text}"`, `"${d}"`)
      .replace('id="overview"', 'id="overview" hidden').replace(`id="${id}" hidden`, `id="${id}"`))
  }
}

// Addresses with more than one part, as Nginx serves them in deploy/subrosa-site.conf. Vite finds /app and /docs itself.
const deep = (req, _, next) => {
  req.url = req.url.replace(/^\/docs\/\w+(?=$|\?)/, '/docs.html').replace(/^\/app\/find\/\w+(?=$|\?)/, '/app.html')
  next()
}
const addresses = {
  name: 'addresses',
  configureServer: (s) => { s.middlewares.use(deep) },
  configurePreviewServer: (s) => { s.middlewares.use(deep) }
}

export default defineConfig({
  plugins: [partials, docs, addresses],
  build: { target: 'es2022', rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(p + '.html')])) } }
})
