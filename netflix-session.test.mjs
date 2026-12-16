import {test} from 'node:test'
import assert from 'node:assert/strict'
import {findPlayback, isWatch, serial} from './Chrome遥控器/netflix-session.js'

test('recover watch tab across extension reloads and ignore unrelated URLs',()=>{
  const old={id:1,url:'https://www.netflix.com/watch/123'}
  const current={id:2,url:'https://www.netflix.com/watch/456?t=5',audible:true}
  const browse={id:3,url:'https://www.netflix.com/browse'}
  assert.equal(findPlayback([browse,old,current]),current)
  assert.equal(findPlayback([old,browse]),old)
  assert.equal(findPlayback([browse]),undefined)
  assert.equal(isWatch('https://www.netflix.com.evil.com/watch/123'),false)
  assert.equal(isWatch('https://www.netflix.com/zh-cn/watch/123?x'),true)
})
test('phone and TV opens share one queue, including after failures',async()=>{
  const run=serial()
  let count=0,tab
  async function open(){
    if (tab) return tab
    await new Promise(resolve=>setImmediate(resolve))
    tab=++count
    return tab
  }
  await assert.rejects(run(async()=>{throw Error('closed')}))
  assert.deepEqual(await Promise.all([run(open),run(open)]),[1,1])
})

test('real worker reuses a live player for phone and TV, then releases it on Home',async()=>{
  const session={}
  const player={id:7,windowId:4,url:'https://www.netflix.com/watch/123',active:true}
  const listener={addListener(){}}
  globalThis.chrome={
    storage:{session:{
      async get(){return {...session}},
      async set(data){Object.assign(session,data)},
      async remove(name){delete session[name]}
    }},
    tabs:{onUpdated:listener,onRemoved:listener,
      async get(){return player},async query(){return [player]},
      async update(id,data){assert.equal(id,7);return Object.assign(player,data)}},
    windows:{async update(){}},scripting:{async executeScript(){return [{}]}},
    runtime:{onMessage:listener},alarms:{onAlarm:listener,create(){}}
  }
  let socket
  globalThis.WebSocket=class {
    static OPEN=1
    constructor(){socket=this;this.readyState=1}
    send(text){assert.equal(JSON.parse(text).error,undefined)}
  }
  const original=globalThis.setInterval
  globalThis.setInterval=()=>0
  try { await import('./Chrome遥控器/worker.js') } finally {globalThis.setInterval=original}
  const command=(action,url)=>socket.onmessage({data:JSON.stringify({action,url})})
  const browse='https://www.netflix.com/browse'
  await Promise.all([command('open',browse),command('tv-open',browse)])
  assert.equal(session.tvTab,7)
  assert.equal(session.tabId,7)
  assert.equal(player.url,'https://www.netflix.com/watch/123')
  await command('tv-key','home')
  assert.equal(player.url,browse)
  await command('tv-open',browse)
  assert.equal(session.tvTab,7)
  for (const url of [browse,'https://www.bilibili.com/','https://www.bilibili.com/video/BV123/?p=2']) {
    for (const key of Object.keys(session)) delete session[key]
    player.url=url
    const home=url.includes('bilibili')?'https://www.bilibili.com/':browse
    await Promise.all([command('open',home),command('tv-open',home),command('open',home)])
    assert.equal(session.tvTab,7)
    assert.equal(session.tabId,7)
    assert.equal(player.url,url)
  }
})
