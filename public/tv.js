import {startScene} from './scene.js'
import {cue,music,toggle,isOn,readCharge} from './sound.js'
import {cast,rooms,names} from './data.js'
import qrcode from './vendor/qrcode.mjs'
const $=q=>document.querySelector(q)
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
let board,scene,playing=false,polling=false,timeout
function sound(){
 if(!isOn())toggle()
 music()
 playing=true
 $('#sound').textContent='Mute'
}
$('#sound').onclick=()=>{
 if(!playing)return sound()
 toggle()
 playing=isOn()
 $('#sound').textContent=playing?'Mute':'Enable sound'
}
$('#expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()
document.onfullscreenchange=()=>$('#expand').textContent=document.fullscreenElement?'Exit full screen':'Full screen'
function update(b){
 if(JSON.stringify(b)===JSON.stringify(board))return
 const {phase,event,players}=b
 document.body.className=phase
 $('#invite').hidden=phase!=='lobby'
 $('#verdict').hidden=phase!=='end'
 $('#event').hidden=phase!=='play'
 $('#chance').hidden=!b.chance||!!event||phase!=='play'
 if(b.chance){
  $('#chance').innerHTML='<small>◆ Chance · Round '+b.lap+'</small><strong>'+b.chance.title+'</strong>'+b.chance.detail
  if(playing&&b.lap!==board?.lap)cue('paper')
 }
 const current=phase==='play'&&players.find(p=>p.id===b.turn)
 $('#turn').hidden=!current
 $('#turn').textContent=current?'Turn '+b.ply+' · '+(event?.guess?'Reading the accusation…':!current.online?'Waiting for reconnection…':b.acted?'Next turn starts automatically':'Search, interview or accuse'):''
 $('#interview').hidden=phase!=='play'||event?.kind!=='clue'||event.index<6
 const ready=players.filter(p=>p.online).length
 $('#list').innerHTML='<small>Detectives · '+players.length+' / 6</small>'+players.map((p,i)=>'<div class="person '+(p===current?'current':'')+'">'+(p.portrait?'<img alt="" class="detective" src="/portraits/'+esc(p.id)+'.jpg">':'')+'<span style="color:'+['#e9b869','#68bdd5','#e56464','#78a882','#be93ec','#ddd'][i]+'">◆</span><strong>'+esc(p.name)+'</strong><small>'+(!p.online?'Away':p.failed?'Out':phase==='lobby'?'Ready':p.count+'/18')+'</small></div>').join('')+(phase==='play'?'':'<button class="primary" '+(phase==='lobby'&&ready<2?'disabled':'')+'>'+(phase==='end'?'Next case':ready<2?'Waiting for players':'Start investigation')+'</button>')
 if(phase==='lobby'){
  $('#code').textContent='Table · '+b.code
  if(b.invite){
   const qr=qrcode(0,'M');qr.addData(b.invite);qr.make()
   $('#qr').innerHTML=qr.createSvgTag({cellSize:8,margin:40,scalable:true})
  }else $('#qr').textContent='Connect your Mac to Wi-Fi and restart.'
 }else if(phase==='play'){
  scene??=startScene(()=>{})
  scene.update({players,id:'screen',clues:[]})
  if(board?.phase==='lobby'&&playing)cue('intro',true)
  if(!event){
   if(board?.event||board?.phase!=='play')scene.reset()
   $('#event').textContent=b.ply===1?'Find the killer, the weapon and the scene of the crime.':''
  }
  else if(event.seq!==board?.event?.seq){
   $('#event').textContent=event.name+(event.kind==='accuse'?' made an accusation':event.index<6?' searched the '+rooms[event.index]:' interviewed '+cast[event.index-6][0])
   if(event.kind==='clue'&&event.index<6)scene.focus(event.index)
   else scene.reset()
   if(event.kind==='clue'&&event.index>=6){
     const i=event.index-6,[name,role,,line]=cast[i]
     $('#interview').innerHTML='<div class="photo" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></div><div><small>Interview · '+role+'</small><h1>'+name+'</h1><p>'+esc(event.question||'')+'<br>“'+esc(event.reply||line)+'”</p><small>Added to every evidence wall</small></div>'
   }
   if(event.guess){
    $('#event').textContent=event.name+' accuses '+event.guess.map((v,k)=>names[k][v]).join(' · ')
   }
   if(playing){
    if(event.guess)readCharge(event.guess)
    else if(event.index>=6)cue('reply'+(event.index-6)+event.take,true)
    else cue(event.index<0?'bell':'door')
   }
  }
 }else{
  $('#verdict').innerHTML='<small>Case closed</small><h1>'+(b.result?esc(b.result.name)+' solved it':'The killer escaped')+'</h1><p>'+b.answer.map(esc).join(' ◆ ')+'</p>'
 }
 board=b
}
async function poll(action){
 if(polling&&!action)return
 polling=true;clearTimeout(timeout)
 try{
  const response=await fetch('/screen',action?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action})}:{cache:'no-store'})
  const result=await response.json()
  $('#connection').textContent=result.error||''
  if(!result.error)update(result)
 }catch{$('#connection').textContent='Waiting for the local TV server…'}
 finally{polling=false;clearTimeout(timeout);timeout=setTimeout(poll,700)}
}
$('#list').onclick=e=>{
 if(!e.target.matches('button'))return
 if(!playing&&isOn())sound()
 poll(board.phase==='lobby'?'start':'again')
}
poll()
