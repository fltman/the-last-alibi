import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {webcrypto} from 'node:crypto'
import * as data from '../public/data.js'
import {createParty} from '../party.js'

const source=readFileSync(new URL('../public/phone.js',import.meta.url),'utf8').replace(/^import .*$/m,'')
function phoneStorage(){return {getItem(k){return this[k]},setItem(k,v){this[k]=v}}}
async function openPhone(table,storage=phoneStorage()){
   const code=table.screen().code
   const els={'#studio':{},'#main':{},'#actions':{},'#dialog':{close(){}},'#connection':{},'#alert':{},'#meta':{},form:{}}
   for(const op of ['accuse','pass'])els['#actions [data-op="'+op+'"]']={}
   const listeners={}
   const document={querySelector:q=>els[q],querySelectorAll:()=>[],addEventListener(type,fn){listeners[type]=fn}}
   const fetch=async(url,params)=>({json:()=>table.request(JSON.parse(params.body))})
   const app=runInNewContext(source.replace(/send\('poll'\)\s*$/,';({send,ticket})'),{
     ...data,document,URLSearchParams,location:{search:'?join='+code},localStorage:storage,crypto:webcrypto,
     fetch,AbortController,setTimeout:()=>0,clearTimeout(){} 
   })
   await app.send('poll')
   const click=async op=>{
     const tag=els['#main'].innerHTML.match(new RegExp('<button [^>]*data-op="'+op+'"[^>]*>'))?.[0]
     assert.ok(tag,'Missing '+op+' button')
     await listeners.click({target:{closest:()=>({dataset:{op},disabled:tag.includes('disabled')})}})
     assert.equal(els['#connection'].textContent,'')
   }
   return {...app,click,get form(){return els['#main'].innerHTML}}
}
test('new QR table prefills the last accepted name, with a new ticket and no copied evidence',async()=>{
 const storage=phoneStorage()
 const first=await openPhone(createParty(),storage)
 await first.send('join',{name:'  Anna    B  '})
 assert.equal(storage.detective,'Anna B')
 const secondTable=createParty()
 secondTable.request({action:'join',code:secondTable.screen().code,ticket:'a'.repeat(32),name:'Taken'})
 const second=await openPhone(secondTable,storage)
 assert.match(second.form,/value="Anna B"/)
 assert.notEqual(first.ticket,second.ticket)
 await second.send('join',{name:'Taken'})
 assert.equal(storage.detective,'Anna B')
 await second.send('join',{name:'Bea'})
 assert.equal(storage.detective,'Bea')
 assert.equal(secondTable.screen().players[1].count,0)
})

test('phone buttons leave the lobby, start the investigation and open the next case',async()=>{
 let now=1000
 const table=createParty(()=>now,false)
 const host=await openPhone(table),guest=await openPhone(table)
 await host.send('join',{name:'Anna'})
 assert.match(host.form,/data-op="start" disabled/)
 await guest.send('join',{name:'Bo'})
 assert.doesNotMatch(guest.form,/data-op="start"/)
 await guest.click('leave')
 assert.equal(table.screen().players.length,1)
 await guest.send('join',{name:'Bo'})
 await host.send('poll')
 await host.click('start')
 assert.equal(table.screen().phase,'play')
 assert.match(host.form,/Search a room/)
 await guest.send('poll')
 assert.match(guest.form,/Search a room/)
 for(const phone of [host,guest]){
   await phone.send('poll')
   await phone.send('accuse',{guess:[0,0,0]})
   now+=12001
   if(table.screen().phase==='end')break
 }
 await host.send('poll')
 await host.click('again')
 assert.equal(table.screen().number,2)
 assert.equal(table.screen().phase,'lobby')
})

test('portrait progress tracks upload, elapsed time, cancel, retry and save',async()=>{
 const storage=phoneStorage(),requests=[],timers=new Set()
 let now=0
 const panel={isConnected:true},els={'#joinGame':{},'#studio':panel}
 const document={querySelector:q=>els[q],addEventListener(){}}
 Object.defineProperty(panel,'innerHTML',{
   set(html){
     this.html=html
     for(const id of this.ids||[])delete els[id]
     this.ids=Array.from(html.matchAll(/id="([^"]+)"/g),m=>'#'+m[1])
     for(const id of this.ids)els[id]={dataset:{}}
   }
 })
 class Request{
   constructor(){this.upload={};requests.push(this)}
   open(method,url){assert.equal(url,'/portrait')}
   setRequestHeader(){}
   send(){}
   abort(){this.onabort()}
 }
 const jpeg='data:image/jpeg;base64,/9j/AAAA'
 const start=runInNewContext(source.replace(/send\('poll'\)\s*$/,';squarePhoto=async src=>src;portraitPanel'),{
   ...data,document,URLSearchParams,location:{search:'?join=ABCDEF'},localStorage:storage,crypto:webcrypto,
   XMLHttpRequest:Request,URL:{createObjectURL:()=>jpeg,revokeObjectURL(){}},
   Date:{now:()=>now},setInterval:fn=>{timers.add(fn);return fn},clearInterval:fn=>timers.delete(fn)
 })
 const current=start(panel)
 await els['#camera'].onchange({target:{files:[{}]}})
 const first=els['#develop'].onclick()
 assert.equal(els['#photoStage'].textContent,'Sending photo…')
 requests[0].upload.onload()
 assert.equal(els['#photoStage'].textContent,'Developing portrait…')
 now=29000
 for(const tick of timers)tick()
 assert.equal(els['#photoTime'].textContent,'0:29')
 assert.match(els['#photoHint'].textContent,/Still working/)
 els['#cancelPhoto'].onclick()
 await first
 assert.equal(timers.size,0)
 assert.match(panel.html,/Cancelled/)
 const second=els['#develop'].onclick()
 requests[1].ontimeout()
 await second
 assert.match(panel.html,/too long/)
 const third=els['#develop'].onclick()
 const stage=els['#photoStage']
 requests[2].response={image:jpeg}
 requests[2].onload()
 await third
 assert.equal(stage.textContent,'Finishing portrait…')
 assert.match(panel.html,/Portrait ready/)
 assert.equal(current(),jpeg)
 assert.equal(storage['meridian-portrait-v1'],jpeg)
 assert.equal(els['#joinGame'].textContent,'Join game')
 assert.equal(timers.size,0)
})
