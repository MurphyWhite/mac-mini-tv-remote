import { existingPage } from './tab-reuse.js'
import { operate } from './player.js'
import { browseRecommendations } from './recommendations.js'
import { netflixPage } from './netflix.js'
import { installKeys, tvKey } from './tv.js'
import { findPlayback, isWatch, serial } from './netflix-session.js'
import { installVideoRemote } from './video-remote.js'

const videoSite = url => /^https:\/\/([\w-]+\.)*(youtube\.com|bilibili\.com)\//.test(url)
async function attach(tabId, url) {
  const target = {tabId}
  await chrome.scripting.executeScript({target,func:installKeys,injectImmediately:true})
  if (videoSite(url)) await chrome.scripting.executeScript({target,func:installVideoRemote,injectImmediately:true})
}

async function restoreFeed(feed, player) {
  await chrome.tabs.update(feed.id,{active:true})
  await chrome.storage.session.set({tabId:feed.id})
  await chrome.storage.session.remove('tvPlayer')
  const {borrowedPlayer} = await chrome.storage.session.get('borrowedPlayer')
  await chrome.storage.session.remove('borrowedPlayer')
  if (player && player.id === borrowedPlayer) {
    await pauseTab(player.id)
    await chrome.windows.update(feed.windowId,{focused:true})
    return
  }
  if (player && player.windowId === feed.windowId && !player.pinned && videoSite(player.url || player.pendingUrl))
    await chrome.tabs.remove(player.id).catch(()=>{})
}

const enqueue = serial()
function tvCommand(action,value) {
  return enqueue(()=>runTV(action,value))
}

// Session storage is cleared on an extension reload. Recover an existing player
// before either the phone or MacTV can create a second streaming session.
async function pauseTab(id) {
  await chrome.scripting.executeScript({target:{tabId:id},func:()=>{
    document.querySelectorAll('video').forEach(v=>v.pause())
  }}).catch(()=>{})
}

async function reusePage(url,tv) {
  const session = await chrome.storage.session.get(['tvTab','tvPlayer','tabId','borrowedTab'])
  const match = await existingPage(url,session)
  if (!match) return false
  const {tab,navigate} = match
  const {tvTab,tvPlayer} = session
  if (tvPlayer && tab.id !== tvPlayer) {
    const feed = await chrome.tabs.get(tvTab).catch(()=>null)
    const player = await chrome.tabs.get(tvPlayer).catch(()=>null)
    if (feed) await restoreFeed(feed,player)
  }
  if (tvTab && tab.id !== tvTab && tab.id !== tvPlayer) await pauseTab(tvTab)
  await chrome.tabs.update(tab.id,navigate ? {active:true,url} : {active:true})
  await chrome.windows.update(tab.windowId,{focused:true})
  await chrome.storage.session.set({tabId:tab.id})
  if (tab.id !== tvTab && tab.id !== tvPlayer) {
    await chrome.storage.session.set({borrowedTab:tab.id})
    if (tv || tvTab) await chrome.storage.session.set({tvTab:tab.id})
  }
  if (tv || tvTab) await attach(tab.id,tab.url).catch(()=>{})
  return true
}

