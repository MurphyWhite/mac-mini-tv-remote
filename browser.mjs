import { chromium } from 'playwright-core'
import { fileURLToPath } from 'node:url'
import { control } from './playback.mjs'

let session, current
async function start() {
  const dir = fileURLToPath(new URL('./ChromeProfile', import.meta.url))
  const context = await chromium.launchPersistentContext(dir, {
    executablePath:fileURLToPath(new URL('./chrome.command', import.meta.url)), headless:false, viewport:null, args:['--start-maximized']
  })
  current = context.pages()[0]
  context.on('page', page => { current = page })
  context.on('close', () => { current = undefined; session = undefined })
  return context
}
export async function openVideo(url) {
  session ??= start().catch(error => { session = undefined; throw error })
  const context = await session
  if (!current || current.isClosed()) current = await context.newPage()
  await current.bringToFront()
  await current.goto(url, {waitUntil:'commit',timeout:12000})
}
export const controlVideo = action => control(current, action)
