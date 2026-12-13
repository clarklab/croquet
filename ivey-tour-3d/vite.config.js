import { defineConfig } from 'vite'
const domain =
  process.env.SITE_URL || process.env.URL || process.env.DEPLOY_PRIME_URL
export default defineConfig({
  plugins: [
    {
      name: 'share-card',
      transformIndexHtml(html) {
        if (!domain) return html
        const origin = new URL(domain).origin
        return html
          .replaceAll(
            'content="/social.jpg"',
            'content="' + origin + '/social.jpg"',
          )
          .replace(
            '</head>',
            '<meta property="og:url" content="' + origin + '/">\n</head>',
          )
      },
    },
  ],
  build: { chunkSizeWarningLimit: 650 },
})
