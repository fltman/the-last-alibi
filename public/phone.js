import {cast,rooms,names,categories,leads,evidenceCard,evidenceSummary,cardGrid,cardGuide,openWall,followups,questions,interviewIndex,sourceName} from './data.js'
const $=q=>document.querySelector(q),dialog=$('#dialog')
const code=new URLSearchParams(location.search).get('join')?.toUpperCase()
const storeKey='meridian-tv-'+code
const ticket=localStorage[storeKey] ||= Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const btn=(op,text,cls='primary',more='')=>'<button class="'+cls+'" data-op="'+op+'" '+more+'>'+text+'</button>'
const photo=i=>'<div class="photo" style="--x:'+i%3*50+'%;--y:'+Math.floor(i/3)*100+'%"></div>'
const leadName=sourceName
let state,me,pencil,card,lastRender='',busy=false,queued,timer,stopped=false
function modal(id,title,subtitle,body){
  dialog.classList.remove('wallDialog')
  dialog.innerHTML=btn('close','×','close','aria-label="Close"')+'<small>'+subtitle+'</small><h1 id="heading">'+title+'</h1>'+body+'<p class="error"></p>'
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
function error(msg){$(dialog.open?'.error':'#alert').textContent=msg}
const portraitKey='meridian-portrait-v1'
const avatar=p=>p.portrait?btn('portrait','<img alt="" src="/portraits/'+esc(p.id)+'.jpg">','detective'+(p.id===me.id?' mine':''),'data-player="'+esc(p.id)+'" aria-label="Enlarge portrait of '+esc(p.name)+'"'):''
function savedPortrait(){
  try{
    const url=localStorage.getItem(portraitKey)
    if(url?.length<=34000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(url))return url
  }catch{}
  return ''
}
async function squarePhoto(src,size,limit){
  const image=new Image()
  image.src=src
  await image.decode()
  const w=image.naturalWidth,h=image.naturalHeight,side=Math.min(w,h)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  // Re-encode just the visible crop. No original file or EXIF location is uploaded.
  canvas.getContext('2d').drawImage(image,(w-side)/2,(h-side)/2,side,side,0,0,size,size)
  for(const quality of [.86,.72,.56,.4]){
    const url=canvas.toDataURL('image/jpeg',quality)
    if(url.startsWith('data:image/jpeg;base64,')&&url.length<=limit)return url
  }
  throw Error('Could not resize the image')
}
function portraitPanel(panel){
  let portrait=savedPortrait(),photo='',controller,cancel
  function render(status=''){
    const preview=photo||portrait
    const print=preview?'<button type="button" class="print" id="enlargePhoto" aria-label="Enlarge portrait"><img src="'+esc(preview)+'" alt="'+(photo?'Selfie preview':'Detective portrait')+'"></button>':'<div class="print"><img class="crest" src="/icon.svg" alt=""></div>'
    panel.innerHTML='<div class="studio">'+print+'<div><small>'+(photo?'Your selfie':portrait?'Your portrait':'Noir portrait · Optional')+'</small>'+
      (photo?'<button type="button" id="develop">Create noir portrait</button><button type="button" id="cancelPhoto">Discard selfie</button>':
      '<input hidden type="file" id="camera" accept="image/*" capture="user"><button type="button" id="takePhoto">'+(portrait?'Retake selfie':'Take a selfie')+'</button>'+
      (portrait?'<button type="button" id="removePhoto">Remove portrait</button>':'<input hidden type="file" id="album" accept="image/*"><button type="button" id="selectPhoto">Choose photo</button>'))+
      '</div></div><div class="studioNote" role="status">'+esc(status||(photo?'Create sends this crop through the host to OpenRouter and Google Gemini. Only the finished portrait is saved on this browser and shared at the table.':portrait?'Saved on this browser. Visible to everyone at the table when you join.':''))+'</div>'
    for(const [button,input] of [['#takePhoto','#camera'],['#selectPhoto','#album']]){
      if(!$(button))continue
      $(button).onclick=()=>$(input).click()
      $(input).onchange=async e=>{
        const file=e.target.files[0]
        if(!file)return
        const url=URL.createObjectURL(file)
        try{
          photo=await squarePhoto(url,512,180000)
          if(panel.isConnected)render()
        }catch{if(panel.isConnected)render('Cannot read that photo. Try a different one.')}
        finally{URL.revokeObjectURL(url)}
      }
    }
    if($('#cancelPhoto'))$('#cancelPhoto').onclick=()=>{
      photo='';render()
    }
    if($('#removePhoto'))$('#removePhoto').onclick=()=>{
      portrait=''
      try{localStorage.removeItem(portraitKey);render()}
      catch{render('Removed for this game only. Browser storage is unavailable.')}
    }
    if($('#enlargePhoto'))$('#enlargePhoto').onclick=()=>modal('portrait',photo?'Selfie preview':'Your portrait','Hotel Meridian','<img class="bigPortrait" src="'+esc(preview)+'" alt="Portrait">'+btn('close','Back','secondary'))
    if($('#develop'))$('#develop').onclick=develop
  }
  function showProgress(job){
    const stages=['Sending photo…','Developing portrait…','Finishing portrait…']
    panel.innerHTML='<div class="studio developing">'+
      '<div class="print"><img src="'+esc(photo)+'" alt=""></div>'+
      '<div class="process"><small id="photoStep"></small><strong id="photoStage" role="status"></strong>'+
      '<div class="elapsed"><i aria-hidden="true"></i><span id="photoTime" role="timer">0:00</span></div></div></div>'+
      '<div class="studioNote" role="status" id="photoHint">Keep this page open while we create your portrait.</div>'+
      '<button type="button" class="secondary" id="cancelPhoto">Cancel</button>'
    const stage=$('#photoStage'),step=$('#photoStep'),clock=$('#photoTime'),hint=$('#photoHint')
    const joinButton=$('#joinGame')
    joinButton.textContent=portrait?'Join with saved portrait':'Join without portrait'
    const start=Date.now()
    const timer=setInterval(()=>{
      if(!panel.isConnected){clearInterval(timer);job.abort();return}
      const seconds=Math.floor((Date.now()-start)/1000)
      clock.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
      if(seconds>=25&&!hint.dataset.slow){
        hint.dataset.slow='true'
        hint.textContent='Still working. You can wait here or cancel and keep your selfie for another try.'
      }
    },1000)
    function phase(index){
      step.textContent='Step '+(index+1)+' of 3'
      stage.textContent=stages[index]
    }
    phase(0)
    function stop(){
      clearInterval(timer)
      joinButton.textContent='Join game'
      cancel=null
    }
    cancel=()=>{
      controller=null
      stop()
      job.abort()
      render('Cancelled. Your selfie is still here.')
    }
    $('#cancelPhoto').onclick=cancel
    return {phase,stop}
  }
  async function develop(){
    if(controller)return
    const job=controller=new XMLHttpRequest()
    const progress=showProgress(job)
    let message='Portrait unavailable. Try again or join without it.'
    try{
      const result=await new Promise((resolve,reject)=>{
        job.open('POST','/portrait')
        job.setRequestHeader('Content-Type','application/json')
        job.timeout=95000
        job.responseType='json'
        job.upload.onload=()=>progress.phase(1)
        job.onload=()=>resolve(job.response)
        job.onerror=job.onabort=reject
        job.ontimeout=()=>{message='The portrait took too long. Try again or join without it.';reject()}
        job.send(JSON.stringify({code,ticket,photo}))
      })
      if(controller!==job||!panel.isConnected)return
      if(result?.error)message=result.error
      else if(/^data:image\/(png|jpeg|webp);base64,/.test(result?.image)){
        progress.phase(2)
        const url=await squarePhoto(result.image,256,34000)
        if(controller!==job||!panel.isConnected)return
        portrait=url;photo='';message='Portrait ready. Saved on this browser and visible at the table when you join.'
        try{localStorage.setItem(portraitKey,portrait)}
        catch{message='Portrait ready for this game. Browser storage is full.'}
      }
    }catch{}finally{
      if(controller===job){
        progress.stop()
        controller=null
        if(panel.isConnected)render(message)
      }
    }
  }

  render()
  return ()=>{
    cancel?.()
    return portrait
  }
}
function join(){
  if($('#name'))return
  state=null;me=null;lastRender='';dialog.close()
  $('#actions').hidden=true
  $('#main').innerHTML='<div id="joinPanel"><small>Table · '+esc(code)+'</small><h1>Join the investigation</h1><p>Interviews are shared. Your searches and notes stay private.</p><form><label>Detective name<input id="name" required maxlength="16" autocomplete="nickname" placeholder="Your name" value="'+esc(localStorage.getItem('detective')||'')+'"></label><div id="studio"></div><button id="joinGame" class="primary">Join game</button></form></div>'
  const currentPortrait=portraitPanel($('#studio'))
  $('form').onsubmit=e=>{e.preventDefault();const name=$('#name').value.trim();send('join',{name,portrait:currentPortrait()})}
}
function display(next){
  const prev=state,oldCount=me?.count||0
  state=next;me=state.players.find(p=>p.id===state.id)
  // Remember only the accepted name. Tickets and clues stay scoped to the table.
  if(prev?.id!==me.id)localStorage.setItem('detective',me.name)
  if(prev?.round!==state.round||prev?.phase!==state.phase||state.phase==='end'||(me.failed&&!prev?.players.find(p=>p.id===state.id)?.failed))dialog.close()
  if(prev?.round!==state.round)pencil=JSON.parse(localStorage[storeKey+state.round]||'null')||names.map(row=>row.map(()=>0))
  const key=JSON.stringify([state.phase,state.round,state.lead,state.reading,state.acted,state.ply,state.turn,state.phase==='lobby'?state.players:me,state.result,pencil])
  if(key===lastRender)return
  lastRender=key
  card=evidenceCard(state.clues,pencil)
  $('#meta').textContent='Table '+code+' · Case '+state.number
  $('#actions').hidden=state.phase!=='play'
  let body=''
  if(state.phase==='lobby'){
    const ready=state.players.filter(p=>p.online).length
    body='<h1>Detective lobby</h1><p>Welcome, '+esc(me.name)+'. Take turns in the order below. Search a room, interview someone or accuse. The turn passes automatically after each action. Watch the TV for surprise cards.</p><br>'+state.players.map(p=>'<div class="person">'+avatar(p)+'<strong>'+esc(p.name)+'</strong><small>'+(p.online?'Ready':'Away')+'</small></div>').join('')
    if(state.lead&&ready<2)body+='<p class="fine" role="status">Two detectives must be ready to start. Keep both phones on this page.</p>'
    body+=state.lead?btn('start','Start investigation','primary',ready<2?'disabled':''):'<p class="fine">Waiting for the host to start.</p>'
    body+=btn('leave','Leave table','secondary')
  }else if(state.phase==='end'){
    const [a,b,c]=state.solution
    body='<small>Case closed</small><h1>'+(state.result?esc(state.result.name)+' solved it':'The killer escaped')+'</h1><div class="lead">'+photo(a)+'<p>'+cast[a][0]+' killed Victor Hale in the '+rooms[c]+' with the '+names[1][b].toLowerCase()+'.</p></div><p>'+cast[a][2]+'</p>'+(state.lead?btn('again','Next case'):'<p>Waiting for the next case.</p>')
  }else if(state.reading){
    dialog.close()
    $('#actions').hidden=true
    body='<small>Final accusation</small><h1>'+esc(state.reading)+' has accused someone.</h1><p>Listen to the narrator on the TV.</p>'
  }else if(me.failed){
    body='<h1>Wrong accusation</h1><p>You’re out of the race. Follow the remaining detectives on the TV.</p>'
  }else{
    body='<div class="person">'+avatar(me)+'<div class="identity"><div class="leadname">'+esc(me.name)+'</div><small>'+me.count+' / 18 clues</small></div></div><div id="wait" class="turn" role="status"></div>'
    if(state.chance)body+='<aside class="incident"><small>◆ Chance · Round '+state.lap+'</small><strong>'+state.chance.title+'</strong>'+state.chance.detail+(state.exempt?' <em>No matching lead left. Choose freely.</em>':'')+'</aside>'
    for(const base of [0,6]){
      body+='<small>'+(base?'Interview a suspect':'Search a room')+'</small><section class="pickgrid">'
      for(let j=0;j<6;j++){
        const first=state.clues.some(c=>c.index===j)
        const i=base?base+j:first?12+j:j,seen=state.clues.some(c=>c.index===i)
        body+=btn('inspect',(base?photo(j):'')+'<span>'+(base?cast[j][0].split(' ')[0]:rooms[j]+(first&&!seen?' · II':''))+'</span>'+(state.tips[i]?'<em>'+state.tips[i]+'</em>':''),seen?'seen':'','data-index="'+i+'" '+(!seen&&(!canAct()||!state.available.includes(i))?'disabled':''))
      }
      body+='</section>'
    }
    body+='<p class="fine">Interviews go on every wall. Search each room twice. II marks a private follow-up. One wrong accusation ends your investigation.</p>'
  }
  $('#main').innerHTML=body
  if(state.reading)return
  // Only an unsubmitted action expires. Keep evidence and scroll position.
  if(prev&&prev.ply!==state.ply&&dialog.open&&dialog.querySelector('[data-op="confirm"],[data-op="clue"]'))dialog.close()
  if(state.phase==='play'&&prev?.round===state.round&&me.count>oldCount){
    const newest=state.clues.at(-1)
    if(dialog.open&&dialog.refreshWall)dialog.refreshWall(state,card)
    else if(dialog.open&&$('#bookturn'))book()
    else if(state.turn===state.id&&state.acted)inspect(newest.index)
    else if(interviewIndex(newest.index))$('#alert').textContent='Shared interview · '+leadName(newest.index)+' added to your wall.'
  }
  showTurn()
}
function canAct(){return state?.phase==='play'&&state.turn===state.id&&!state.acted}
function inspect(i){
  const clue=state.clues.find(c=>c.index===i)
  if(!clue&&(!canAct()||!state.available.includes(i)))return
  const interview=interviewIndex(i)
  const detail=interview?null:(i<6?leads[i]:followups[i-12])
  let body=interview?'<div class="lead">'+photo(i-6)+'<p>'+cast[i-6][2]+'</p></div>':'<h2>'+detail[0]+'</h2><p>'+detail[1]+'</p>'
  if(interview){
    body+=clue?'<blockquote>'+cast[i-6][3]+'</blockquote><strong>'+clue.question+'</strong><p>“'+clue.reply+'”</p>':'<label>Choose a question<select id="question">'+questions.map((q,j)=>'<option value="'+j+'">'+q+'</option>').join('')+'</select></label>'
  }
  body+=clue?'<small id="leadturn" role="status"></small><div class="note"><small>'+(interview?'Shared interview':'Private')+' · '+clue.type+'</small><p>'+clue.text+'</p><strong class="deduction">'+evidenceSummary(clue)+'</strong></div>'+btn('wall','View on wall','secondary','data-index="'+i+'"')+btn('book','Casebook')+btn('close','Continue','secondary'):btn('clue','Investigate','primary','data-index="'+i+'"')
  modal('inspect',leadName(i),interview?cast[i-6][1]:'Hotel Meridian',body)
  showTurn()
}
function showTurn(){
  if(!state||state.phase!=='play'||state.reading)return
  const mine=state.turn===me.id
  const current=state.players.find(p=>p.id===state.turn)
  const done=mine&&state.acted
  const turn=done?'Next turn starts automatically':mine?'Your turn':(current?.name||'Another detective')+'’s turn'
  if($('#wait')){
    $('#wait').textContent=done?'Lead filed · Next turn starts automatically.':turn+' · '+(mine?(me.count===18?'Make your accusation.':'Search, interview or accuse.'):'Review your casebook while you wait.')
    $('#wait').classList.toggle('mine',mine)
  }
  for(const button of document.querySelectorAll('[data-op="accuse"],[data-op="confirm"],[data-op="clue"]')){
    button.disabled=!canAct()
    if(button.dataset.op==='clue')button.textContent=canAct()?(interviewIndex(+button.dataset.index)?'Question suspect':button.dataset.index>=12?'Follow up':'Search room'):turn
  }
  $('#actions [data-op="accuse"]').hidden=done
  if($('#leadturn'))$('#leadturn').textContent=turn
  if($('#bookturn'))$('#bookturn').textContent=turn
  if($('#wallturn'))$('#wallturn').textContent=turn
}
function book(source){
  card=evidenceCard(state.clues,pencil)
  const grid=cardGrid(card,(op,text,cls,attrs,i)=>btn(op,text,cls,attrs+' data-index="'+i+'"'))
  const from=source==null?[]:card.sources[Math.floor(source/6)][source%6]
  const log=state.clues.slice().reverse().map(c=>'<div class="note'+(from.includes(c.index)?' linked':'')+'"><small>'+leadName(c.index)+(interviewIndex(c.index)?' · Shared':' · Private')+'</small><p>'+c.text+'</p><strong class="deduction">'+evidenceSummary(c)+'</strong></div>').join('')
  modal('book','Casebook','My leads · '+me.count+' leads','<small id="bookturn"></small>'+btn('wall','Evidence wall','secondary')+'<p class="fine">'+cardGuide+'</p><div class="grid">'+grid+'</div><div id="history">'+(log||'No evidence yet.')+'</div>'+btn('accuse','Accuse','primary red'))
  showTurn()
  $('#history .linked')?.scrollIntoView({block:'nearest'})
}
function accuse(){
  modal('accuse','Make an accusation','Final decision','<p>Choose carefully. A wrong accusation ends your investigation.</p>'+names.map((group,k)=>'<label>'+categories[k]+'<select><option value="">Choose…</option>'+group.map((name,i)=>'<option value="'+i+'" '+(card.facts[k][i]===1?'disabled':card.marks[k][i]===2?'selected':'')+'>'+name+'</option>').join('')+'</select></label>').join('')+btn('confirm','Seal accusation','primary red')+btn('book','Review casebook','secondary'))
}
async function send(action,extra={}){
  if(stopped)return
  if(busy){
    if(action!=='poll'&&!queued)queued=[action,{round:state?.round,ply:state?.ply,...extra}]
    return
  }
  clearTimeout(timer);busy=true
  if(action!=='poll')error('')
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),6000)
  try{
    const reply=await fetch('/party',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({code,ticket,action,round:state?.round,ply:state?.ply,...extra}),signal:abort.signal})
    const data=await reply.json()
    $('#connection').textContent=''
    if(data.expired){stopped=true;dialog.close();$('#main').innerHTML='';$('#actions').hidden=true}
    if(data.state)display(data.state)
    if(data.join)join()
    if(data.error)error(data.error)
  }catch{
    $('#connection').textContent='Reconnecting… Check that you’re on the same Wi-Fi as the TV.'
  }finally{
    busy=false;clearTimeout(timeout)
    if(queued){const next=queued;queued=null;send(...next)}
    else if(!stopped&&!document.hidden)timer=setTimeout(()=>send('poll'),state?1100:3500)
  }
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-op]')
  if(!b||b.disabled)return
  const op=b.dataset.op,i=Number(b.dataset.index)
  if(op==='start'||op==='leave'||op==='again')return send(op)
  if(op==='close')dialog.close()
  else if(op==='portrait'){
    const player=state.players.find(p=>p.id===b.dataset.player)
    if(player?.portrait)modal('portrait',esc(player.name),'Detective · Hotel Meridian','<img class="bigPortrait" src="/portraits/'+esc(player.id)+'.jpg" alt="Detective portrait">'+btn('close','Back','secondary'))
  }
  else if(op==='inspect')inspect(i)
  else if(op==='book')book()
  else if(op==='accuse'&&canAct())accuse()
  else if(op==='source')book(i)
  else if(op==='wall'){
    openWall(dialog,state,card,localStorage,()=>dialog.close(),()=>book(),i)
    showTurn()
  }
  else if(op==='mark'){
    const k=Math.floor(i/6),v=i%6,n=(pencil[k][v]+1)%3
    if(n===2&&!card.facts[k].includes(2))pencil[k]=pencil[k].map(a=>a===2?0:a)
    pencil[k][v]=n===2&&card.facts[k].includes(2)?0:n
    localStorage[storeKey+state.round]=JSON.stringify(pencil)
    const scroll=$('#history').scrollTop;book();$('#history').scrollTop=scroll
  }else if(op==='confirm'){
    const values=[...dialog.querySelectorAll('select')].map(el=>el.value)
    if(values.includes(''))return error('Choose all three answers.')
    send('accuse',{guess:values.map(Number)})
  }else if(op==='clue'&&canAct())send(op,{index:i,question:interviewIndex(i)?Number($('#question').value):undefined})
})
document.addEventListener('visibilitychange',()=>{if(!document.hidden)send('poll')})
send('poll')
