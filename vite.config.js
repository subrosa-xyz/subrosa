import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const pages = ['index', 'protocol', 'privacy', 'research', 'app', 'docs', 'explorer']
const part = (n) => readFileSync(resolve('src/partials', n + '.html'), 'utf8')

// Shared header and footer: <!-- @head -->, <!-- @nav --> and <!-- @foot --> in any page.
const partials = {
  name: 'partials',
  transformIndexHtml: {
    order: 'pre',
    handler(html, ctx) {
      const page = ctx.path.replace(/^\/|\.html$/g, '') || 'index'
      const out = html.replace(/<!-- @(\w+) -->/g, (_, n) => part(n))
      return out.replaceAll(`data-p="${page}"`, 'aria-current="page"').replace(/ data-p="\w+"/g, '')
    }
  },
  handleHotUpdate({ file, server }) { if (file.includes('partials')) server.ws.send({ type: 'full-reload' }) }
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
  plugins: [partials, addresses],
  build: { target: 'es2022', rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(p + '.html')])) } }
})