async function runTV(action,value) {
  const {tvTab,tvPlayer,borrowedTab} = await chrome.storage.session.get(['tvTab','tvPlayer','borrowedTab'])
  let feed = tvTab && await chrome.tabs.get(tvTab).catch(()=>null)
  const player = tvPlayer && await chrome.tabs.get(tvPlayer).catch(()=>null)
  if (action === 'tv-open') {
    if (await reusePage(value,true)) return '已切换到已有页面'
    if (player && feed) await restoreFeed(feed,player)
    if (feed && feed.id === borrowedTab) {
      if (videoSite(feed.url)) await pauseTab(feed.id)
      if (isWatch(feed.url) && !feed.pinned) await chrome.tabs.update(feed.id,{url:'https://www.netflix.com/browse'})
      feed = null
    }
    await chrome.storage.session.remove('borrowedTab')
    if (feed?.url && !feed.pinned) {
      await chrome.tabs.update(tvTab,{url:value,active:true})
      await chrome.windows.update(feed.windowId,{focused:true,state:'fullscreen'})
    } else {
      const win = await chrome.windows.create({url:value,type:'normal',state:'fullscreen',focused:true})
      feed = win.tabs[0]
    }
    await chrome.storage.session.remove('tvPlayer')
    await chrome.storage.session.set({tvTab:feed.id,tabId:feed.id})
    return '已打开'
  }
  if (!feed && !tvTab) {
    const tabs = await chrome.tabs.query({url:['https://www.netflix.com/*','https://netflix.com/*']})
    feed = findPlayback(tabs)
    if (feed) {
      await chrome.storage.session.set({tvTab:feed.id,tabId:feed.id,borrowedTab:feed.id})
      await attach(feed.id,feed.url).catch(()=>{})
    }
  }
  if (!feed) return 'home'
  if (player && (value === 'return' || value === 'home')) {
    await restoreFeed(feed,player)
    return value === 'home' ? 'home' : '已返回列表'
  }
  const tab = player || feed
  const target = {tabId:tab.id}
  if(value === 'home') {
    if (isWatch(tab.url) && !tab.pinned) {
      await chrome.tabs.update(tab.id,{url:'https://www.netflix.com/browse'})
      return 'home'
    }
    await chrome.scripting.executeScript({target,func:()=>document.querySelectorAll('video').forEach(v=>v.pause())}).catch(()=>{})
    return 'home'
  }
  if (!tab.url) return 'home'
  if (videoSite(tab.url)) {
    const [reply] = await chrome.scripting.executeScript({target,func:key=>globalThis.macTVVideo?.(key),args:[value]})
    const result = reply?.result
    if (result?.category && !player && result.category.startsWith('https://www.youtube.com/results?search_query=')) {
      await chrome.tabs.update(feed.id,{url:result.category})
      return '已打开分类'
    }
    if (result?.url && !player && videoSite(result.url)) {
      const match = await existingPage(result.url,{})
      if (match && !match.navigate && match.tab.id !== feed.id) {
        const found = match.tab
        await chrome.tabs.update(found.id,{active:true})
        await chrome.windows.update(found.windowId,{focused:true})
        await chrome.storage.session.set({tvPlayer:found.id,borrowedPlayer:found.id,tabId:found.id})
        await attach(found.id,found.url)
        return '已切换到已有视频'
      }
      const opened = await chrome.tabs.create({windowId:feed.windowId,url:result.url,active:true})
      await chrome.storage.session.set({tvPlayer:opened.id,tabId:opened.id})
      return '已打开视频'
    }
    if (result === 'back') {
      if (tab.url.includes('.bilibili.com/')) await chrome.tabs.update(tab.id,{url:'https://www.bilibili.com/'})
      else await chrome.tabs.goBack(tab.id)
      return '已返回'
    }
    if (result === 'home') return 'home'
    if (!result) await attach(tab.id,tab.url)
    return '已操作'
  }
  const [{result}] = await chrome.scripting.executeScript({target,func:tvKey,args:[value]})
  if (result === 'recommendations') {
    const [reply] = await chrome.scripting.executeScript({target,func:browseRecommendations,args:[value]})
    return reply.result
  }
  if(result === 'home') return runTV('tv-key','home')
  return result || '已操作'
}
chrome.tabs.onUpdated.addListener(async (id,change,tab)=>{
  if(!change.status || !tab.url) return
  const {tvTab,tvPlayer} = await chrome.storage.session.get(['tvTab','tvPlayer'])
  if(id === tvTab || id === tvPlayer) await attach(id,tab.url).catch(()=>{})
})
chrome.tabs.onRemoved.addListener(async id=>{
  const {tvTab,tvPlayer} = await chrome.storage.session.get(['tvTab','tvPlayer'])
  if(id === tvPlayer) {
    await chrome.storage.session.remove('tvPlayer')
    if(tvTab) await chrome.storage.session.set({tabId:tvTab})
  }
  if(id === tvTab && socket?.readyState === WebSocket.OPEN) socket.send('{"home":true}')
})
chrome.runtime.onMessage.addListener(async ({key},sender)=>{
  const {tvTab,tvPlayer} = await chrome.storage.session.get(['tvTab','tvPlayer'])
  if (!sender.tab?.id || sender.tab.id !== (tvPlayer || tvTab)) return
  if(await tvCommand('tv-key',key) === 'home' && socket?.readyState === WebSocket.OPEN)
    socket.send('{"home":true}')
})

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
  if (action === 'tv-open' || action === 'tv-key') return tvCommand(action,url)
  let {tabId} = await chrome.storage.session.get('tabId')
  let tab
  if (tabId) try { tab = await chrome.tabs.get(tabId) } catch {}
  if (action === 'open') {
    if (await reusePage(url,false)) return '已切换到已有页面'
    const {tvPlayer,tvTab} = await chrome.storage.session.get(['tvPlayer','tvTab'])
    if (tvPlayer && tvPlayer === tab?.id) {
      const feed = await chrome.tabs.get(tvTab).catch(()=>null)
      if (feed) { await restoreFeed(feed,tab); tab = feed }
    }
    const {borrowedTab} = await chrome.storage.session.get('borrowedTab')
    if (tab && tab.id === borrowedTab) {
      if (videoSite(tab.url)) await pauseTab(tab.id)
      if (isWatch(tab.url) && !tab.pinned) await chrome.tabs.update(tab.id,{url:'https://www.netflix.com/browse'})
      tab = null
    }
    // A tab navigated away from the allowed sites belongs to the user again.
    if (tab?.url && !tab.pinned) tab = await chrome.tabs.update(tab.id,{url,active:true})
    else tab = await chrome.tabs.create({url,active:true})
    await chrome.storage.session.set({tabId:tab.id})
    await chrome.windows.update(tab.windowId,{focused:true})
    return '已在当前 Chrome 中打开'
  }
  if (!tab && !tabId && ['pause','resume','forward','back','fullscreen'].includes(action)) {
    tab = findPlayback(await chrome.tabs.query({url:['https://www.netflix.com/*','https://netflix.com/*']}))
    if (tab) {
      tabId = tab.id
      await chrome.storage.session.set({tabId,borrowedTab:tabId})
    }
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
  ws.onopen = () => ws.send('{"tv":true}')
  const heartbeat = setInterval(()=>{if(ws.readyState===WebSocket.OPEN) ws.send('{}')},20000)
  ws.onclose = () => { clearInterval(heartbeat); setTimeout(connect,3000) }
  ws.onmessage = async event => {
    const command = JSON.parse(event.data)
    const reply = {id:command.id}
    try {
      reply.result = command.action === 'open' ? await enqueue(()=>handle(command)) : await handle(command)
    }
    catch (err) {reply.error = err.message}
    if (ws.readyState===WebSocket.OPEN) ws.send(JSON.stringify(reply))
  }
}
chrome.alarms.onAlarm.addListener(connect)
chrome.alarms.create('reconnect',{periodInMinutes:1})
connect()
