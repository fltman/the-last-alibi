import http from 'node:http'
import {createParty} from './party.js'
import {pathToFileURL} from 'node:url'
import {readFile,stat} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {pipeline} from 'node:stream'
import {networkInterfaces} from 'node:os'
import {randomInt} from 'node:crypto'
import {WebSocketServer} from 'ws'
import {advanceTurn,finishLead,reset,move,newPlayer,view} from './game.js'

const table=createParty()
async function generatePortrait(msg){
  const key=process.env.OPENROUTER_API_KEY
  if(!key)return {error:'Portrait studio is offline. You can still join.'}
  const request=table.preparePortrait(msg)
  if(request.error)return request
  try{
    const response=await fetch('https://openrouter.ai/api/v1/chat/completions',{
      method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
      signal:AbortSignal.timeout(90000),redirect:'error',body:JSON.stringify(request)
    })
    if(response.ok){
      const image=(await response.json()).choices?.[0]?.message?.images?.[0]?.image_url?.url
      if(typeof image==='string'&&image.length<12000000&&/^data:image\/(png|jpeg|webp);base64,/.test(image))return {image}
    }
  }catch{}
  return {error:'Could not develop this portrait. Try again or join without it.'}
}
const files=['tv.html','tv.js','phone.html','phone.js','vendor/qrcode.mjs','index.html','style.css','client.js','scene.js','detectives.js','data.js','sound.js','art/title.png','art/city.png','art/city.mp4','art/cast.png','art/weapons.png','art/rooms.png','icon.svg','version.json']
const types={mp4:'video/mp4',mjs:'text/javascript',mp3:'audio/mpeg',m4a:'audio/mp4',html:'text/html',css:'text/css',js:'text/javascript',png:'image/png',svg:'image/svg+xml',json:'application/json'}
export const server=http.createServer(async(req,res)=>{
  let file=req.url.split('?')[0].slice(1)||'index.html'
  const three=['three.module.js','three.core.js'].includes(file)
  try{
    const picture=file.match(/^portraits\/([\da-f-]{36})\.jpg$/i)
    if(picture&&req.method==='GET'){
      const jpeg=table.portrait(picture[1])
      if(!jpeg)return res.writeHead(404).end()
      res.setHeader('Cache-Control','private, max-age=60')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Content-Type','image/jpeg')
      return res.end(Buffer.from(jpeg,'base64'))
    }
    if(file==='screen'||file==='party'||file==='portrait'){
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Content-Type','application/json')
      const local=['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket?.remoteAddress)
      if(file==='screen'&&!local)return res.writeHead(403).end()
      if(req.method==='POST'){
        if(!req.headers['content-type']?.startsWith('application/json')||
           (req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host))return res.writeHead(403).end()
        const chunks=[]
        let size=0
        for await(const part of req){
          size+=part.length
          if(size>(file==='portrait'?182000:file==='party'?36000:2048))return res.writeHead(413).end()
          chunks.push(part)
        }
        const msg=JSON.parse(Buffer.concat(chunks).toString())
        if(file==='portrait')return res.end(JSON.stringify(await generatePortrait(msg)))
        if(file==='party')return res.end(JSON.stringify(table.request(msg)))
        try{table.command(msg.action)}catch(error){return res.end(JSON.stringify({error:error.message}))}
      }else if(file!=='screen')return res.writeHead(405).end()
      const snapshot=table.screen()
      return res.end(JSON.stringify({...snapshot,invite:address?'http://'+address+':'+req.socket.localPort+'/phone.html?join='+snapshot.code:null}))
    }
    if(file==='The%20Last%20Alibi.html'){
      if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
      const standalone=new URL('./The Last Alibi.html',import.meta.url),{size}=await stat(standalone)
      res.writeHead(200,{'Content-Type':'text/html','Content-Length':size,'Cache-Control':'public, max-age=3600'})
      return req.method==='HEAD'?res.end():pipeline(createReadStream(standalone),res,e=>{if(e&&!['ERR_STREAM_PREMATURE_CLOSE','ECONNRESET','EPIPE'].includes(e.code))console.error('The Last Alibi.html',e.code||e.message)})
    }
    if(!three&&!files.includes(file)&&!/^audio[/](theme|lounge|bell|door|paper|intro|voice[0-5]|reply[0-5][0-2]|charge(?:1[0-8]|[0-9]))[.](mp3|m4a)$/.test(file)) throw Error()
    const content=await readFile(new URL((three?'./node_modules/three/build/':'./public/')+file,import.meta.url))
    const type=types[file.split('.').pop()]
    res.setHeader('Content-Type',type)
    const media=type.startsWith('audio')||type.startsWith('video')
    res.setHeader('Cache-Control',media||file.endsWith('.png')?'public, max-age=3600':'no-cache')
    if(media){
      res.setHeader('Accept-Ranges','bytes')
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      if(range){
        const start=Number(range[1]),end=Math.min(content.length-1,Number(range[2]||content.length-1))
        if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+content.length}).end();return}
        res.writeHead(206,{'Content-Range':'bytes '+start+'-'+end+'/'+content.length,'Content-Length':end-start+1})
        res.end(content.subarray(start,end+1));return
      }
    }
    res.setHeader('Content-Length',content.length)
    res.end(content)
  }catch{res.writeHead(404).end()}
})
const rooms=new Map(), sessions=new Map()
const network=Object.entries(networkInterfaces()).flatMap(([name,items])=>items.map(item=>({...item,name})))
  .filter(v=>v.family==='IPv4'&&!v.internal&&!v.address.startsWith('169.254.'))
