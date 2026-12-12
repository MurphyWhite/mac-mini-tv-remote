// Executed only in the paired tab, in Chrome's isolated world.
export async function browseRecommendations(command) {
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  if (!['netflix.com','www.netflix.com'].includes(location.hostname) || !/^\/browse\/?$/.test(location.pathname)) {
    if (command==='return' && location.hostname==='www.netflix.com') { location.assign('/browse'); return '已返回推荐' }
    return '请先点 Netflix 打开首页推荐'
  }
  const dialog = [...document.querySelectorAll('.previewModal--container,[role="dialog"]')].find(el=>el.clientWidth && el.clientHeight && el.children.length)
  if (dialog) {
    if (command === 'return') {
      const close = dialog.querySelector('[data-uia*="close"],button[aria-label*="关闭"],button[aria-label*="Close"]')
      if (close) { close.click(); return '已返回推荐' }
    }
    return '正在显示影片详情，点「返回推荐」继续浏览'
  }

  // Netflix uses different row components across homepage experiments.
  // Group the rendered title links by their vertical position on the page.
  const grouped = new Map()
  function rows() {
    grouped.clear()
    const bands = []
    const links = document.querySelectorAll('a[href*="jbv="]')
    for (const el of links) {
      const box = el.getBoundingClientRect()
      if (!box.width || !box.height) continue
      let category=el.parentElement
      while(category && !category.querySelector('h2,h3')) category=category.parentElement
      if(category && category.querySelectorAll('h2,h3').length===1){
        if(!grouped.has(category)) grouped.set(category,[])
        grouped.get(category).push(el)
        continue
      }
      const y = box.top + scrollY
      let band=bands.find(b=>Math.abs(b.y-y)<16)
      if (!band) { band={y,links:[]}; bands.push(band) }
      band.links.push(el)
    }
    for (const {links} of bands.sort((a,b)=>a.y-b.y)) {
      let row=links[0].parentElement
      while (row.parentElement && !row.contains(links.at(-1))) row=row.parentElement
      const section=row.closest('.lolomoRow,[data-list-context],section,[role="region"]')
      if(section && section.querySelector('a[href]') && !grouped.has(section)) row=section
      grouped.set(row,links)
    }
    return [...grouped.keys()]
  }
  function cards(row) {
    const viewport=row.getBoundingClientRect()
    return (grouped.get(row)||[]).flatMap(el => {
      const url = new URL(el.href)
      const id = url.searchParams.get('jbv') || url.pathname.match(/\/(?:watch|title)\/(\d+)/)?.[1]
      const box = el.getBoundingClientRect()
      const x = box.x + box.width / 2
      if (!id || !/^\d+$/.test(id) || !box.height || x < Math.max(0,viewport.left) || x >= Math.min(innerWidth,viewport.right)) return []
      const label = el.getAttribute('aria-label') || el.querySelector('img')?.alt || el.textContent.trim()
      return label ? [{el,id,label,x}] : []
    }).sort((a,b)=>a.x-b.x)
  }
  let state = globalThis.livingRoomBrowse
  let list = rows()
  let row = list.includes(state?.row) ? state.row : list.find(el=>cards(el).length)
  if (!row) return '推荐正在加载；如果电视显示用户列表，请先在手机选择用户'
  let visible = cards(row)
  let index = visible.findIndex(c=>c.id===state?.id)
  const hadSelection = state?.row===row && index >= 0
  if (!hadSelection) index=0
  if (command === 'select' && hadSelection) {
    const card = visible[index]
    const url = new URL(location.href)
    url.searchParams.set('jbv',card.id)
    // Use the site's detail link when present, preserving the home feed.
    if (new URL(card.el.href).searchParams.get('jbv')===card.id) card.el.click()
    else location.assign(url.href)
    return '已打开 '+card.label
  }
  if (hadSelection && ['up','down'].includes(command)) {
    let next = list[list.indexOf(row)+(command==='up'?-1:1)]
    if (!next && command==='down') {
      row.scrollIntoView({block:'start',behavior:'instant'})
      await pause(450)
      list=rows()
      next=list[list.indexOf(row)+1]
    }
    if (next) {
      next.scrollIntoView({block:'center',behavior:'instant'})
      let nextCards=cards(next)
      for(let tries=0;!nextCards.length && tries<12;tries++){await pause(100);nextCards=cards(next)}
      if (nextCards.length) {row=next;visible=nextCards;index=Math.min(index,visible.length-1)}
    }
  } else if (hadSelection && ['left','right'].includes(command)) {
    const forward=command==='right'
    const target=index+(forward?1:-1)
    if (visible[target]) index=target
    else {
      const region = row.closest('.lolomoRow,section,[role="region"]') || row.parentElement
      const handle=region.querySelector(forward?'.handleNext,[aria-label*="向右"],[aria-label*="下一页"],[aria-label*="Next page"]':'.handlePrev,[aria-label*="向左"],[aria-label*="上一页"],[aria-label*="Previous page"]')
      if (handle && handle.getClientRects().length) {
        const oldIds = visible.map(c=>c.id).join(',')
        handle.click()
        for(let tries=0;tries<12;tries++){
          await pause(100)
          if(cards(row).map(c=>c.id).join(',') !== oldIds) break
        }
        await pause(650)
        rows()
        visible=cards(row)
        index=forward?0:visible.length-1
      }
    }
  }
  const card=visible[index]
  if (!card) return '推荐正在更新，请再点一次'
  if (!document.getElementById('livingroom-focus-style')) {
    const style=document.createElement('style')
    style.id='livingroom-focus-style'
    style.textContent='[data-livingroom-focus]{outline:5px solid #fff!important;outline-offset:-5px!important;box-shadow:inset 0 0 0 9px #e50914!important;border-radius:5px!important;position:relative!important;z-index:2!important}[data-livingroom-focus]::after{content:"";position:absolute;inset:0;border:5px solid white;box-shadow:inset 0 0 0 3px #e50914;border-radius:5px;pointer-events:none}'
    document.head.append(style)
  }
  document.querySelector('[data-livingroom-focus]')?.removeAttribute('data-livingroom-focus')
  card.el.setAttribute('data-livingroom-focus','')
  row.scrollIntoView({block:'center',behavior:'instant'})
  globalThis.livingRoomBrowse={row,id:card.id}
  const heading=(row.querySelector('.rowTitle,h2,h3') || row.parentElement?.querySelector('h2,h3'))?.textContent?.trim() || '首页推荐'
  return heading+' · '+card.label
}
