import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {chromium} from 'playwright-core'

test('mobile tabs keep long Netflix lists scrollable and reuse updated actions',async()=>{
  const browser=await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:375,height:667}})
    const origin='http://127.0.0.1:17836/'
    let version=0, chosen=''
    await page.route('**/*',route=>{
      const req=route.request()
      if(req.url()===origin) return route.fulfill({contentType:'text/html; charset=utf-8',body:readFileSync('remote.html')})
      if(req.postData()) chosen=req.postData()
      const items=Array.from({length:120},(_,i)=>({id:version+'-'+i,group:'选集',label:'第 '+i+' 集 '+(i===2?'A'.repeat(140):'')}))
      return route.fulfill({json:{items,message:''}})
    })
    await page.addInitScript(()=>localStorage.setItem('remoteKey','mock'))
    await page.goto(origin)
    assert.equal(await page.getByRole('tab').count(),4)
    await page.getByRole('tab',{name:'Netflix'}).tap()
    await page.locator('#options button').last().waitFor()
    assert.equal(await page.locator('#options').evaluate(el=>el.scrollHeight<=el.clientHeight+1),true)
    await page.mouse.move(180,500)
    await page.mouse.wheel(0,1200)
    await page.waitForFunction(()=>scrollY>500,null,{timeout:2500})
    const offset=await page.evaluate(()=>scrollY)
    version++
    await page.evaluate(()=>refreshNetflix())
    assert.equal(await page.evaluate(()=>scrollY),offset)
    await page.getByRole('tab',{name:'遥控'}).tap()
    assert.equal(await page.evaluate(()=>scrollY),0)
    await page.getByRole('tab',{name:'Netflix'}).tap()
    assert.equal(await page.evaluate(()=>scrollY),offset)
    await page.locator('#options button').nth(40).tap()
    await page.waitForFunction(()=>document.querySelector('output').value.includes('已选择'),null,{timeout:2500})
    assert.equal(chosen,'1-40')
    for(const width of [320,390,430,844]){
      await page.setViewportSize({width,height:width===844?390:740})
      for(const tab of await page.getByRole('tab').all()){
        await tab.tap()
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
      }
    }
  } finally {await browser.close()}
})