const address=process.env.LAN_ADDRESS||network.find(v=>/^(en|eth|wlan)/.test(v.name))?.address||network[0]?.address
const send=(s,data)=>{if(s?.readyState===1)s.send(JSON.stringify(data))}
function sync(g){
  g.updated=Date.now()
  clearTimeout(g.presentation)
  if(g.leadUntil!=null){
    g.presentation=setTimeout(()=>{
      finishLead(g)
      sync(g)
    },Math.max(1,g.leadUntil-g.updated))
    g.presentation.unref()
  }
  for(const p of g.players) if(p.socket) send(p.socket,{state:view(g,p)})
}
function remove(g,p){
  sessions.delete(p.token)
  if(g.turn===p.id)advanceTurn(g)
  g.players=g.players.filter(x=>x!==p)
  if(!g.players.length){rooms.delete(g.code||g.key);return}
  if(g.phase!=='play'&&!g.players[0].socket){
    const index=g.players.findIndex(x=>x.socket)
    if(index>0)g.players.unshift(...g.players.splice(index,1))
  }
  if(g.phase==='play'&&g.players.every(x=>x.failed)){g.phase='end';g.turn=null}
  sync(g)
}
function generate(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let code
  do{code=Array.from({length:5},()=>chars[randomInt(chars.length)]).join('')}while(rooms.has(code))
  return code
}
export const ws=new WebSocketServer({server,path:'/play',maxPayload:2048})
ws.on('connection',(socket,req)=>{
  try{
    if(req.headers.origin&&new URL(req.headers.origin).host!==req.headers.host){socket.close();return}
  }catch{socket.close();return}
  let player,game
  socket.on('message',raw=>{
    try{
      if(player&&player.socket!==socket)return
      const m=JSON.parse(raw)
      if(['solo','host','join','resume'].includes(m.action)){
        let g,p
        const name=String(m.name||'Detective').trim().slice(0,18)||'Detective'
        if(m.action==='resume'){
          const slot=sessions.get(m.token)
          if(!slot){send(socket,{expired:true});return}
          ;[g,p]=slot
          if(p.socket&&p.socket!==socket)p.socket.close(4001)
        }else if(m.action==='join'){
          g=rooms.get(m.code)
          if(!g?.code) throw Error('Room not found. Check the code.')
          if(g.phase!=='lobby')throw Error('This case has already started.')
          if(g.players.length>=6)throw Error('All six seats are taken.')
          if(g.players.some(x=>x.name.toLowerCase()===name.toLowerCase()))throw Error('That name is taken. Choose another.')
          p=newPlayer(name)
          g.players.push(p)
        }else{
          p=newPlayer(name)
          g={code:m.action==='solo'?'':generate(),key:p.token,players:[p],number:m.number>0&&Number.isSafeInteger(m.number)?m.number:1}
          reset(g)
          rooms.set(g.code||g.key,g)
        }
        if(player&&player!==p)remove(game,player)
        game=g;player=p;p.socket=socket;clearTimeout(p.departure)
        sessions.set(p.token,[g,p])
        send(socket,{token:p.token,address})
        sync(g)
      }else{
        if(!player||player.socket!==socket)throw Error('Join a case first.')
        const old=game.players
        move(game,player,m)
        for(const x of old)if(!game.players.includes(x))sessions.delete(x.token)
        sync(game)
      }
    }catch(err){send(socket,{error:err.message})}
  })
  socket.on('close',()=>{
    if(!player||player.socket!==socket)return
    player.socket=null
    sync(game)
    const g=game,p=player
    if(g.code){
      clearTimeout(p.departure)
      p.departure=setTimeout(()=>{
        if(!p.socket&&g.players.includes(p))remove(g,p)
      },60000)
      p.departure.unref()
    }
  })
})
setInterval(()=>{
  for(const [key,g] of rooms){
    if(Date.now()-g.updated>6*3600000&&!g.players.some(p=>p.socket)){
      rooms.delete(key);for(const p of g.players)sessions.delete(p.token)
    }
  }
},60000).unref()
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)server.listen(Number(process.env.PORT)||4173,process.env.HOST||'0.0.0.0',()=>{
  const port=server.address().port
  console.log('The Last Alibi  http://localhost:'+port, address?'  LAN http://'+address+':'+port:'')
})
