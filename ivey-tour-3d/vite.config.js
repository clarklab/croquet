import { defineConfig } from 'vite'
const domain =
  process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL
let basePath = '/'
export default defineConfig({
  plugins: [
    {
      name: 'local-matches',
      async configureServer(server) {
        ;(await import('./server/dev.js')).attach(server)
      },
      async configurePreviewServer(server) {
        ;(await import('./server/dev.js')).attach(server)
      },
    },
    {
      name: 'share-card',
      configResolved(config) {
        basePath = config.base
      },
      transformIndexHtml(html) {
        if (!domain) return html
        const site = new URL(basePath, domain).href
        // Vite has already applied the base path to the image tags.
        const page = html.replaceAll(
          'content="' + basePath + 'social.jpg"',
          'content="' + site + 'social.jpg"',
        )
        return page.replace(
          '</head>',
          '<meta property="og:url" content="' + site + '">\n</head>',
        )
      },
    },
  ],
  build: { chunkSizeWarningLimit: 650 },
})
