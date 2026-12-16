import {WebSocketServer, WebSocket} from 'ws'
import {readKey} from './pairing.mjs'
import {target} from './links.mjs'
import {profileCommand, profileConnected, supportsTV, onHome} from './profile-bridge.mjs'

import {createPairing} from './phone-pairing.mjs'

const pairing = createPairing()
let refresh
function cancelPairing() {
  clearTimeout(refresh)
  pairing.cancel()
}
function showPairing() {
  cancelPairing()
  send({pairing:pairing.issue(readKey())})
  refresh = setTimeout(()=>{
    try { showPairing() } catch { cancelPairing() }
  },120000)
}
export function pairPhone(input,key) {
  const credential = pairing.exchange(input,key)
  if (credential) {
    cancelPairing()
    if (app?.readyState === WebSocket.OPEN) send({paired:true})
  }
  return credential
}
let app
const keys = ['home','up','down','left','right','select','return']
function send(data) {
  if (app?.readyState !== WebSocket.OPEN) throw Error('请先启动 MacTV')
  app.send(JSON.stringify(data))
}
export function navigate(key) {
  if (!keys.includes(key)) throw Error('未知按键')
  send({key})
  return '已发送'
}
export function startTV(host) {
  const server = new WebSocketServer({host:'127.0.0.1',port:17838,maxPayload:8192,
    verifyClient:({req}) => {
      try { return !req.headers.origin && req.headers.authorization === 'Bearer '+readKey() }
      catch { return false }
    }})
  onHome(()=>{ if (app?.readyState === WebSocket.OPEN) navigate('home') })
  server.on('connection', socket=>{
    cancelPairing()
    app?.close()
    socket.on('close',()=>{ if (socket===app) cancelPairing() })
    app = socket
    socket.on('error',()=>socket.terminate())
    send({address:'http://'+host+':17836'})
    socket.on('message',async raw=>{
      if(socket !== app) return
      try {
        const {url,key,pair} = JSON.parse(raw)
        if (pair==='start') return showPairing()
        if (pair==='cancel') return cancelPairing()
        if(!profileConnected()) throw Error('请打开 Chrome 并启用客厅遥控器扩展')
        if(url) {
          if (!supportsTV()) throw Error('请在 Chrome 扩展管理页重新加载「Mac mini 客厅遥控器」')
          await profileCommand('tv-open',target(url))
          if(socket === app) send({opened:true})
        } else if(keys.includes(key)) {
          const response = await profileCommand('tv-key',key)
          if(response === 'home' && socket === app) navigate('home')
        }
      } catch(error) {
        if(socket === app) send({error:error.message})
      }
    })
  })
}
