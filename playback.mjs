import { operate } from './Chrome遥控器/player.js'
const actions = new Set(['pause', 'resume', 'forward', 'back', 'fullscreen'])

export async function control(page, action) {
  if (!actions.has(action)) throw Error('未知播放指令')
  if (!page || page.isClosed()) throw Error('请先从手机打开一个视频')
  const session = await page.context().newCDPSession(page)
  try {
    const {result, exceptionDetails} = await session.send('Runtime.evaluate', {
      expression: '(' + operate.toString() + ')(' + JSON.stringify(action) + ')',
      userGesture:true, awaitPromise:true, returnByValue:true, timeout:5000
    })
    if (exceptionDetails) throw Error(exceptionDetails.exception?.description?.split('\n')[0] || '播放器执行失败')
    return result.value
  } finally { await session.detach() }
}

