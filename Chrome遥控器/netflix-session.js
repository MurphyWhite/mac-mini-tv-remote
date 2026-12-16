export const isNetflix = url => /^https:\/\/(www\.)?netflix\.com\//i.test(url)
export const isWatch = url => isNetflix(url) && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?watch\/\d+(?:\/|$)/i.test(new URL(url).pathname)

export function findPlayback(tabs) {
  const players = tabs.filter(tab=>isWatch(tab.pendingUrl || tab.url))
  return players.find(tab=>tab.audible) || players.find(tab=>tab.active) || players[0]
}

export function serial() {
  let queue = Promise.resolve()
  return task=>{
    const result = queue.then(task)
    queue = result.catch(()=>{})
    return result
  }
}
