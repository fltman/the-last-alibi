import test from 'node:test'
import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {randomUUID,randomInt} from 'node:crypto'
import {server} from '../server.js'
import {createParty} from '../party.js'
import {names} from '../public/data.js'
import qrcode from '../public/vendor/qrcode.mjs'

function setup(chances=false){
  let now=1000
  const table=createParty(()=>now,chances)
  const {code}=table.screen()
  const phone=key=>(action='poll',fields={})=>table.request({ticket:key.repeat(32),code,action,...fields})
  return {table,code,phone,advance:ms=>now+=ms}
}
test('TV lobby accepts 2–6 distinct players and changes leader when a phone sleeps',()=>{
  const {table,phone,advance}=setup()
  const a=phone('a'),b=phone('b')
  assert.equal(a('join',{code:'WRONG',name:'Alex'}).expired,true)
  assert.ok(phone('!')('join',{name:'Alex'}).error)
  assert.equal(a('join',{name:'Alex'}).state.lead,true)
  assert.ok(a('start').error)
  assert.ok(b('join',{name:' alex '}).error)
  assert.equal(b('join',{name:'Bea'}).state.lead,false)
  assert.ok(b('start').error)
  for(const name of 'cdef')assert.ok(phone(name)('join',{name}).state)
  assert.ok(phone('1')('join',{name:'Other'}).error)
  assert.ok(phone('f')('leave').join)
  advance(19000)
  assert.equal(b().state.lead,true)
  advance(72000)
  assert.equal(b().state.players.length,1)
  assert.ok(a().join)
  a('join',{name:'Alex'})
  table.command('start')
  assert.equal(table.screen().phase,'play')
  assert.ok(phone('f')('join',{name:'Late'}).error)
})
import {deduce} from './solve.js'
import {evidenceCard,threadEnds,testimony} from '../public/data.js'
test('private searches, shared interviews, reconnect, turn order and narrated verdict',()=>{
  const {table,phone,advance}=setup()
  const a=phone('a'),b=phone('b')
  a('join',{name:'Ada'})
  const bo=b('join',{name:'Bo'}).state.id
  const {round,id}=a('start').state
  const act=(player,action,fields={})=>player(action,{round,ply:table.screen().ply,...fields})
  const clue=(player,index,question=1)=>act(player,'clue',{index,question})
  assert.equal(table.screen().turn,id)
  assert.ok(clue(b,6).error)
  assert.ok(clue(a,12).error)
  assert.ok(act(a,'pass').error)
  const first=clue(a,0).state
  assert.ok(first.acted)
  assert.ok(clue(a,6).error)
  assert.ok(act(a,'accuse',{guess:[0,1,2]}).error)
  assert.equal(table.screen().event.index,0)
  for(const snapshot of [table.screen(),b().state]){
    assert.equal(snapshot.solution,undefined)
    assert.equal(JSON.stringify(snapshot).includes(first.clues[0].text),false)
    assert.equal(JSON.stringify(snapshot).includes('a'.repeat(32)),false)
  }
  assert.ok(act(a,'pass').error)
  advance(3199)
  assert.equal(table.screen().turn,id)
  advance(1)
  assert.equal(table.screen().turn,bo)
  assert.equal(table.screen().ply,2)
  advance(32000)
  assert.equal(table.screen().players[0].online,false)
  const shared=clue(b,6,2).state.clues[0]
  assert.equal(shared.reply,testimony[0][2])
  assert.equal(table.screen().event.take,2)
  assert.equal(table.screen().event.reply,shared.reply)
  assert.deepEqual(a().state.clues,[first.clues[0],shared])
  advance(6599)
  assert.equal(table.screen().turn,bo)
  advance(1)
  assert.equal(table.screen().turn,id)
  assert.equal(table.screen().event,null)
  assert.ok(a('clue',{round,ply:1,index:2}).error)
  assert.ok(clue(a,6).error)
  for(let i=1;i<18;i++){
    if(i===6)continue
    assert.ok(clue(a,i).state)
    advance(6600);table.screen()
    if(i<6||i>=12){
      assert.ok(clue(b,i===12?0:i===17?12:i).state)
      advance(6600);table.screen()
    }else{
      // Detectives may lose their connection during a turn.
      advance(61000)
      assert.equal(a().state.turn,id)
      b()
    }
  }
  const clues=a().state.clues
  assert.equal(clues.length,18)
  const guess=deduce(clues)[0]
  assert.equal(act(a,'accuse',{guess}).state.reading,'Ada')
  assert.deepEqual(table.screen().event.guess,guess)
  assert.ok(act(b,'clue',{index:1}).error)
  assert.equal(table.screen().answer,null)
  advance(11999)
  assert.equal(a().state.solution,undefined)
  advance(1)
  assert.equal(a().state.winner,id)
  assert.deepEqual(table.screen().answer,guess.map((v,k)=>names[k][v]))
  assert.equal(a('again').state.phase,'lobby')
  assert.equal(table.screen().event,null)
  assert.equal(a('start').state.clues.length,0)
  assert.ok(clue(a,1).error)
})
test('packaged TV engine generates valid cases with Swift single-argument RNG',()=>{
  const js=readFileSync(new URL('../tvOS/GameData/Engine.txt',import.meta.url),'utf8')
  const generate=runInNewContext(js+'\nmakeCase',{randomUUID,randomInt:n=>randomInt(n)})
  for(let i=0;i<1000;i++){
    const {solution,clues}=generate()
    assert.deepEqual(deduce(clues),[Array.from(solution)])
    assert.ok(deduce(clues.slice(0,12)).length>=3)
  }
})
test('wall assigns real pins, distinguishes facts from pencil notes, and keeps uncertain links open',()=>{
  const pencil=names.map(row=>row.map(()=>0))
  pencil[0][1]=2
  const clues=[{kind:'exclude',index:0,k:0,vals:[1]},{kind:'same',index:7,options:[[0,2],[1,1]]}]
  const card=evidenceCard(clues,pencil)
  assert.deepEqual(threadEnds(clues[0]),[12,1])
  assert.deepEqual(threadEnds(clues[1]),[2,7])
  assert.equal(pencil[0][1],2)
  assert.equal(card.marks[0][1],1)
  assert.equal(card.marks[0][2],3)
  assert.equal(card.marks[1][1],3)
  assert.deepEqual(card.sources[0][1],[0])
})
function http(url,body,remoteAddress='127.0.0.1',origin='http://localhost:4185'){
  return new Promise(resolve=>{
    const stream=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
    const req=Object.assign(stream,{url,method:body?'POST':'GET',socket:{remoteAddress,localPort:4185},
      headers:{host:'localhost:4185',origin,'content-type':'application/json'}})
    server.emit('request',req,{setHeader(){},writeHead(s){this.status=s;return this},
      end(buf){resolve({status:this.status||200,body:buf?.toString()})}})
  })
}
test('Mac host keeps screen controls local and serves phone UI and QR without external requests',async()=>{
  for(const file of ['tv.html','tv.js','vendor/qrcode.mjs','phone.js','phone.html?join=ABCDEF'])
    assert.equal((await http('/'+file)).status,200)
  const remote='192.168.1.50'
  assert.equal((await http('/screen',null,remote)).status,403)
  const {code,invite}=JSON.parse((await http('/screen')).body)
  const qr=qrcode(0,'M')
  qr.addData(invite||'http://192.168.1.20:4185/phone.html?join='+code)
  qr.make()
  assert.match(qr.createSvgTag({cellSize:8,margin:40,scalable:true}),/<svg/)
  const body={action:'join',code,name:'Jo',ticket:'1'.repeat(32)}
  assert.equal((await http('/party',body,remote,'https://other.invalid')).status,403)
  assert.equal(JSON.parse((await http('/party',body,remote)).body).state.phase,'lobby')
  assert.equal(JSON.parse((await http('/screen')).body).players[0].name,'Jo')
})
test('a wrong accusation waits for the narrator and skips the eliminated detective',()=>{
 const {table,phone,advance}=setup()
 const a=phone('a'),b=phone('b')
 a('join',{name:'Ada'})
 const guest=b('join',{name:'Bo'}).state.id
 const {round}=a('start').state
 let index=0,known
 while(!known){
   const state=a('clue',{index:index++,round,ply:table.screen().ply}).state
   known=state.clues.find(c=>c.kind==='exclude')
   advance(6600);table.screen()
   advance(61000)
   a()
   b()
 }
 const guess=[0,0,0]
 guess[known.k]=known.vals[0]
 const read=a('accuse',{guess,round,ply:table.screen().ply}).state
 assert.equal(read.reading,'Ada')
 assert.equal(read.players[0].failed,false)
 advance(12000)
 assert.equal(table.screen().turn,guest)
 assert.ok(a().state.players[0].failed)
 assert.ok(b('clue',{index:0,round,ply:table.screen().ply}).state)
 advance(3200)
 assert.equal(table.screen().turn,guest)
})
import {finishLead,newLap,reset,newPlayer,view,move} from '../game.js'
test('chance is random, never in the first lap, with two clear laps after each draw',()=>{
 const g={code:'T',players:[]}
 reset(g)
 assert.equal(g.chance,null)
 let draws=0
 const roll=n=>{assert.equal(n,5);draws++;return draws===1?4:0}
 newLap(g,roll)
 assert.equal(g.chance,null)
 newLap(g,roll)
 assert.ok(g.chance)
 for(let i=0;i<2;i++){newLap(g,roll);assert.equal(g.chance,null)}
 assert.equal(draws,2)
 newLap(g,roll)
 assert.ok(g.chance)
 assert.equal(draws,3)
})
test('all 40 cards are distinct, work on the server, persist across rematches and allow legal play',()=>{
 const players=[newPlayer('A'),newPlayer('B')]
 players.forEach(p=>p.socket=true)
 const g={code:'TV',players}
 const deck=new Set()
 for(let n=0;n<40;n++){
   reset(g)
   move(g,players[0],{action:'start'})
   newLap(g,()=>0)
   const card=g.chance
   assert.ok(card.title&&card.detail)
   deck.add(card.id)
   const send=(p,action,index)=>move(g,p,{action,index,round:g.round,ply:g.ply})
   for(const p of players){
    const s=view(g,p)
    assert.equal(s.chance.id,card.id)
    assert.ok(s.available.length)
    const blocked=Array.from({length:12},(_,i)=>i).find(i=>!s.available.includes(i)&&!p.seen.includes(i))
    if(blocked!==undefined)assert.throws(()=>send(p,'clue',blocked))
    if(card.id==='index'||card.id==='wire')assert.ok(s.tips[s.available[0]])
    send(p,'clue',s.available[0])
    assert.ok(finishLead(g,g.leadUntil))
   }
   assert.equal(g.chance,null)
   const last=players[0]
   last.seen=Array.from({length:18},(_,i)=>i).filter(i=>i!==17)
   g.chance=card
   assert.deepEqual(view(g,last).available,[17])
 }
 assert.equal(deck.size,40)
})

