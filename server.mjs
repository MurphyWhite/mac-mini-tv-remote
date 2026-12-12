import http from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { target } from './links.mjs'
import { startBridge, profileConnected, profileCommand } from './profile-bridge.mjs'
startBridge()
const key = readFileSync(new URL('./pair.key', import.meta.url), 'utf8').trim()
const page = readFileSync(new URL('./remote.html', import.meta.url))
const host = networkInterfaces()[process.env.LAN_INTERFACE || 'en1']?.find(a => a.family === 'IPv4')?.address
if (!host || !key) throw Error('LAN or pairing key unavailable')
http.createServer(async (req, res) => {
  // Keep only the most recent external page visit and command outcome for troubleshooting.
  res.on('finish', () => {
    if (req.socket.remoteAddress === host) return
    const visit = req.method === 'GET' && req.url === '/'
    const command = req.method === 'POST' && ['/open','/control','/netflix'].includes(req.url)
    if (visit || command) {
      const name = visit ? 'last-visit.json' : 'last-command.json'
      const event = {time:new Date().toISOString(), route:req.url, status:res.statusCode}
      try { writeFileSync(new URL(name, import.meta.url), JSON.stringify(event), {mode:0o600}) } catch {}
    }
  })
  const reply = (code, msg) => {
    res.writeHead(code, {'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store'})
    res.end(msg)
  }
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, {'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY','Cache-Control':'no-store'})
    return res.end(page)
  }
  if (req.method !== 'POST' || !['/open','/control','/netflix'].includes(req.url)) return reply(404, '无此操作')
  if (req.headers.authorization !== 'Bearer ' + key) return reply(403, '配对码不正确，请重新输入')
  let data = ''
  try {
    for await (const chunk of req) {
      if (data.length + chunk.length > 8192) return reply(413, '分享文字过长')
      data += chunk.toString('latin1')
    }
    const value = Buffer.from(data, 'latin1').toString('utf8')
    if (!profileConnected()) return reply(503, 'Mac 已收到，日常 Chrome 扩展尚未连接，请稍后重试')
    if (req.url === '/netflix') {
      if (['up','down','left','right','select','return'].includes(value)) return reply(200,await profileCommand('browse-recommendations',value))
      if (value && !/^[0-9a-f-]{36}$/.test(value)) return reply(400,'无效选项')
      return reply(200, await profileCommand('netflix-page',value))
    }
    if (req.url === '/control') {
      if (!['pause','resume','back','forward','fullscreen'].includes(value)) return reply(400,'未知播放指令')
      return reply(200, await profileCommand(value))
    }
    const url = target(value)
    return reply(200, await profileCommand('open', url))
  } catch (error) { reply(400, error.message) }
}).listen(17836, host)
