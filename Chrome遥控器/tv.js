// Runs only inside the MacTV window. Keep text input and site shortcuts available.
export function installKeys() {
  if (globalThis.macTVKeys) return
  globalThis.macTVKeys = true
  const keys = {ArrowUp:'up', ArrowDown:'down', ArrowLeft:'left', ArrowRight:'right',
    Enter:'select', Escape:'return', Backspace:'return', Home:'home'}
  window.addEventListener('keydown', e=>{
    const key = keys[e.key]
    if (!key || e.metaKey || e.ctrlKey || e.altKey || e.target.isContentEditable ||
      e.target.matches('input,textarea,select')) return
    e.preventDefault()
    e.stopImmediatePropagation()
    chrome.runtime.sendMessage({key}).catch(()=>{})
  },true)
}

export function tvKey(key) {
  const netflix = location.hostname.endsWith('netflix.com')
  const playing = /^\/(watch|video|bangumi\/play|shorts)\b/.test(location.pathname)
  const video = [...document.querySelectorAll('video')].find(v=>v.clientWidth && v.clientHeight)
  const dialog = [...document.querySelectorAll('.previewModal--container,[role="dialog"]')].find(el=>el.clientWidth && el.clientHeight && el.children.length)
  if (netflix && location.pathname === '/browse' && !document.querySelector('.profile-gate-container')) {
    if (dialog && key === 'select') {
      const play=dialog.querySelector('a[href*="/watch/"],button[data-uia*="play"],button[aria-label="播放"]')
      if (play) { play.click(); return }
    }
    if (dialog && key === 'return') return 'recommendations'
    if (!dialog && key !== 'return' && document.querySelector('a[href*="jbv="]')) return 'recommendations'
  }
  if (key === 'return') {
    if (document.fullscreenElement) { document.exitFullscreen(); return }
    if (['/','/browse','/browse/'].includes(location.pathname) && !location.search) return 'home'
    if (history.length > 1) history.back()
    else location.assign(netflix ? '/browse' : '/')
    return
  }
  if (playing && video) {
    if(key === 'select') return video.paused ? video.play() : video.pause()
    if(key === 'left' || key === 'right') video.currentTime += key === 'left' ? -10 : 10
    if(key === 'up' || key === 'down') video.volume = Math.min(1,Math.max(0,video.volume+(key === 'up' ? .1 : -.1)))
    return
  }
  const selector = netflix ? '.profile-link, a[href*="/watch/"], a[href*="jbv="], button[data-uia*="play"]'
    : 'a[href*="/video/"],a[href*="/bangumi/play/"],a[href*="/watch?"]'
  const seen = new Set()
  const cards = []
  for (const el of (dialog || document).querySelectorAll(selector)) {
    const box = el.getBoundingClientRect()
    if (box.width < 35 || box.height < 20 || box.right < 0 || box.left > innerWidth || seen.has(el.href)) continue
    seen.add(el.href)
    cards.push({el,x:box.left+box.width/2,y:box.top+box.height/2})
  }
  if(!cards.length) return 'empty'
  const current = cards.find(c=>c.el.hasAttribute('data-mactv'))
  let next = current || cards.find(c=>c.y>0 && c.y<innerHeight) || cards[0]
  if(key === 'select') {
    const link = next.el
    if (link.href && link.target === '_blank') location.assign(link.href)
    else link.click()
    return
  }
  if(current) {
    let best = Infinity
    for(const c of cards) {
      const dx=c.x-current.x, dy=c.y-current.y
      const forward={left:-dx,right:dx,up:-dy,down:dy}[key]
      const cross=['left','right'].includes(key)?Math.abs(dy):Math.abs(dx)
      const score=forward+cross*3
      if(forward>18 && score<best) { next=c; best=score }
    }
  }
  if(!document.getElementById('mactv-style')) {
    const style=document.createElement('style')
    style.id='mactv-style'
    style.textContent='[data-mactv]{outline:5px solid white!important;box-shadow:0 0 0 8px #269fff!important;border-radius:10px!important;position:relative;z-index:3}'
    document.head.append(style)
  }
  current?.el.removeAttribute('data-mactv')
  next.el.setAttribute('data-mactv','')
  next.el.scrollIntoView({block:'center',inline:'nearest'})
}
