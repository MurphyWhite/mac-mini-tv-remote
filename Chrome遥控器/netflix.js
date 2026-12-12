// Runs in Chrome's isolated extension world on the paired Netflix playback tab.
export function netflixPage(choice) {
  if (!['www.netflix.com','netflix.com'].includes(location.hostname)) throw Error('请先打开 Netflix')
  const ids = globalThis.netflixRemoteIds ??= new WeakMap()
  const items = []
  const seen = new Set()
  let selected
  const text = el => (el?.getAttribute('aria-label') || el?.innerText || el?.getAttribute('alt') || '').trim()
  function add(el, group, name, activate = () => el.click()) {
    const label = name.replace(/\s+/g,' ').trim().slice(0,140)
    if (!label || !el.getClientRects().length || el.closest('[hidden],[inert]') || el.disabled) return
    const signature = group + '/' + label
    if (seen.has(signature) || items.length >= 120) return
    seen.add(signature)
    let record = ids.get(el)
    if (!record || record.signature !== signature) {
      record = {signature,id:crypto.randomUUID()}
      ids.set(el,record)
    }
    items.push({id:record.id,group,label})
    if (choice === record.id) selected = activate
  }
  const chooser = [...document.querySelectorAll('h1,h2')].some(el => /选择当前用户|選擇使用者|誰在觀賞|谁在观看|who.s watching/i.test(el.textContent))
  const profiles = chooser ? [...document.querySelectorAll('button,[role=button]')].filter(el=>! /manage|add profile|管理|新增|添加/i.test(text(el))) : document.querySelectorAll('.profile-link, [data-uia^="action-select-profile"], [data-uia^="profile-button"]')
  for (const el of profiles) add(el,'选择用户',text(el.querySelector('.profile-name')) || text(el))
  const modal = [...document.querySelectorAll('.previewModal--container, [role="dialog"]')].find(el=>el.clientWidth && el.clientHeight && el.children.length)
  const root = modal || document
  if (!items.length) {
    for (const el of root.querySelectorAll('button, [role="button"], [role="option"], .dropdown-menu li, a[href*="/watch/"]')) {
      const label = text(el)
      const hint = (el.dataset.uia || '') + ' ' + label
      if (/skip-intro|skip-recap|next-episode|跳过片头|跳過片頭|跳过回顾|跳過回顧|下一集|skip intro|skip recap|next episode/i.test(hint)) add(el,'播放提示',label || (/next/.test(hint)?'下一集':'跳过片头'))
      else if (modal && /dropdown-menu-trigger-button|season-selector|dropdown-toggle/i.test(hint)) add(el,'选择季','切换季 · '+(el.innerText.trim() || '查看各季'))
      else if (modal && /播放|继续观看|繼續觀看|^play$|^resume/i.test(label)) add(el,'播放',label)
      else if (/show more episodes|显示更多剧集|顯示更多|展开全部|expand-button|episode-list-expander/i.test(hint)) add(el,'选集',label || '显示更多剧集')
    }
    if (modal) {
      for (const menu of root.querySelectorAll('[role="menu"], [role="listbox"]')) {
        for (const el of menu.querySelectorAll('li, [role^="menuitem"], [role="option"]')) add(el,'选择季',el.innerText)
      }
    }
    for (const el of root.querySelectorAll('.episodeSelector .titleCardList--container, [data-uia^="episode-item"], .episode-item')) {
      const num = text(el.querySelector('.titleCard-title_index'))
      const name = text(el.querySelector('.titleCard-title_text, .episode-title')) || text(el).split('\n').slice(0,3).join(' ')
      add(el,'选集',[num,name].filter(Boolean).join(' · '))
    }
    if (!modal && !location.pathname.includes('/watch/')) {
      for (const el of document.querySelectorAll('a[href*="/watch/"], a[href*="/title/"], a[href*="jbv="]')) {
        const url = new URL(el.href)
        const id = url.searchParams.get('jbv') || url.pathname.match(/\/(?:watch|title)\/(\d+)/)?.[1]
        const label = text(el) || text(el.querySelector('img[alt]')) || text(el.querySelector('.fallback-text'))
        if (id && /^\d+$/.test(id)) add(el,'选剧',label,()=>location.assign('/browse?jbv='+id))
      }
    }
  }
  if (choice) {
    if (!selected) throw Error('页面已变化，请刷新列表后重选')
    selected()
  }
  const login = location.pathname.includes('/login')
  return JSON.stringify({items,message:login?'请先在 Mac 上登录 Netflix':items.length?'':'当前没有可选项目，等待 Netflix 页面更新'})
}
