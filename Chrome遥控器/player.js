// Executed inside the dedicated playback tab.
export async function operate(action) {
    let v, largest = 0
    for (const candidate of document.querySelectorAll('video')) {
      const box = candidate.getBoundingClientRect()
      const area = box.width * box.height
      if (area > largest) { v = candidate; largest = area }
    }
    if (!v) throw Error('当前页面没有可控制的视频，请发送视频链接')
    if (action === 'pause') { v.pause(); return '已暂停' }
    if (action === 'resume') { await v.play(); return '已继续播放' }
    if (action === 'fullscreen') {
      if (document.fullscreenElement) { await document.exitFullscreen(); return '已退出全屏' }
      const container = v.closest('#movie_player, .bpx-player-container, .watch-video') || v
      await container.requestFullscreen()
      return '已进入全屏'
    }
    if (!v.seekable.length) throw Error('当前视频暂不支持跳转')
    const start = v.seekable.start(0), end = v.seekable.end(v.seekable.length - 1)
    const next = Math.min(end, Math.max(start, v.currentTime + (action === 'back' ? -10 : 10)))
    // Netflix synchronizes seeking through its player controller when available.
    const api = location.hostname.endsWith('.netflix.com') && window.netflix?.appContext?.state?.playerApp?.getAPI?.()?.videoPlayer
    const player = api && api.getVideoPlayerBySessionId(api.getAllPlayerSessionIds()[0])
    if (player) player.seek(next * 1000)
    else v.currentTime = next
    return '跳转至 ' + Math.floor(next / 60) + ':' + String(Math.floor(next % 60)).padStart(2, '0')
}
