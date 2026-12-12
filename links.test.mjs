import test from 'node:test'
import assert from 'node:assert/strict'
import { target } from './links.mjs'
test('platform buttons', () => {
  assert.equal(target('bili'), 'https://www.bilibili.com/')
  assert.equal(target('netflix'), 'https://www.netflix.com/browse')
})
test('mobile shares', () => {
  assert.equal(target('【视频标题】 https://b23.tv/abc 复制打开'), 'https://b23.tv/abc')
  assert.equal(target('https://www.netflix.com/title/123'), 'https://www.netflix.com/title/123')
})
test('invalid destinations', () => {
  for (const value of ['file:///etc','https://bilibili.com.fake.com','https://u@b23.tv','没链接']) assert.throws(() => target(value))
})
test('Bilibili app share with bili2233.cn', () => {
  assert.equal(target('[视频标题-bilibili] https://bili2233.cn/5tQ9Jaa'), 'https://bili2233.cn/5tQ9Jaa')
  assert.throws(() => target('https://bili2233.cn.example.org/test'))
})
