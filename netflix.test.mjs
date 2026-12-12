import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { netflixPage } from './Chrome遥控器/netflix.js'

test('Netflix actions follow the current page and reject an expired choice', async () => {
  const browser = await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    const page = await browser.newPage()
    await page.route('https://www.netflix.com/watch/1', route => route.fulfill({
      contentType:'text/html; charset=utf-8', body:'<button data-uia="player-skip-intro" onclick="this.remove()">跳过简介</button><button aria-label="下一集"></button>'
    }))
    await page.goto('https://www.netflix.com/watch/1')
    const read = async id => JSON.parse(await page.evaluate(netflixPage,id))
    const {items} = await read('')
    assert.deepEqual(items.map(i=>i.label),['跳过简介','下一集'])
    await read(items[0].id)
    assert.deepEqual((await read('')).items.map(i=>i.label),['下一集'])
    await assert.rejects(read(items[0].id), /页面已变化/)
  } finally { await browser.close() }
})

test('direction pad changes cards and rows, opens details, and returns', async () => {
  const { browseRecommendations } = await import('./Chrome遥控器/recommendations.js')
  const browser = await chromium.launch({executablePath:resolve('chrome.command')})
  try {
    const page=await browser.newPage()
    const rows=['Drama','Comedy'].map((genre,i)=>`<div class="lolomoRow"><h2>${genre}</h2><div class="slider">${['A','B'].map((title,j)=>`<a href="/browse?jbv=${10*i+j+1}" onclick="event.preventDefault();document.querySelector('dialog').showModal()">${title}</a>`).join(' ')}</div></div>`).join('')
    await page.route('https://www.netflix.com/browse',route=>route.fulfill({contentType:'text/html',body:rows+'<dialog role="dialog"><button aria-label="Close" onclick="this.parentElement.close()">Close</button></dialog>'}))
    await page.goto('https://www.netflix.com/browse')
    const move=command=>page.evaluate(browseRecommendations,command)
    for(const [command,expected] of [['right','Drama · A'],['right','Drama · B'],['down','Comedy · B'],['left','Comedy · A'],['up','Drama · A'],['select','已打开 A'],['return','已返回推荐']]) assert.equal(await move(command),expected)
  } finally {await browser.close()}
})
