import {cast,rooms,names,categories,brief,leads,evidenceCard,evidenceSummary,cardGrid,cardGuide,openWall,followups,questions,interviewIndex,sourceName,playModes,newerVersion} from './data.js'
import {startScene} from './scene.js'
import {music,cue,toggle,isOn,silence,readCharge} from './sound.js'

const $=q=>document.querySelector(q), panel=$('#panel'),offline=typeof localGame==='object'
const paths={
 people:'M15 20v-1a6 6 0 0 0-12 0v1M9 10a3.6 3.6 0 1 0 0-7.2A3.6 3.6 0 0 0 9 10M15 4a3.4 3.4 0 0 1 0 6.5M17 13a5 5 0 0 1 4 5v2',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 5v7l4 2',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 5 2c-2 1.5-2 2-2 3M12 17v.3',
 reset:'M20 6v5h-5M20 11a8 8 0 1 0-1.6 6M4 13v5h5',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 book:'M4 4c0-1 .6-2 2-2h13v17H6a2 2 0 0 0 0 4h13M4 4v17M7 2v17M10 6h6M10 9h4M18 19v4',
 print:'M3 9C5 0 18-1 21 9M2.5 13C5 3 16 2 18 10c1 4 0 8-1 10M5 17C5 6 15 5 15 12c.5 4 0 6-1.6 10M7 20c1.6-4 0-9 4.2-9M11.5 14c.1 3-.7 6-1.5 8M21 12v4',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14',
 mute:'M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5'
}
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>'
document.querySelectorAll('[data-icon]').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const updateAudio=()=>{$('#audio').innerHTML=icon(isOn()?'sound':'mute');$('#audio').title=isOn()?'Mute sound':'Enable sound'}
updateAudio()
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const photo=i=>'<div class="photo" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></div>'
$('#cast').innerHTML=cast.map(([name,,,,color],i)=>'<button data-do="lead" data-i="'+(i+6)+'" aria-label="Interview '+name+'" style="--c:'+color+'">'+photo(i)+'<span>'+name.split(' ')[0]+'</span></button>').join('')
let scene
try{scene=startScene(i=>inspect(i))}
catch(error){
 console.error(error)
 $('#rooms').className='fallback'
 $('#rooms').innerHTML=rooms.map((name,i)=>'<button class="secondary" data-do="lead" data-i="'+i+'">'+name+'</button>').join('')
 scene={update(){},reset(){},focus(){},zoom(){}}
 $('#camera').hidden=true
}
let state,me,socket,mode='',card,marks,lan='',toastTimer,table,passUsed=false
const canAct=()=>!me.failed&&!passUsed&&(!state.turn||state.turn===state.id&&!state.acted)
const whose=()=>state.players.find(p=>p.id===state.turn)?.name
const pass=()=>state?.code==='LOCAL'&&offline
const code=()=>String(state?.number||1).padStart(3,'0')
const host=()=>state?.players[0].id===state.id
const button=(action,label,cls='primary',attrs='')=>'<button class="'+cls+'" data-do="'+action+'" '+attrs+'>'+label+'</button>'
function notice(text){
 if(panel.open){$('.error').textContent=text;return}
 $('#toast').textContent=text;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').textContent='',3200)
}
function show(id,heading,sub,content,cls='',lock=false){
 mode=id
 panel.className=cls
 panel.innerHTML=(lock?'':'<button class="close" aria-label="Close" data-do="close">×</button>')+'<div class="eyebrow">'+sub+'</div><h1 id="heading">'+heading+'</h1>'+content+'<p class="error"></p>'
 if(!panel.open)panel.showModal()
 panel.scrollTop=0
}
function dismiss(){
 if(mode==='update'){
  // A browser that refuses to store this shows the sign again next time, but it must still close.
  try{localStorage.setItem('updateSeen',update.latest.version)}catch{}
  return modes()
 }
 if(pass()&&passUsed)return next()
 close()
}
function close(){
 if(mode==='room')scene.reset()
 if(mode==='person'||mode==='help')silence()
 mode='';panel.close()
}
panel.oncancel=e=>{e.preventDefault();if($('.close'))dismiss()}
panel.onclick=e=>{
 if(e.target!==panel||!$('.close'))return
 const b=panel.getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()
}
const save=()=>sessionStorage.setItem('marks-'+state.round+me.id,JSON.stringify(marks))
function load(next){
 const before=state,oldMe=me
 const changed=next.round!==before?.round||next.id!==before?.id
 if(changed)close()
 state=next;me=state.players.find(p=>p.id===state.id)
 if(changed&&state.code&&!offline)localStorage.setItem('detective',me.name)
 if(changed)marks=JSON.parse(sessionStorage.getItem('marks-'+state.round+me.id)||'null')||names.map(row=>row.map(()=>0))
 card=evidenceCard(state.clues,marks)
 const taken=passUsed||state.acted&&state.turn===state.id
 if(!changed&&before.ply!==state.ply&&(mode==='accuse'||panel.querySelector('[data-do="clue"]')))close()
 $('#chance').hidden=!state.chance
 if(state.chance){
   $('#chance').innerHTML='<small>◆ Chance · Round '+state.lap+'</small><strong>'+state.chance.title+'</strong>'+state.chance.detail+(state.exempt?' Choose freely if no lead matches.':'')
   if(before?.lap!==state.lap)cue('paper')
 }
 const n=me.count
 $('#time').textContent=n===18?'12:00 AM':'11:'+String(Math.floor(n*60/18)).padStart(2,'0')+' PM'
 $('#case').textContent='Case No. '+code()
 $('#count').textContent=n+' / 18 clues'
 $('#multi span').textContent=pass()?me.name:state.code?'Room '+state.code:'Multiplayer'
 $('#hint span').textContent=state.phase==='end'?'Case closed · View the verdict':me.failed?'Out of the race · Spectating':taken?'Next turn starts automatically':state.turn&&state.turn!==state.id?whose()+'’s turn':n===18?'It’s midnight. Make your accusation':n===0?'Select a room to investigate':n===1?'Select a portrait to interview a suspect':'Search a room or question a suspect'
 $('#accuse span').textContent=state.phase==='end'?'Verdict':'Accuse'
 $('#endTurn').hidden=state.phase!=='play'||!pass()||taken
 $('#accuse').disabled=state.phase==='play'&&!canAct()
 if($('#wallturn'))$('#wallturn').textContent=state.turn?whose()+'’s turn':''
 $('#rivals').innerHTML=state.code&&state.phase==='play'?state.players.map((p,i)=>'<button data-do="multi" class="'+(p.id===state.turn?'current':'')+'" style="--c:'+['#e9b869','#68bdd5','#e56464','#78a882','#be93ec','#ddd'][i]+'">'+esc(p.name)+(p.id===state.id?' (you)':'')+' · '+(p.failed?'Out':p.online?p.count+'/ 18':'Away')+'</button>').join(''):''
 document.querySelectorAll('#cast button').forEach((el,i)=>{
   el.classList.toggle('done',state.clues.some(c=>c.index===6+i))
   el.classList.toggle('out',card.marks[0][i]===1)
   el.disabled=state.phase==='play'&&!canAct()&&!state.clues.some(c=>c.index===6+i)
 })
 scene.update(state)
 if(state.phase==='lobby'){lobby();return}
 if(state.phase==='end'&&(changed||before.phase!=='end')){close();verdict();return}
 if(before?.phase==='lobby'){close();cue('intro',true)}
 if(state.phase==='end'&&mode==='verdict'){verdict();return}
 if(!changed&&me.failed&&!oldMe.failed){
  close()
  show('failed','Wrong conclusion','Out of the race','<p>Your accusation was wrong. The remaining detectives can still solve the case.</p>'+button(pass()?'next':'close',pass()?'Pass the case':'Spectate'),' ',pass())
 }else if(!changed&&me.count>oldMe.count){
   const clue=state.clues.at(-1)
   if(panel.open&&mode==='wall')panel.refreshWall(state,card)
   else if(panel.open&&mode==='book')journal()
   else if(!state.turn||state.turn===state.id){
     if(interviewIndex(clue.index))cue('reply'+(clue.index-6)+clue.take,true)
     else cue('bell')
     inspect(clue.index,true)
   }else notice('Shared interview added to your wall · '+cast[clue.index-6][0])
 }else if(mode==='players')players()
}
function submit(action,extra={}){
 if(!offline){
  if(socket?.readyState!==1){notice('Reconnecting to the hotel…');return}
  socket.send(JSON.stringify({action,round:state?.round,ply:state?.ply,...extra}));return
 }
 try{
  const fresh=action==='solo'||action==='local'
  if(fresh)table=localGame.localTable(extra.size,extra.number)
  const snapshot=fresh?table.view():table.submit(action,extra)
  passUsed=table.used
  load(snapshot)
 }catch(e){console.error(e);notice(e.message)}
}
let invite=new URL(location.href).searchParams.get('join')?.toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5)
function connect(){
 const ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
 socket=ws
 ws.onopen=()=>sessionStorage.ticket?submit('resume',{token:sessionStorage.ticket}):submit('solo')
 ws.onmessage=e=>{
  const msg=JSON.parse(e.data)
  if(msg.token){sessionStorage.ticket=msg.token;lan=msg.address}
  if(msg.expired){delete sessionStorage.ticket;submit('solo');notice('Session expired. A new case is open.')}
  if(msg.error)notice(msg.error)
  if(msg.state){
   const first=!state
   load(msg.state)
   if(first)welcome()
  }
 }
 ws.onclose=e=>{
  if(e.code===4001){delete sessionStorage.ticket;notice('This case is active in another tab. Reload to play separately.');return}
  notice('Reconnecting to the hotel…');setTimeout(connect,1800)
 }
}
function inspect(i,found=false){
 if(!state||state.phase==='lobby')return
 if(state.phase==='end')return verdict()
 music()
 if(!found&&i<6&&state.clues.some(c=>c.index===i))i+=12
 const room=!interviewIndex(i),info=cast[i-6],clue=state.clues.find(c=>c.index===i)
 if(!clue&&state.chance&&!state.available.includes(i))return notice(state.chance.detail)
 const item=i>=12?followups[i-12]:leads[i]
 if(!found){
   if(room){scene.focus(i%6);cue('door')}
   else if(!clue&&!canAct())return notice('Wait for your turn.')
 }
 const detail=room?'<h2>'+item[0]+'</h2><p>'+item[1]+'</p>':'<div class="lead">'+photo(i-6)+'<p>'+info[2]+'</p></div>'+(clue?'<blockquote>'+info[3]+'</blockquote><strong>'+clue.question+'</strong><p>“'+clue.reply+'”</p>':'<label>Choose a question<select id="question">'+questions.map((q,j)=>'<option value="'+j+'">'+q+'</option>').join('')+'</select></label>')
 const action=room?'Search room':'Question suspect'
 const result=clue?'<div class="note"><small>'+clue.type+' · In your casebook</small><p>'+clue.text+'</p></div><div class="row">'+button('close','Continue','secondary')+button('book','Casebook')+'</div>':me.failed?'<p>You are spectating.</p>':!canAct()?(passUsed||state.turn===state.id?'<p>Next turn starts automatically.</p>':'<p>Wait for your turn.</p>'):'<p class="fine" style="margin-top:16px">Lead · '+(state.tips[i]||'Unexamined')+' &nbsp; / &nbsp; One action</p>'+button('clue',action,'primary','data-i="'+i+'" data-text="'+action+'"')
 show(room?'room':'person',sourceName(i),room?'Hotel Meridian · Room search':info[1],detail+result,room?'side':'')
}
function journal(source){
 close();cue('paper')
 card=evidenceCard(state.clues,marks)
 const grid=cardGrid(card,(op,text,cls,attrs,i)=>button(op,text,cls,attrs+' data-i="'+i+'"'))
 const from=source==null?[]:card.sources[Math.floor(source/6)][source%6]
 const log=state.clues.slice().reverse().map(c=>'<div class="note'+(from.includes(c.index)?' linked':'')+'"><small>'+(sourceName(c.index)+(interviewIndex(c.index)?' · Shared':''))+'</small><p>'+c.text+'</p><strong class="deduction">'+evidenceSummary(c)+'</strong></div>').join('')
 show('book','Casebook','Private · Case '+code(),'<p class="fine">'+cardGuide+'</p><div class="grid">'+grid+'</div><small>Evidence · '+me.count+' / 18</small><div id="log">'+(log||'<p class="fine">Search a room or question a suspect to collect evidence.</p>')+'</div><div class="row">'+button('wall','Evidence wall','secondary')+button('accuse','Accuse','primary red',canAct()?'':'disabled')+'</div>','wide')
 $('#log .linked')?.scrollIntoView({block:'nearest'})
}
function accusation(){
 if(state.phase==='end')return verdict()
 if(me.failed)return players()
 if(!canAct())return notice("Make an accusation at the start of your turn.")
 const selects=names.map((group,k)=>'<label>'+categories[k]+'<select id="guess'+k+'"><option value="">Choose '+['a suspect','a weapon','a location'][k]+'</option>'+group.map((name,i)=>'<option value="'+i+'" '+(card.facts[k][i]===1?'disabled':card.marks[k][i]===2?'selected':'')+'>'+name+'</option>').join('')+'</select></label>').join('')
 show('accuse','Make an accusation','Final decision','<p>You have one accusation. A mistake ends your investigation.</p>'+selects+button('confirm','Seal accusation','primary red')+button('book','Review casebook','secondary'))
}
function verdict(){
 const [a,b,c]=state.solution,w=state.result
 const title=w?(state.code?esc(w.name)+' solved it':'Case solved'):'Case unsolved'
 show('verdict',title,'Case '+code()+' · Closed','<div class="lead">'+photo(a)+'<p><strong>'+cast[a][0]+'</strong> killed Victor Hale in the '+rooms[c]+' with the '+names[1][b].toLowerCase()+'.</p></div><p>'+cast[a][2]+'</p><p class="fine">'+(w?'Solved with '+w.count+' of 18 clues.':'The killer slipped away on the midnight train.')+'</p>'+((host()||pass())?button('again','Next case'):'<p>Waiting for the host to open a new case.</p>')+(state.code?button('solo','Leave for solo play','secondary'):''))
}
function multi(){
 if(state.phase==='end'&&state.code)return verdict()
 if(state.code)return state.phase==='lobby'?lobby():players()
 const loss=me.count?'<p class="fine">Starting a game closes this solo case.</p>':''
 if(offline)return show('multi','Multiplayer','2–6 detectives','<p>Pass this device around. Each detective gets one lead per turn and a private casebook.</p><label>Detectives<select id="size">'+[2,3,4,5,6].map(n=>'<option>'+n+'</option>').join('')+'</select></label>'+button('local','Start pass & play')+'<h2>Across devices</h2><p class="fine">Open Play Multiplayer.command in the game folder, then host a room and share the invite link on your network.</p>'+loss)
 show('multi','Multiplayer','2–6 detectives','<p>Take turns. Search one room privately, interview one suspect for everyone or accuse. The turn passes automatically.</p><label>Detective name<input id="name" maxlength="18" placeholder="Your name" value="'+esc(localStorage.detective||'')+'"></label>'+button('host','Host a room')+'<label>Room code<input id="join" maxlength="5" placeholder="ABCDE" style="text-transform:uppercase" value="'+esc(invite||'')+'"></label>'+button('join','Join room','secondary')+loss)
}
// Ask GitHub once per load. Offline, slow or unexpected answers mean no sign, never an error.
const repo='fltman/the-last-alibi'
async function versionAt(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(3000)})
 return response.ok?response.json():null
}
async function checkUpdate(){
 const [running,latest]=await Promise.all([offline?builtVersion:versionAt('version.json'),versionAt('https://raw.githubusercontent.com/'+repo+'/main/public/version.json')])
 return newerVersion(latest,running)&&localStorage.updateSeen!==latest.version?{running,latest}:null
}
const checking=checkUpdate().catch(()=>null)
let update
function updateSign(){
 const {running,latest}=update,link='https://github.com/'+repo
 show('update','A new version is available','Hotel Meridian · Update','<p>This game is based on version <strong>'+running.version+'</strong>, released <time>'+running.date+'</time>.</p><p>The latest version is <strong>'+latest.version+'</strong>, released <time>'+latest.date+'</time>. <a href="'+link+'/blob/main/CHANGELOG.md" target="_blank" rel="noopener">Release notes</a></p><h2>How to upgrade</h2><p>Get the latest files from <a href="'+link+'" target="_blank" rel="noopener">GitHub</a> with <strong>git pull</strong> or <strong>Download ZIP</strong>. Run <strong>npm ci</strong> and <strong>npm run build</strong>, then restart the game.</p><p class="fine">Playing on someone else’s server? Let them know, and play on.</p>'+button('close','Continue','primary','autofocus'),'update arrive')
}
function modes(arrive){
 const cards=playModes.map(([title,text,...ways])=>{
  const w=ways[offline?1:0],solo=w.do==='close'
  return '<section class="note"><h2>'+title+'</h2><p>'+text+'</p>'+(w.fine?'<p class="fine">'+w.fine+'</p>':'')+(w.do?button(w.do,w.label,solo?'primary':'secondary',solo?'autofocus':''):w.href?'<a class="secondary" href="'+w.href+'">'+w.label+'</a>':'')+'</section>'
 }).join('')
 show('modes','Choose your investigation','Hotel Meridian · Ways to play','<div class="choices">'+cards+'</div>','wide modes'+(arrive?' arrive':''))
 $('#panel [autofocus]')?.focus()
}
function welcome(){
 if(invite&&invite!==state.code&&!state.code||offline&&location.hash==='#pass')return multi()
 // Wait for the opening (3.8 s) and half a second more. A player who has already acted skips the sign.
 // A slower start gives a negative delay, which setTimeout treats as 0: the sign then fades in at once.
 setTimeout(async()=>{
  update=await checking
  if(!panel.open&&!state.code&&state.phase==='play'&&!me.count)update?updateSign():modes(true)
 },matchMedia('(prefers-reduced-motion: reduce)').matches?0:4300-performance.now())
}
function lineup(){
 return state.players.map((p,i)=>'<div class="person'+(state.phase==='play'&&p.id===state.turn?' current':'')+'"><strong>' +esc(p.name)+(p.id===state.id?' (you)':'')+'</strong><small>'+(!p.online?'Offline':p.failed?'Out':state.phase==='lobby'?i?'Ready':'Host':p.count+' clues')+'</small></div>').join('')
}
function lobby(){
 const url=new URL(location.href)
 if(['localhost','127.0.0.1'].includes(url.hostname)&&lan)url.hostname=lan
 url.searchParams.set('join',state.code)
 show('lobby','Detective lobby','Room code · '+state.code,'<p>Share this code or link with detectives on the same network.</p><div class="code">'+state.code+'</div><input id="link" readonly aria-label="Invite link" value="'+esc(url.href)+'">'+button('copy','Copy link','secondary')+lineup()+(host()?button('start','Start investigation','primary',state.players.filter(p=>p.online).length<2?'disabled':''):'<p class="fine">Waiting for the host to start.</p>')+button('solo','Leave room','secondary'),'',true)
}
function players(){
 show('players','Detectives',pass()?'Pass & play':'Room · '+state.code,lineup()+(pass()?button('next','End turn')+button('accuse','Make accusation','secondary'):'<p class="fine">The first correct accusation wins. If someone disconnects they have one minute to return.</p>')+button('leave','Leave game','secondary'))
}
function next(){
 close()
 if(!pass())return
 const recipient=table.pass()
 passUsed=false
 document.body.classList.add('passing')
 show('handoff',recipient,'Pass the device','<p>Keep your casebook private. Take the device when you’re ready to investigate.</p>'+button('take','Begin turn'),'',true)
}
function help(){
 cue('intro',true)
 show('help','The midnight train','Case briefing · 1938','<p>'+brief+'</p><h2>How to play</h2><p>Search each room and interview the six suspects by selecting their portraits. Revisit each room for a second lead. At midnight you can still review the evidence and accuse.</p><p>All recorded evidence is reliable. Cross off impossible answers in your casebook. A condition works in one direction. Linked reports stand or fall together. Conflicting reports cannot both be true.</p><p>Take one action per turn. Interviews appear on every evidence wall. Room clues and notes stay private. One wrong accusation takes you out. In multiplayer, the first correct accusation wins.</p><p class="fine">Drag to orbit · Scroll to zoom · Esc to close</p>'+button('close','Return to hotel')+(!state.code?'<div class="row">'+button('restart','New solo case','secondary')+button('modes','Ways to play','secondary')+'</div>':''))
}
document.addEventListener('pointerdown',()=>music())
document.addEventListener('click',async e=>{
 const el=e.target.closest('[data-do]')
 if(!el)return
 const action=el.dataset.do,i=Number(el.dataset.i)
 if(!state&&!['audio','plus','minus','reset'].includes(action))return notice('Connecting…')
 switch(action){
 case 'plus':scene.zoom(1.16);break
 case 'minus':scene.zoom(.862);break
 case 'reset':scene.reset();break
 case 'audio':toggle();updateAudio();break
 case 'lead':inspect(i);break
 case 'clue':el.disabled=true;submit('clue',{index:i,question:interviewIndex(i)?Number($('#question').value):undefined});break
 case 'book':journal();break
 case 'source':journal(i);break
 case 'wall':
   mode='wall'
   openWall(panel,state,card,sessionStorage,dismiss,()=>journal())
   $('#wallturn').textContent=state.turn?whose()+'’s turn':''
   break
 case 'mark':{
   const k=Math.floor(i/6),v=i%6
   const value=(marks[k][v]+1)%3
   if(value===2&&!card.facts[k].includes(2))marks[k]=marks[k].map(a=>a===2?0:a)
   marks[k][v]=value===2&&card.facts[k].includes(2)?0:value
   save()
   const scroll=$('#log').scrollTop
   journal();$('#log').scrollTop=scroll
   document.querySelectorAll('#cast button').forEach((b,j)=>b.classList.toggle('out',card.marks[0][j]===1))
   break
 }
 case 'accuse':accusation();break
 case 'confirm':{
   const values=categories.map((_,k)=>$('#guess'+k).value)
   if(values.includes(''))return notice('Choose a suspect, weapon and location.')
   const guess=values.map(Number)
   if(canAct())readCharge(guess)
   submit('accuse',{guess});break
 }
 case 'multi':multi();break
 case 'local':submit('local',{size:Number($('#size').value)});break
 case 'next':next();break
 case 'take':close();document.body.classList.remove('passing');load(table.view());break
 case 'help':help();break
 case 'modes':silence();modes();break
 case 'standalone':{
   const url='The%20Last%20Alibi.html#pass',head=await fetch(url,{method:'HEAD'}).catch(()=>null)
   if(!head?.ok)return notice('The standalone edition is not on this server. Run npm run build first.')
   const net=navigator.connection?.type,mb=Math.round(head.headers.get('Content-Length')/1e6)
   if(net==='cellular'||!['wifi','ethernet'].includes(net)&&matchMedia('(pointer:coarse)').matches)
     return show('download','Large download','Pass & play','<p>The standalone edition is '+(mb?mb+' MB':'a large file')+'. On mobile data, connect to Wi-Fi first.</p><a class="primary" href="'+url+'">Continue</a>'+button('modes','Back','secondary'))
   location.href=url;break
 }
 case 'close':dismiss();break
 case 'restart':case 'leave':silence();show('leave','Close this case?','Confirm','<p>Your current progress will be lost.</p>'+button('solo','Open new solo case')+button('close','Cancel','secondary'));break
 case 'solo':invite='';if(!offline)history.replaceState(null,'',location.pathname);submit('solo',{number:state.number+1});break
 case 'host':case 'join':{
   const name=$('#name').value.trim(),code=$('#join').value.trim().toUpperCase()
   if(!name)return notice('Enter your name.')
   if(action==='join'&&code.length!==5)return notice('Enter the five-character room code.')
   submit(action,{name,code});break
 }
 case 'copy':{
   $('#link').select()
   try{await navigator.clipboard.writeText($('#link').value);el.textContent='Copied'}
   catch{el.textContent=document.execCommand('copy')?'Copied':'Select the link and copy'}
   break
 }
 case 'again':case 'start':submit(action);break
 }
})
if(offline){submit('solo');welcome()}
else connect()
