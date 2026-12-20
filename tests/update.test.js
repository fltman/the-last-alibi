import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {newerVersion} from '../public/data.js'

const read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8')
const v=(version,date='2026-12-19')=>({version,date})

test('version.json and the top of the changelog name the same version and date',()=>{
  const {version,date}=JSON.parse(read('public/version.json'))
  assert.match(version,/^\d+\.\d+\.\d+$/)
  assert.match(date,/^\d{4}-\d\d-\d\d$/)
  assert.equal(read('CHANGELOG.md').match(/^## (.+)$/m)[1],version+' · '+date)
})

test('only a higher, well-formed version counts as new',()=>{
  assert.ok(newerVersion(v('1.1.0'),v('1.0.0')))
  assert.ok(newerVersion(v('1.10.0'),v('1.9.0')))
  assert.ok(!newerVersion(v('1.9.0'),v('1.10.0')))
  assert.ok(!newerVersion(v('1.0.0'),v('1.0.0')))
  for(const bad of [null,{},'x',v(''),v('2.0'),v('2.0.0.1'),v('2<img>'),v('2.0.0','soon')]){
    assert.ok(!newerVersion(bad,v('1.0.0')))
    assert.ok(!newerVersion(v('2.0.0'),bad))
  }
})

test('the server hands out its own version',async()=>{
  const {server}=await import('../server.js')
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  try{
    const response=await fetch('http://127.0.0.1:'+server.address().port+'/version.json')
    assert.equal(response.status,200)
    assert.equal(response.headers.get('content-type'),'application/json')
    assert.deepEqual(await response.json(),JSON.parse(read('public/version.json')))
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
})
