import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {chromium} from 'playwright-core'
import {installVideoRemote} from './Chrome遥控器/video-remote.js'

test('TV remote selects real thumbnails, keeps focus, and controls the main video',async()=>{
  const browser=await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    for (const site of ['bilibili','youtube']) {
      const page=await browser.newPage()
      const path=site==='bilibili'?'/video/BV':'/watch?v='
      const cards=[1,2,3,4].map(n=>`<div><a href="${path}${n}" target="_blank">cover</a><a href="${path}${n}&extra">title</a></div>`).join('')
      await page.route('**/*',route=>route.fulfill({contentType:'text/html',body:`<style>main{display:grid;grid-template-columns:200px 200px}a{display:block;width:180px;height:100px} a+a{height:24px}</style><main>${cards}</main>`}))
      await page.goto('https://www.'+site+'.com/')
      await page.evaluate(installVideoRemote)
      const key=value=>page.evaluate(k=>globalThis.macTVVideo(k),value)
      assert.equal(await key('right'),'ok')
      await key('down')
      const selected=await key('select')
      assert.equal(selected.url, page.url().slice(0,-1)+path+'4')
      assert.deepEqual(await key('select'),selected)
      assert.equal(await key('return'),'home')
      await page.goto(selected.url)
      await page.evaluate(()=>{
        document.body.innerHTML='<video width="60" height="40"></video><div id="movie_player"><video width="640" height="360"></video></div>'
        const v=document.querySelector('div video')
        let paused=true
        Object.defineProperties(v,{paused:{get:()=>paused},duration:{value:120},currentTime:{value:18,writable:true}})
        v.play=async()=>{paused=false}
        v.pause=()=>{paused=true}
      })
      await page.evaluate(installVideoRemote)
      await key('right')
      await key('select')
      assert.deepEqual(await page.evaluate(()=>{const v=document.querySelector('div video');return [v.paused,v.currentTime]}),[true,28])
      assert.equal(await key('return'),'back')
      await page.close()
    }
  } finally {await browser.close()}
})

test('YouTube with no recommendations has remote-accessible categories', async()=>{
  const browser=await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    const page=await browser.newPage()
    await page.route('https://www.youtube.com/',r=>r.fulfill({contentType:'text/html',body:'<main></main>'}))
    await page.goto('https://www.youtube.com/')
    await page.evaluate(installVideoRemote)
    const key=k=>page.evaluate(v=>globalThis.macTVVideo(v),k)
    await key('right')
    assert.match((await key('select')).category,/^https:\/\/www.youtube.com\/results\?search_query=/)
    assert.equal(await key('return'),'home')
  } finally {await browser.close()}
})
