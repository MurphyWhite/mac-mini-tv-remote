import { operate } from './player.js'
import { browseRecommendations } from './recommendations.js'
import { netflixPage } from './netflix.js'
let socket
// The top layer keeps the player above the page even without a fullscreen gesture.
function biliTheater(enabled) {
  if (!location.hostname.endsWith('.bilibili.com')) return false
  const marker = 'data-livingroom-player'
  if (!enabled) {
    const player = document.querySelector('[' + marker + ']')
    if (player) {
      player.hidePopover()
      player.removeAttribute('popover')
      player.removeAttribute(marker)
    }
    document.getElementById('livingroom-player-style')?.remove()
    return false
  }
  const videos = [...document.querySelectorAll('video')]
  const area = v => v.clientWidth * v.clientHeight
  const player = videos.sort((a,b)=>area(b)-area(a))[0]
  if (!player || player.hasAttribute('popover')) return false
  const style = document.createElement('style')
  style.id = 'livingroom-player-style'
  style.textContent = '[' + marker + ']:popover-open{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0!important;padding:0!important;border:0!important;background:black!important;object-fit:contain!important}'
  document.head.append(style)
  player.setAttribute(marker,'')
  player.setAttribute('popover','manual')
  player.showPopover()
  return player.matches(':popover-open') && player.clientWidth >= innerWidth - 2 && player.clientHeight >= innerHeight - 2
}
async function handle({action,url}) {
  let {tabId} = await chrome.storage.session.get('tabId')
  let tab
  if (tabId) try { tab = await chrome.tabs.get(tabId) } catch {}
  if (action === 'open') {
    // A tab navigated away from the allowed sites belongs to the user again.
    if (tab?.url && !tab.pinned) tab = await chrome.tabs.update(tabId,{url,active:true})
    else tab = await chrome.tabs.create({url,active:true})
    await chrome.storage.session.set({tabId:tab.id})
    await chrome.windows.update(tab.windowId,{focused:true})
    return '已在当前 Chrome 中打开'
  }
  if (!tab?.url) throw Error('请先从手机发送视频链接')
  if (action === 'browse-recommendations') {
    if (!/^https:\/\/(www\.)?netflix\.com\//.test(tab.url)) throw Error('请先点 Netflix 打开首页')
    const [response]=await chrome.scripting.executeScript({target:{tabId},func:browseRecommendations,args:[url]})
    return response?.result || '页面已切换，请查看电视'
  }
  if (action === 'netflix-page') {
    if (!/^https:\/\/(www\.)?netflix\.com\//.test(tab.url)) throw Error('请先打开 Netflix')
    const [page] = await chrome.scripting.executeScript({target:{tabId},func:netflixPage,args:[url || '']})
    if (!page?.result && url) throw Error('页面已变化，请刷新后确认')
    return page.result
  }
  if (action === 'fullscreen') {
    const window = await chrome.windows.get(tab.windowId)
    await chrome.tabs.update(tab.id,{active:true})
    const [{result:full}] = await chrome.scripting.executeScript({target:{tabId},func:()=>Boolean(document.fullscreenElement)})
    if (!full && window.state === 'fullscreen') {
      await chrome.scripting.executeScript({target:{tabId},func:biliTheater,args:[false]})
      await chrome.windows.update(tab.windowId,{state:'normal'})
      return '已退出全屏'
    }
    if (!full) {
      const [{result:video}] = await chrome.scripting.executeScript({target:{tabId},func:()=>Array.from(document.querySelectorAll('video')).some(v=>v.getBoundingClientRect().width>0)})
      if (!video) throw Error('当前页面没有可控制的视频')
    }
  }
  const [response] = await chrome.scripting.executeScript({target:{tabId},world:'MAIN',func:operate,args:[action]})
  if (typeof response.result === 'string') return response.result
  if (action === 'fullscreen') {
    await chrome.windows.update(tab.windowId,{state:'fullscreen',focused:true})
    const [theater] = await chrome.scripting.executeScript({target:{tabId},func:biliTheater,args:[true]})
    return theater.result ? '已进入播放器全屏' : '已进入浏览器全屏'
  }
  throw Error('播放器未执行指令，请确认视频已加载')
}
function connect() {
  if (socket && socket.readyState < WebSocket.CLOSING) return
  const ws = socket = new WebSocket('ws://127.0.0.1:17837')
  const heartbeat = setInterval(()=>{if(ws.readyState===WebSocket.OPEN) ws.send('{}')},20000)
  ws.onclose = () => { clearInterval(heartbeat); setTimeout(connect,3000) }
  ws.onmessage = async event => {
    const command = JSON.parse(event.data)
    const reply = {id:command.id}
    try { reply.result = await handle(command) }
    catch (err) {reply.error = err.message}
    if (ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify(reply))
  }
}
chrome.alarms.onAlarm.addListener(connect)
chrome.alarms.create('reconnect',{periodInMinutes:1})
connect()
