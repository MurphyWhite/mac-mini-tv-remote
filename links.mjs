const sites = ['netflix.com', 'bilibili.com', 'b23.tv', 'bili2233.cn', 'youtu.be', 'youtube.com']
export function target(value) {
  if (value === 'netflix') return 'https://www.netflix.com/browse'
  if (value === 'bili') return 'https://www.bilibili.com/'
  const match = String(value).match(/https?:\/\/[^\s<>"【】，。]+/i)
  if (!match) throw Error('请粘贴视频链接或包含链接的分享文字')
  const url = new URL(match[0])
  if (!sites.some(site => url.hostname === site || url.hostname.endsWith('.' + site)) || url.username || url.password || url.port)
    throw Error('支持 Netflix、哔哩哔哩和 YouTube 的视频链接')
  url.protocol = 'https:'
  return url.href
}
