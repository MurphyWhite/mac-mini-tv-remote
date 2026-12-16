import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchTab} from './Chrome遥控器/tab-reuse.js'

const netflix = 'https://www.netflix.com/browse'
const bili = 'https://www.bilibili.com/'
const lookup = (url,tabs) => matchTab(url,tabs,{})?.tab.id
test('reuse existing home, login and playing tabs after losing session IDs',()=>{
  assert.equal(lookup(netflix,[{id:1,url:netflix}]),1)
  assert.equal(lookup(netflix,[{id:2,url:'https://www.netflix.com/login'}]),2)
  assert.equal(lookup(bili,[{id:3,url:bili}]),3)
  assert.equal(lookup(bili,[{id:3,url:bili},{id:4,url:bili+'video/BV12/',audible:true}]),4)
  assert.equal(lookup(bili,[{id:5,url:'chrome://newtab/',pendingUrl:bili}]),5)
  assert.equal(lookup(bili,[{id:6,url:'https://www.bilibili.com.fake.com/'}]),undefined)
  assert.equal(lookup(bili,[{id:7,url:bili,pendingUrl:'https://example.com'}]),undefined)
})
test('prefer exact videos, ignore tracking but keep Bilibili parts distinct',()=>{
  const tabs=[{id:1,url:bili+'video/BV22/?p=2',pinned:true},{id:2,url:bili+'video/BV22/?spm_id_from=abc',pinned:true}]
  assert.equal(lookup(bili+'video/BV22',tabs),2)
  assert.equal(lookup(bili+'video/BV22?p=3',tabs),undefined)
  assert.equal(lookup(netflix,[{id:1,url:netflix},{id:2,url:'https://www.netflix.com/watch/123'}]),2)
})
