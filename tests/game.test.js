import test from 'node:test'
import assert from 'node:assert/strict'
import {finishLead,makeCase,newPlayer,move,reset,view} from '../game.js'
import {server,ws} from '../server.js'
import {Duplex} from 'node:stream'
import {once} from 'node:events'
import WebSocket from 'ws'

import {deduce} from './solve.js'
test('1,000 cases each have a unique answer across all 216 possible accusations',()=>{
 for(let i=0;i<1000;i++){
   const {clues,solution}=makeCase()
   assert.equal(clues.length,18)
   assert.ok(deduce(clues.slice(0,12)).length>=3)
   assert.deepEqual(deduce(clues),[solution])
 }
})
test('unseen clues and solution stay private until the game ends',()=>{
 const p=newPlayer('Host'),q=newPlayer('Guest'),g={players:[p,q],code:'ABCDE'}
 p.socket=q.socket=true
 reset(g)
 assert.throws(()=>move(g,q,{action:'start'}))
 move(g,p,{action:'start'})
 move(g,p,{round:g.round,ply:g.ply,action:'clue',index:0},1000)
 assert.throws(()=>move(g,p,{round:g.round,ply:g.ply,action:'clue',index:1},2000))
 assert.throws(()=>move(g,p,{round:g.round,ply:g.ply,action:'clue',index:0},10000))
 assert.equal(view(g,q).clues.length,0)
 assert.equal(view(g,p).solution,undefined)
 assert.equal(view(g,q).players[0].count,1)
 assert.throws(()=>move(g,p,{round:g.round,ply:g.ply,action:'accuse',guess:g.solution}))
 assert.ok(finishLead(g,4200))
 move(g,q,{round:g.round,ply:g.ply,action:'clue',index:2})
 assert.ok(finishLead(g,g.leadUntil))
 move(g,p,{round:g.round,ply:g.ply,action:'accuse',guess:g.solution.map(i=>(i+1)%6)})
 assert.throws(()=>move(g,p,{action:'accuse',guess:g.solution}))
 assert.equal(view(g,p).solution,undefined)
 move(g,q,{round:g.round,ply:g.ply,action:'accuse',guess:g.solution})
 assert.equal(view(g,p).winner,q.id)
 assert.deepEqual(view(g,p).solution,g.solution)
 move(g,p,{action:'again'})
 assert.equal(g.phase,'lobby')
 assert.equal(view(g,q).clues.length,0)
 assert.equal(view(g,p).solution,undefined)
 assert.equal(p.failed,false)
})
test('solo case can be solved from evidence alone',()=>{
 const p=newPlayer('Witness'),g={players:[p],code:''}
 reset(g)
 for(let i=0;i<18;i++)move(g,p,{round:g.round,ply:g.ply,action:'clue',index:i})
 move(g,p,{action:'accuse',guess:deduce(view(g,p).clues)[0]})
 assert.equal(g.winner,p.id)
})

