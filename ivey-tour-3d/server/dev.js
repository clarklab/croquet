import { WebSocketServer } from 'ws'
import { league } from './league.js'

// Local Vite development uses real WebSockets with a throwaway room store.
export function attach(server) {
  const records = new Map()
  const accept = league({
    async getWithMetadata(code) {
      return records.get(code)
    },
    async delete(code) {
      records.delete(code)
    },
    async setJSON(code, data, options) {
      const old = records.get(code)
      if (old?.etag !== options.onlyIfMatch) return { modified: false }
      const etag = crypto.randomUUID()
      records.set(code, { etag, data })
      return { modified: true, etag }
    },
  })
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024 })
  server.httpServer.on('upgrade', (req, socket, head) => {
    if (req.url === '/api/croquet') wss.handleUpgrade(req, socket, head, accept)
  })
}
