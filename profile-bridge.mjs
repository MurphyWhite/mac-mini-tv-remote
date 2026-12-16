import { WebSocketServer, WebSocket } from 'ws'
import { createHash, randomUUID } from 'node:crypto'
import manifest from './Chrome遥控器/manifest.json' with { type:'json' }
const digest = createHash('sha256').update(Buffer.from(manifest.key,'base64')).digest('hex').slice(0,32)
const id = [...digest].map(c => 'abcdefghijklmnop'[parseInt(c,16)]).join('')
const pending = new Map()
let peer
let showHome
export function onHome(callback) { showHome = callback }
export function supportsTV() { return Boolean(peer?.tv) }
export function startBridge() {
  const server = new WebSocketServer({host:'127.0.0.1',port:17837,maxPayload:131072,
    verifyClient:({origin}) => origin === 'chrome-extension://' + id})
  server.on('connection', socket => {
    peer?.close()
    peer = socket
    socket.on('message', raw => {
      let message
      try { message = JSON.parse(raw) } catch { return }
      if (peer !== socket) return
      if (message?.tv) socket.tv = true
      if (message?.home) showHome?.()
      const request = pending.get(message?.id)
      if (!request || request.socket !== socket) return
      if (message.error) request.reject(Error(String(message.error)))
      else request.resolve(String(message.result))
    })
    socket.on('error', () => socket.terminate())
    socket.on('close', () => {
      if (peer === socket) peer = undefined
      for (const req of pending.values()) if (req.socket === socket) req.reject(Error('Chrome 已断开'))
    })
  })
}
export function profileConnected() { return peer?.readyState === WebSocket.OPEN }
export async function profileCommand(action, url) {
  const id = randomUUID()
  let timer
  try {
    return await new Promise((resolve,reject) => {
      timer = setTimeout(()=>reject(Error('Chrome 响应超时')),9000)
      pending.set(id,{resolve,reject,socket:peer})
      peer.send(JSON.stringify({id,action,url}))
    })
  } finally {clearTimeout(timer); pending.delete(id)}
}