// Send real WebSocket frames over paired streams. No TCP listener is required.
function client(){
 const makePipe=()=>new Duplex({read(){},write(chunk,enc,done){this.peer.push(Buffer.from(chunk));done()}})
 const a=makePipe(),b=makePipe()
 a.peer=b;b.peer=a
 const browser=new WebSocket(null,undefined,{}),remote=new WebSocket(null,undefined,{})
 browser._isServer=false
 for(const [w,s] of [[browser,a],[remote,b]])w.setSocket(s,Buffer.alloc(0),{maxPayload:10000})
 ws.emit('connection',remote,{headers:{}})
 const events=[]
 browser.on('message',buf=>events.push(JSON.parse(buf)))
 return {
  events,
  get state(){return events.findLast(m=>m.state)?.state},
  get token(){return events.findLast(m=>m.token)?.token},
  async send(action,extra={}){
    const res=once(browser,'message')
    browser.send(JSON.stringify({action,round:this.state?.round,ply:this.state?.ply,...extra}))
    await res
    await new Promise(resolve=>setImmediate(resolve))
    return events.at(-1)
  },disconnect(){remote.emit('close')}
 }
}
test('network lobby, host authority, private evidence, reconnect, elimination, rematch and leave',async()=>{
 const a=client(),b=client(),c=client()
 await a.send('host',{name:'Fox'})
 const code=a.state.code
 assert.match(code,/^[A-Z2-9]{5}$/)
 assert.ok((await a.send('start')).error)
 await b.send('join',{name:'Wolf',code})
 assert.equal(a.state.players.length,2)
 assert.ok((await b.send('start')).error)
 await a.send('start')
 assert.equal(b.state.phase,'play')
 assert.ok((await c.send('join',{name:'Hawk',code})).error)
 await a.send('clue',{index:1})
 assert.equal(a.state.clues.length,1)
 assert.equal(b.state.clues.length,0)
 assert.equal(b.state.players[0].room,1)
 assert.equal('solution' in b.state,false)
 assert.ok((await a.send('clue',{index:2})).error)
 a.disconnect()
 await c.send('resume',{token:a.token})
 assert.deepEqual(c.state.clues,a.state.clues)
 assert.equal(c.state.players[0].online,true)
 assert.ok((await c.send('pass')).error)
 await new Promise(resolve=>setTimeout(resolve,3350))
 assert.equal(c.state.turn,b.state.id)
 assert.ok((await c.send('accuse',{guess:[1,1,1]})).error)
 await b.send('accuse',{guess:[0,0,0]})
 if(c.state.phase!=='end')await c.send('accuse',{guess:[1,1,1]})
 assert.equal(c.state.phase,'end')
 assert.deepEqual(c.state.solution,b.state.solution)
 await c.send('again')
 assert.equal(b.state.phase,'lobby')
 assert.equal(b.state.clues.length,0)
 await c.send('solo')
 assert.equal(b.state.players.length,1)
 assert.equal(b.state.players[0].id,b.state.id)
})
test('all web modules, art and ranged audio and video are served',async()=>{
 for(const url of ['/','/client.js','/sound.js','/scene.js','/detectives.js','/data.js','/style.css','/icon.svg','/art/title.png','/art/city.png','/art/city.mp4','/art/cast.png','/three.module.js','/three.core.js','/audio/theme.m4a','/audio/lounge.m4a','/audio/voice1.mp3','/audio/charge18.mp3','/audio/reply52.mp3','/art/weapons.png','/art/rooms.png','/game.js','/server.js']){
  const media=url.includes('/audio/')||url.endsWith('.mp4')
  const status=await new Promise(resolve=>{
    server.emit('request',{url,headers:media?{range:'bytes=0-63'}:{}},{
      setHeader(){},writeHead(s){this.status=s;return this},end(b){resolve([this.status||200,b?.length])}
    })
  })
  if(media)assert.deepEqual(status,[206,64])
  else assert.equal(status[0],['/game.js','/server.js'].includes(url)?404:200,url)
 }
})

import {localTable} from '../game.js'
test('pass and play hides private evidence, enforces one lead, skips eliminated players and resets',()=>{
 const game=localTable(2,1,false)
 const first=game.submit('clue',{index:1})
 assert.throws(()=>game.submit('clue',{index:2}))
 assert.equal(game.pass(),'Player 2')
 assert.equal(game.view().clues.length,0)
 const second=game.submit('clue',{index:2})
 assert.notEqual(first.id,second.id)
 game.pass()
 assert.deepEqual(game.view().clues,first.clues)
 // Learn enough to deliberately fail player 1.
 for(let index=0;index<18;index++){
  if(index===1)continue
  game.submit('clue',{index})
  game.pass()
  game.pass()
 }
 const solution=deduce(game.view().clues)[0]
 game.submit('accuse',{guess:solution.map(v=>(v+1)%6)})
 assert.equal(game.pass(),'Player 2')
 assert.equal(game.pass(),'Player 2')
 assert.equal(game.submit('accuse',{guess:solution}).winner,second.id)
 assert.throws(()=>game.pass())
 const next=game.submit('again')
 assert.equal(next.number,2)
 assert.equal(next.clues.length,0)
 assert.equal(next.id,first.id)
 assert.equal(game.used,false)
})
