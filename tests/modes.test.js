import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {playModes} from '../public/data.js'

const client=readFileSync(new URL('../public/client.js',import.meta.url),'utf8')

test('the sign lists four ways to play, each true where it is shown',()=>{
  assert.deepEqual(playModes.map(m=>m[0]),['Solo','Pass & play','Room with a code','TV table'])
  const [solo,pass,room,tv]=playModes
  for(const way of solo.slice(2))assert.equal(way.do,'close')
  assert.equal(pass[2].do,'standalone')
  for(const way of [room[3],tv[3]])assert.ok(!way.do&&!way.href&&way.fine)
  assert.equal(tv[2].href,'tv.html')
  assert.ok(!JSON.stringify(playModes).includes('://'))
  for(const way of playModes.flatMap(m=>m.slice(2)).filter(w=>w.do))assert.ok(client.includes("case '"+way.do+"'"),way.do)
})

test('the server offers the standalone edition to GET and HEAD only, when it is built',async()=>{
  const {server}=await import('../server.js')
  const built=existsSync(new URL('../The Last Alibi.html',import.meta.url))
  await new Promise(r=>server.listen(0,'127.0.0.1',r))
  const url='http://127.0.0.1:'+server.address().port+'/The%20Last%20Alibi.html'
  try{
    const head=await fetch(url,{method:'HEAD'})
    assert.equal(head.status,built?200:404)
    if(built)assert.ok(Number(head.headers.get('content-length'))>1e6)
    assert.equal((await fetch(url,{method:'POST'})).status,405)
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
})
