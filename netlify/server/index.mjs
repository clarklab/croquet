// Only the live match endpoint belongs to Netlify Server. Both games stay static.
export const config = { path: '/api/croquet', scale: { max: 1 } }
import { getStore } from '@netlify/blobs'
import { upgradeWebSocket, onShutdown, getWebSockets } from '@netlify/server'
import { league } from '../../ivey-tour-3d/server/league.js'

let accept
export default function handler(request) {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
    return Response.json(
      { service: 'Pro Croquet League', protocol: 1 },
      { headers: { 'Cache-Control': 'no-store' } },
    )
  if (request.headers.get('origin') !== new URL(request.url).origin)
    return new Response(null, { status: 403 })
  accept ??= league(
    getStore({ name: 'croquet-rooms-v1', consistency: 'strong' }),
  )
  const { socket, response } = upgradeWebSocket(request, { idleTimeout: 30 })
  accept(socket)
  return response
}
onShutdown(() => {
  for (const socket of getWebSockets()) socket.close(1012, 'Reconnecting')
})
