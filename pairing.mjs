import { randomBytes } from 'node:crypto'
import { linkSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline/promises'
import { pathToFileURL } from 'node:url'
import { stdin, stdout } from 'node:process'

const keyFile = new URL('./pair.key', import.meta.url)
export function readKey(file = keyFile) {
  const key = readFileSync(file, 'utf8').trim()
  if (!key) throw Error('配对码为空，请在 Mac 上重新设置')
  return key
}

export function saveKey(key, file = keyFile, initial = false) {
  if (!/^[a-zA-Z0-9_-]{8,64}$/.test(key)) throw Error('请输入 8–64 位字母、数字、下划线或短横线')
  const temp = new URL('.pair-' + randomBytes(12).toString('hex'), file)
  writeFileSync(temp, key + '\n', {mode:0o600, flag:'wx'})
  try {
    if (initial) linkSync(temp, file)
    else renameSync(temp, file)
  } finally {
    try { unlinkSync(temp) } catch (e) { if (e.code !== 'ENOENT') throw e }
  }
}

export function ensureKey(file = keyFile) {
  try { return readKey(file) } catch (e) { if (e.code !== 'ENOENT') throw e }
  try { saveKey(randomBytes(8).toString('hex'), file, true) }
  catch (e) { if (e.code !== 'EEXIST') throw e }
  return readKey(file)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const rl = createInterface({input:stdin, output:stdout})
  try {
    const action = await rl.question('1 查看配对码   2 设置新码   3 生成随机新码   回车退出\n请选择：')
    if (action === '1') console.log('当前配对码：' + ensureKey())
    if (action === '2' || action === '3') {
      const key = action === '3' ? randomBytes(8).toString('hex') : await rl.question('新配对码（8–64 位字母或数字，可含 - 和 _）：')
      saveKey(key)
      console.log('新配对码：' + key + '\n在手机「手机配对」中输入后点「验证配对」。')
    }
  } catch (e) { console.error(e.message); process.exitCode=1 }
  finally {rl.close()}
}
