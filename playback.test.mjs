import { fileURLToPath } from 'node:url'
import test from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { control } from './playback.mjs'

test('controls a playing HTML media element in Chrome', async () => {
  const browser = await chromium.launch({executablePath:fileURLToPath(new URL('./chrome.command', import.meta.url)),headless:true})
  try {
    const page = await browser.newPage()
    await page.route('http://localhost/test', route => route.fulfill({contentType:'text/html',body:'<!doctype html><title>Playback test</title>'}))
    await page.goto('http://localhost/test')
    await page.setContent('<video width="400" height="240" muted></video>')
    await page.evaluate(async () => {
      // A 30-second silent PCM track exercises the native media timeline offline.
      const bytes = new Uint8Array(44 + 240000)
      const data = new DataView(bytes.buffer)
      for (const [pos, word] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])
        bytes.set(new TextEncoder().encode(word), pos)
      for (const [pos,num] of [[4,bytes.length-8],[16,16],[24,8000],[28,8000],[40,240000]])
        data.setUint32(pos,num,true)
      for (const [pos,num] of [[20,1],[22,1],[32,1],[34,8]]) data.setUint16(pos,num,true)
      const video = document.querySelector('video')
      video.src = URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}))
      await video.play()
    })
    const video = page.locator('video')
    await control(page,'pause')
    assert.equal(await video.evaluate(v=>v.paused),true)
    await control(page,'forward')
    assert.ok(await video.evaluate(v=>v.currentTime>=10))
    await control(page,'back')
    assert.ok(await video.evaluate(v=>v.currentTime<1))
    await control(page,'resume')
    assert.equal(await video.evaluate(v=>v.paused),false)
    for (const expected of [true,false]) {
      await control(page,'fullscreen')
      assert.equal(await page.evaluate(()=>!!document.fullscreenElement),expected)
    }
    await page.setContent('<p>Directory</p>')
    await assert.rejects(control(page,'pause'),/视频/)
  } finally { await browser.close() }
})
