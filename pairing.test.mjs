import test from 'node:test'
import assert from 'node:assert/strict'
import {createPairing,authorized} from './phone-pairing.mjs'

test('scan and manual pairing are mutually exclusive, revocable and time limited',()=>{
  const service=createPairing()
  const key='test-key'
  const first=service.issue(key)
  assert.match(first.pin,/^\d{8}$/)
  assert.match(first.ticket,/^[\w-]{32}$/)
  const device=service.exchange(first.ticket,key)
  assert.ok(authorized(device,key))
  assert.ok(authorized(key,key))
  assert.ok(!authorized(device,'rotated-key'))
  assert.ok(!authorized(device+'x',key))
  assert.ok(!authorized(device,key,Date.now()+91*86400000))
  assert.equal(service.exchange(first.pin,key),null)
  const second=service.issue(key)
  assert.notEqual(second.ticket,first.ticket)
  assert.equal(service.exchange(first.ticket,key),null)
  assert.ok(authorized(service.exchange(second.pin,key),key))
  assert.equal(service.exchange(second.ticket,key),null)
  const expired=service.issue(key)
  assert.equal(service.exchange(expired.ticket,key,expired.expires),null)
  const closed=service.issue(key)
  service.cancel()
  assert.equal(service.exchange(closed.pin,key),null)
  const changed=service.issue(key)
  assert.equal(service.exchange(changed.ticket,'new-key'),null)
})
test('manual guesses are capped while QR continues to work',()=>{
  const service=createPairing()
  const {pin,ticket}=service.issue('key')
  for(let i=0;i<5;i++) service.exchange(pin==='00000000'?'11111111':'00000000','key')
  assert.equal(service.exchange(pin,'key'),null)
  assert.ok(service.exchange(ticket,'key'))
})

import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {readFileSync} from 'node:fs'

test('mobile scan clears the fragment, pairs once, persists and resists replay',async()=>{
  const browser=await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    const service=createPairing()
    const key='private-key'
    const {ticket}=service.issue(key)
    const page=await browser.newPage({viewport:{width:390,height:844}})
    const url='http://127.0.0.1:17836/'
    let moves=0
    await page.route('**/*',route=>{
      const req=route.request()
      const token=req.headers().authorization?.slice(7)
      if(req.url()===url) return route.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync('remote.html')})
      if(req.url()===url+'pair') {
        const device=service.exchange(token,key)
        return route.fulfill({status:device?200:403,body:device || '已过期'})
      }
      if(!authorized(token,key)) return route.fulfill({status:403})
      if(req.url()===url+'tv') moves++
      return route.fulfill({body:'{"items":[]}'})
    })
    await page.goto(url+'#pair='+ticket)
    await page.waitForFunction(()=>document.querySelector('output').value.includes('配对成功'),null,{timeout:5000})
    assert.equal(page.url(),url)
    assert.equal(await page.locator('#key').inputValue(),'')
    await page.reload()
    await page.locator('[data-tv=right]').click()
    await page.waitForFunction(()=>!document.querySelector('[data-tv=right]').disabled)
    assert.equal(moves,1)
    await page.goto('about:blank')
    await page.goto(url+'#pair='+ticket)
    await page.waitForFunction(()=>document.querySelector('output').value.includes('已过期'),null,{timeout:5000})
  } finally {await browser.close()}
})