test('TV portrait request is limited to the lobby, a fixed prompt and a resized JPEG',()=>{
  let now=0
  const table=createParty(()=>now)
  const {code}=table.screen()
  const ticket='a'.repeat(32),photo='data:image/jpeg;base64,/9j/AAAA'
  const msg={ticket,code,photo,name:'Private name',model:'custom',prompt:'custom'}
  for(const invalid of [{code:'wrong'},{ticket:3},{photo:'http://example.test/x'},{photo:photo+'A'.repeat(180000)}])
    assert.ok(table.preparePortrait({...msg,...invalid}).error)
  const request=table.preparePortrait(msg)
  assert.equal(request.model,'google/gemini-2.5-flash-image')
  assert.equal(request.messages[0].content[1].image_url.url,photo)
  assert.match(request.messages[0].content[0].text,/film noir/)
  assert.ok(!JSON.stringify(request).includes(msg.name))
  assert.ok(!JSON.stringify(request).includes(ticket))
  assert.ok(table.preparePortrait(msg).messages)
  assert.ok(table.preparePortrait(msg).error)
  for(const key of 'bcdef')for(let i=0;i<2;i++)assert.ok(table.preparePortrait({...msg,ticket:key.repeat(32)}).messages)
  assert.ok(table.preparePortrait({...msg,ticket:'1'.repeat(32)}).error)
  now+=3600001
  assert.ok(table.preparePortrait(msg).messages)
  const join=table.request({...msg,action:'join',portrait:photo})
  const id=join.state.id
  assert.equal(join.state.players[0].portrait,true)
  assert.equal(table.screen().players[0].portrait,true)
  assert.equal(table.portrait(id),'/9j/AAAA')
  assert.ok(!JSON.stringify(join).includes(photo))
  assert.ok(!JSON.stringify(table.screen()).includes(photo))
  assert.ok(table.preparePortrait(msg).error)
  table.request({ticket,code,action:'leave'})
  assert.equal(table.portrait(id),'')
  for(const key of 'bc')table.request({code,ticket:key.repeat(32),name:key,action:'join',portrait:'javascript:abc'})
  assert.equal(table.screen().players[0].portrait,false)
  table.command('start')
  assert.ok(table.preparePortrait(msg).error)
})

test('TV JavaScriptCore bridge prepares a portrait and resolves player thumbnails',()=>{
  const js=readFileSync(new URL('../tvOS/GameData/Engine.txt',import.meta.url),'utf8')
  const api=runInNewContext(js+'\n;({preparePortrait,handle,portrait,status})',{randomUUID,randomInt:n=>randomInt(n)})
  const msg={code:JSON.parse(api.status()).code,ticket:'b'.repeat(32),photo:'data:image/jpeg;base64,/9j/AAAA'}
  assert.ok(JSON.parse(api.preparePortrait(JSON.stringify(msg))).messages)
  const result=JSON.parse(api.handle(JSON.stringify({...msg,action:'join',name:'Bea',portrait:msg.photo})))
  assert.equal(api.portrait(result.state.id),'/9j/AAAA')
})
