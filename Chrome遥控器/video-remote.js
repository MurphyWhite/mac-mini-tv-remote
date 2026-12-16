// Injected in Chrome's isolated world, only in MacTV's two managed tabs.
export function installVideoRemote() {
  if (globalThis.macTVVideo || !document.documentElement) return
  const youtube = location.hostname.endsWith('.youtube.com')
  const playing = () => /^\/(watch|shorts|video|bangumi\/play)\b/.test(location.pathname)
  const style = document.createElement('style')
  style.textContent = `
    #mactv-ring {position:fixed;pointer-events:none;z-index:2147483646;border:5px solid white;
      box-sizing:border-box;border-radius:16px;box-shadow:0 0 0 4px #168cff,0 8px 28px #0009}
    #mactv-hint {position:fixed;bottom:6vh;left:50%;transform:translateX(-50%);background:#111e;
      color:white;font:600 clamp(18px,1.6vw,46px) system-ui;padding:.6em 1.2em;border-radius:2em;
      z-index:2147483647;pointer-events:none;white-space:nowrap;max-width:82vw;text-overflow:ellipsis;overflow:hidden}
    [data-mactv-screen]:popover-open {position:fixed!important;inset:0!important;margin:0!important;
      width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;
      background:black!important;padding:0!important;border:0!important;overflow:hidden!important}
    [data-mactv-screen] video, video[data-mactv-screen] {width:100vw!important;height:100vh!important;
      object-fit:contain!important;position:absolute!important;inset:0!important}
    [data-mactv-screen] .html5-video-container,[data-mactv-screen] .bpx-player-video-area,
    [data-mactv-screen] .bpx-player-video-wrap {width:100%!important;height:100%!important}
  `
  document.documentElement.append(style)
  const ring = document.createElement('div')
  ring.id = 'mactv-ring'
  ring.hidden = true
  const hint = document.createElement('div')
  hint.id = 'mactv-hint'
  hint.hidden = true
  document.documentElement.append(ring,hint)
  let timer, selected, currentVideo, screen
  function notify(text) {
    clearTimeout(timer)
    const parent = screen?.isConnected && screen.tagName !== 'VIDEO' ? screen : document.documentElement
    parent.append(hint)
    hint.textContent = text
    hint.hidden = false
    timer = setTimeout(()=>hint.hidden=true,1600)
  }
  function cards() {
    const links = youtube ? 'a[href*="/watch?"],a[href*="/shorts/"]'
      : 'a[href*="/video/"],a[href*="/bangumi/play/"]'
    const unique = new Map()
    for (const el of document.querySelectorAll(links)) {
      const url = new URL(el.href)
      if (url.protocol !== 'https:' || !url.hostname.endsWith(youtube ? '.youtube.com' : '.bilibili.com')) continue
      const id = youtube && url.pathname === '/watch' ? url.searchParams.get('v') : url.pathname
      if (!id || !/^\/(watch$|shorts\/|video\/|bangumi\/play\/)/.test(url.pathname)) continue
      const image = el.querySelector('img')
      const target = image?.clientWidth >= 100 ? image : el
      const b = target.getBoundingClientRect()
      if (b.width < 90 || b.height < 48 || b.left < -5 || b.right > innerWidth+5) continue
      if (unique.has(id) && unique.get(id).area >= b.width*b.height) continue
      unique.set(id,{id,el:target,url:url.href,area:b.width*b.height,x:b.left+b.width/2,y:b.top+b.height/2})
    }
    return [...unique.values()].sort((a,b)=>a.y-b.y || a.x-b.x)
  }
  function draw() {
    if (!selected?.el.isConnected || playing()) { ring.hidden = true; return }
    const b = selected.el.getBoundingClientRect()
    ring.hidden = false
    Object.assign(ring.style,{left:b.left-3+'px',top:b.top-3+'px',width:b.width+6+'px',height:b.height+6+'px'})
  }
  function focus(card) {
    selected = card
    const b = card.el.getBoundingClientRect()
    if (b.top < 85 || b.bottom > innerHeight-35) card.el.scrollIntoView({block:'center',behavior:'instant'})
    draw()
  }
  const topics = ['自然风光','音乐现场','美食','旅行','科技','纪录片']
  const menu = document.createElement('div')
  menu.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0b101be8;color:white;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4vh;font:600 2vw system-ui;backdrop-filter:blur(24px)'
  const row = document.createElement('div')
  row.style.cssText = 'display:flex;gap:1vw'
  const heading = document.createElement('div')
  heading.textContent = 'YouTube · 选择分类'
  menu.append(heading,row)
  let topic = 0
  function showTopics() {
    ring.hidden = true
    row.replaceChildren(...topics.map((label,i)=>{
      const item = document.createElement('div')
      item.textContent = label
      item.style.cssText = 'padding:1.4vw 1.7vw;border-radius:1vw;background:'+(i===topic?'white;color:#111;transform:scale(1.08)':'#ffffff26')
      return item
    }))
    document.documentElement.append(menu)
  }
  function chooseTopic(key,list) {
    if (key === 'return' || (key === 'down' && list.length)) {
      menu.remove()
      if (!list.length || (key === 'return' && location.pathname === '/results')) return 'home'
      focus(list.find(c=>c.id===selected?.id) || list[0])
      return 'ok'
    }
    if (key === 'select') return {category:'https://www.youtube.com/results?search_query='+encodeURIComponent(topics[topic])}
    if (key === 'right') topic = Math.min(topics.length-1,topic+1)
    if (key === 'left') topic = Math.max(0,topic-1)
    showTopics()
    return 'ok'
  }
  function browse(key) {
    const list = cards()
    if (youtube && (menu.isConnected || !list.length)) return chooseTopic(key,list)
    if (key === 'return') {
      if (youtube && location.pathname === '/results') { showTopics(); return 'ok' }
      return 'home'
    }
    const current = list.find(c=>c.id === selected?.id) || list.find(c=>c.y>70 && c.y<innerHeight) || list[0]
    if (!current) { notify('等待视频列表加载…'); return 'empty' }
    if (key === 'select') {
      focus(current)
      return {url:current.url}
    }
    let next = current, best = Infinity
    for (const card of list) {
      const dx = card.x-current.x, dy = card.y-current.y
      const forward = {left:-dx,right:dx,up:-dy,down:dy}[key]
      const cross = ['left','right'].includes(key) ? Math.abs(dy) : Math.abs(dx)
      if (forward < 40 || cross > forward*1.3) continue
      const score = forward+cross*2.5
      if (score < best) { best = score; next = card }
    }
    if (youtube && key === 'up' && next === current) { showTopics(); return 'ok' }
    if (key === 'down' && next === current) {
      window.scrollBy(0,innerHeight*0.65)
      draw()
      return 'ok'
    }
    focus(next)
    return 'ok'
  }
  function setupPlayer() {
    const area = v=>v.clientWidth*v.clientHeight
    const video = [...document.querySelectorAll('video')].filter(area).sort((a,b)=>area(b)-area(a))[0]
    if (!video) return
    if (video !== currentVideo) {
      currentVideo = video
      screen = video.closest('#movie_player,.bpx-player-container,.bpx-player-video-area,#bilibili-player') || video
      if (!screen.hasAttribute('popover')) {
        screen.setAttribute('popover','manual')
        screen.setAttribute('data-mactv-screen','')
        screen.showPopover()
        window.dispatchEvent(new Event('resize'))
      }
      if (video.paused) video.play().catch(()=>notify('按确定播放'))
    }
    return video
  }
  globalThis.macTVVideo = async key=>{
    if (!playing()) return browse(key)
    if (key === 'return') { currentVideo?.pause(); return 'back' }
    const video = setupPlayer()
    if (!video) { notify('正在加载视频…'); return 'loading' }
    if (key === 'select') {
      const skip = document.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern')
      if (skip?.getClientRects().length) { skip.click(); return 'ok' }
      if (video.paused) {
        video.play().then(()=>notify('▶  播放')).catch(()=>notify('播放失败，请稍后重试'))
      } else { video.pause(); notify('Ⅱ  暂停') }
    } else if (key === 'left' || key === 'right') {
      const delta = key === 'left' ? -10 : 10
      video.currentTime = Math.max(0,Math.min(video.duration || Infinity,video.currentTime+delta))
      notify(delta > 0 ? '快进 10 秒' : '快退 10 秒')
    } else if (key === 'up' || key === 'down') {
      video.muted = false
      video.volume = Math.min(1,Math.max(0,video.volume+(key === 'up' ? 0.1 : -0.1)))
      notify('音量 '+Math.round(video.volume*100)+'%')
    }
    return 'ok'
  }
  function refresh() {
    if (document.hidden || menu.isConnected || !document.documentElement) return
    if (playing()) { ring.hidden = true; setupPlayer(); return }
    if (selected?.el.isConnected && selected.el.clientWidth) draw()
    else {
      const list = cards()
      const first = list.find(c=>c.id === selected?.id) || list.find(c=>c.y>70 && c.y<innerHeight)
      if (first) focus(first)
      else if (youtube && !list.length && performance.now()>6000) showTopics()
    }
  }
  window.addEventListener('scroll',draw,true)
  window.addEventListener('resize',draw)
  document.addEventListener('visibilitychange',refresh)
  setInterval(refresh,750)
  refresh()
}
