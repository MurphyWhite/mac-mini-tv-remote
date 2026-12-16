import {isNetflix,isWatch} from './netflix-session.js'

function describe(value) {
  if (!value?.startsWith('https://')) return
  const url = new URL(value)
  const path = url.pathname.replace(/\/+$/, '')
  if (isNetflix(value)) {
    const id = isWatch(value) && path.split('/').pop()
    return {site:'netflix',home:!path || path==='/browse',video:id,identity:id || url.href}
  }
  if (!/^(?:(?:www|m|search|live)\.)?bilibili\.com$/.test(url.hostname)) return
  let id = path.match(/^\/(?:video|bangumi\/play)\/([^/]+)$/)?.[1]
  if (id) id += ':'+(url.searchParams.get('p') || '1')
  if (url.hostname === 'live.bilibili.com' && /^\/\d+$/.test(path)) id='live'+path
  return {site:'bili',home:!path && /^(www\.)?bilibili\.com$/.test(url.hostname),video:id,identity:id || url.href}
}

export function matchTab(value,tabs,session) {
  const target = describe(value)
  if (!target) return
  let best
  for (const tab of tabs) {
    const current = describe(tab.pendingUrl || tab.url)
    if (current?.site !== target.site || tab.incognito) continue
    const exact = current.identity === target.identity
    const navigate = !target.home && !exact
    const managed = [session.tvPlayer,session.tvTab,session.tabId].includes(tab.id)
    if (navigate && (tab.pinned || (!managed && !current.home && target.site !== 'netflix'))) continue
    const score = (exact && !target.home ? 100 : 0) + (tab.audible ? 50 : 0)
      + (current.video ? 20 : 0) + (managed ? 8 : 0) + (exact ? 4 : 0) + (tab.active ? 1 : 0)
    if (!best || score>best.score) best={tab,navigate,score}
  }
  return best
}

export async function existingPage(value,session) {
  if (!describe(value)) return
  // During navigation the destination can be visible only as pendingUrl.
  return matchTab(value,await chrome.tabs.query({}),session)
}
