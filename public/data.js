export const cast = [
  ['Vera Voss','The chanteuse','Hale owned every recording she ever made. Tonight she asked for the masters back.','“I was due on stage at eleven. Then the lights went out.”','#dd5354'],
  ['Jack Flynn','The reporter','He came looking for the ledger that tied Hale to a string of disappearances.','“Hale promised me the story of my life. He was right.”','#4aa3c5'],
  ['Mei Lin','The architect','She designed the Meridian. Hale put his own name on the cornerstone.','“I know every way in and out of this place. So did he.”','#5fb592'],
  ['Arthur Graves','The banker','A run on his bank left him owing Hale a fortune, payable at midnight.','“One more hour. That was all I needed.”','#daa34e'],
  ['Cora Bell','The proprietor','Hale planned to tear down her jazz club to build another hotel.','“People tell you things when they think you’re listening to the band.”','#b687c7'],
  ['Theo Ward','The secretary','Hale caught him copying the guest register for a rival hotel.','“I put him in the lift myself at half past ten. Alive.”','#ced1c7']
]
export const rooms = ['Library','Ballroom','Dining Room','Billiard Room','Grand Lobby','Velvet Bar']
export const weapons = ['Fountain pen','Silk scarf','Revolver','Ice pick','Paperweight','Poison']
export const names = [cast.map(c=>c[0]),weapons,rooms]
export const categories = ['Suspect','Weapon','Location']
export const leads = [
  ['A torn page','A folded sheet of hotel stationery peeks out of an atlas.'],
  ['A dropped telegram','A yellow envelope lies beneath the piano pedal.'],
  ['The place card','Someone has written on the back of Hale’s name card.'],
  ['The score sheet','There’s a message in the margin, half buried under chalk dust.'],
  ['The night register','The porter tucked a note inside the leather cover.'],
  ['A waiter’s receipt','A pencil sketch covers the back of the last tab of the night.']
]
export const brief = 'At eleven, the lift opened on the lifeless body of hotel magnate Victor Hale. Someone moved him from the scene. The last train leaves at midnight. Identify the killer, the weapon and the room where he died.'

export const followups=[
  ['A pencilled deduction','A rubbed page reveals the entry someone tried to erase.'],
  ['Under the piano','The tuner left a carbon copy of his report inside the lid.'],
  ['A second sitting','The waiter remembers which table sent back a full plate.'],
  ['Behind the rack','The chalk marks match an entry in the porter’s log.'],
  ['Switchboard record','The operator kept a list of calls after eleven.'],
  ['A mirrored reflection','An enlarged press photograph reveals the reflection behind the bar.']
]
export const questions=['What did you hear?','What are you hiding?','What can you prove?']
export const testimony=[
  ['Two bars into my song, the piano stopped. I could hear the lift bell from the stage.','My contract was in his pocket. I would have paid a fortune for that piece of paper.','My pianist kept the running order. Look on the back, in blue ink.'],
  ['A shutter clicked in the dark. Somebody else was working this story.','I sold a copy of the ledger. Hale thought there was only one.','My editor has the original wire. The time stamp is still on it.'],
  ['Water rattled in the service pipes. Someone had opened the staff entrance.','There is a passage on the first plan that never made the final drawings.','I drew every doorway. Compare the floor plan with the porter’s route.'],
  ['The hall clock chimed twice before it stopped. I counted every stroke.','Those bank drafts bear my signature. The dates are somebody else’s work.','The cashier initialled the deposit slip. She remembers the details.'],
  ['Three short knocks. That was our signal to let the musicians in.','I kept a second set of books. Hale had started asking about it.','I saved the coat tickets from that night. Check the numbers against the register.'],
  ['The switchboard buzzed after I sent the lift up. Nobody spoke.','I changed an appointment in his diary. He was never meant to meet that visitor.','I made a carbon copy before he tore up the page. I still have it.']
]
export const interviewIndex=i=>i>=6&&i<12
export const sourceName=i=>interviewIndex(i)?cast[i-6][0]:rooms[i%6]+(i>=12?' · Follow-up':'')

// Derive the card only from the clues on this device. Personal pencil marks
// never participate in a deduction. 1 = ruled out, 2 = proved, 3 = either.
export function evidenceCard(clues,pencil){
  const facts=names.map(row=>row.map(()=>0))
  const sources=names.map(row=>row.map(()=>[]))
  for(const clue of clues){
    if(clue.kind==='exclude')for(const v of clue.vals){
      facts[clue.k][v]=1
      sources[clue.k][v].push(clue.index)
    }
  }
  for(const clue of clues){
    if(!clue.options)continue
    for(const [k,v] of clue.options){
      if(!facts[k][v])facts[k][v]=3
      sources[k][v].push(clue.index)
    }
  }
  const marks=facts.map((row,k)=>row.map((fact,i)=>{
    if(fact===1||fact===2)return fact
    const note=pencil[k][i]
    return (note===2&&row.includes(2)?0:note)||fact
  }))
  return {facts,marks,sources}
}
export function evidenceSummary(c){
  if(c.kind==='exclude')return 'Ruled out · '+c.vals.map(i=>names[c.k][i]).join(' & ')
  const [a,b]=c.options.map(([k,i])=>names[k][i])
  if(c.kind==='implies')return a+' → '+b+'. If the second is ruled out, cross off the first.'
  if(c.kind==='same')return a+' ↔ '+b+'. Both true or both false.'
  return a+' / '+b+'. At most one can be true.'
}
export function cardGrid(card,button){
  return names.map((row,k)=>'<section><small>'+categories[k]+'</small>'+row.map((name,i)=>{
    const value=card.marks[k][i],fact=card.facts[k][i]
    const fixed=fact===1||fact===2
    const attrs='aria-label="'+name+' · '+['Unmarked','Ruled out','Selected','Linked evidence'][value]+(fixed?' · Show evidence':'')+'"'
    return button(fixed?'source':'mark','<b>'+['','×','✓','?'][value]+'</b>'+name,
        'cell '+['','elim','pick','maybe'][value]+(fixed?' fact':''),attrs,k*6+i)
  }).join('')+'</section>').join('')
}
export const cardGuide='A solid × comes from evidence. Tap it to see why. A ? flags a connection. Tap to pencil in × or ✓, then tap again to clear.'
// Both files look like {"version":"1.0.0","date":"2026-12-19"}. The strict format also makes them safe to show.
export function newerVersion(latest,running){
  const valid=v=>/^\d+\.\d+\.\d+$/.test(v?.version)&&/^\d{4}-\d\d-\d\d$/.test(v?.date)
  return valid(latest)&&valid(running)&&latest.version.localeCompare(running.version,undefined,{numeric:true})>0
}
export const playModes=[
 ['Solo','One detective against the clock. Search the rooms, question the suspects and name the killer before the midnight train.',{do:'close',label:'Play solo'},{do:'close',label:'Play solo'}],
 ['Pass & play','Two to six detectives share one device and pass it between turns. Each casebook stays private.',{fine:'Opens the standalone edition on this device. A large download.',do:'standalone',label:'Pass & play'},{do:'multi',label:'Pass & play'}],
 ['Room with a code','Every detective plays on their own phone or computer. One hosts a room and shares the five-character code. The others join with it.',{do:'multi',label:'Host or join a room'},{fine:'Needs the game server. Open Play Multiplayer.command in the game folder, then host a room.'}],
 ['TV table','The big screen shows the hotel, whose turn it is and every interview, read aloud for the room. Detectives join with the QR code and keep their notes private on their phones.',{fine:'Open it on the screen everyone can see. By default it only opens on the computer that runs the game.',href:'tv.html',label:'Open TV view'},{fine:'Needs the game server. Double-click Play on TV.command in the game folder and show that window on the TV.'}]
]

export function threadEnds(clue){
  if(clue.options)return clue.options.map(([k,i])=>k*6+i)
  const target=clue.k*6+clue.vals[0]
  const source=interviewIndex(clue.index)?clue.index-6:12+clue.index%6
  return [source,target]
}

// Each thread represents one concrete piece of testimony. No state from
// another detective (or from the host's solution) is used here.
export function openWall(dialog,state,card,storage,close,back,initial){
  let clues=state.clues.slice().reverse()
  const labels=names.flat()
  const key='meridian-wall-'+state.round+'-'+state.id+'-'
  let focus=-1,page=Math.max(0,clues.findIndex(c=>c.index===initial))
  dialog.classList.add('wallDialog')
  dialog.innerHTML='<div class="wallbar"><button class="toBook">‹ Casebook</button><h1 id="heading">Evidence wall</h1><button class="close" aria-label="Close">×</button></div><div class="wallstatus"><span class="wallCount">My leads · '+clues.length+' / 18</span><span id="wallturn"></span></div>'+
    '<div class="pinboard">'+labels.map((label,i)=>{
      const v=i%6,k=Math.floor(i/6),m=card.marks[k][v]
      return '<button class="print sheet'+k+'" data-pin="'+i+'" style="--tilt:'+[-3,2,-1,3,-2,1][(i*5+k)%6]+'deg;--x:'+v%3*50+'%;--y:'+Math.floor(v/3)*100+'%" aria-label="'+label+'"><u></u><i></i><span>'+label+'</span><b>'+['','×','✓','?'][m]+'</b></button>'
    }).join('')+'<svg class="threads" aria-hidden="true"></svg></div>'+
    '<div class="wallpaper"><div class="wallnav"><button aria-label="Previous clue">‹</button><button class="allNotes"></button><button aria-label="Next clue">›</button></div><div class="statement"></div><input maxlength="160" placeholder="Add a private note…" aria-label="Private note" /></div><p class="error"></p>'
  const el=q=>dialog.querySelector(q)
  const pins=Array.from(dialog.querySelectorAll('.print'))
  const prev=el('.wallnav button:first-child'),next=el('.wallnav button:last-child')
  const board=el('.pinboard'),note=el('.wallpaper input'),all=el('.allNotes')
  const selected=()=>focus<0?clues:clues.filter(c=>threadEnds(c).includes(focus)||(interviewIndex(c.index)?c.index-6:12+c.index%6)===focus)
  function draw(){
    const box=board.getBoundingClientRect()
    const points=pins.map(pin=>{
      const r=pin.querySelector('u').getBoundingClientRect()
      return [r.left-box.left+r.width/2,r.top-box.top+r.height/2]
    })
    const current=selected()[page]
    const path=(c,pair=threadEnds(c))=>{
      const [a,b]=pair
      const [[x,y],[u,v]]=[points[a],points[b]]
      if(a===b)return '<path class="'+(c===current?'lit':'')+'" d="M'+x+' '+y+' c -60 -24 60 -24 0 0"/>'
      const bend=Math.abs(y-v)>Math.abs(x-u)?14:0
      return '<path class="'+(c===current?'lit':'')+'" d="M'+x+' '+y+' Q'+((x+u)/2+bend)+' '+((y+v)/2+12)+' '+u+' '+v+'"/>'
    }
    const ends=current?threadEnds(current):[]
    const anchor=current?(interviewIndex(current.index)?current.index-6:12+current.index%6):-1
    const trace=current&&!ends.includes(anchor)?path(current,[anchor,ends[0]]):''
    el('.threads').innerHTML=clues.filter(c=>c!==current).map(c=>path(c)).join('')+trace+(current?path(current):'')
  }
  function show(){
    const list=selected(),c=list[page],ends=c?threadEnds(c):[]
    if(c)ends.push(interviewIndex(c.index)?c.index-6:12+c.index%6)
    pins.forEach((pin,i)=>{
      pin.classList.toggle('related',ends.includes(i)||focus===i)
      pin.classList.toggle('distant',(focus>=0||!!c)&&!ends.includes(i)&&focus!==i)
      pin.setAttribute('aria-pressed',String(focus===i))
      pin.classList.toggle('written',!!storage[key+i])
    })
    prev.disabled=next.disabled=list.length<2
    all.disabled=focus<0
    all.textContent=(focus<0?'All leads':labels[focus]+' ×')+' · '+(list.length?page+1:0)+' / '+list.length
    const text=el('.statement')
    if(c){
      const source=sourceName(c.index)
      text.innerHTML='<strong>'+(interviewIndex(c.index)?'Shared · ':'Private · ')+source+' · '+c.type+'</strong>'+(c.reply?'<em>'+c.question+' “'+c.reply+'”</em> ':'')+c.text
    }else text.textContent=focus<0?'Collect a clue to pin the first thread. Tap any photo to add a note.':'No evidence yet. Tap the photo again to see all leads.'
    note.dataset.key=key+(focus<0?'general':focus)
    note.placeholder=focus<0?'Private case note…':'Note on '+labels[focus]+'…'
    if(document.activeElement!==note)note.value=storage[note.dataset.key]||''
    draw()
  }
  note.oninput=()=>{
    storage[note.dataset.key]=note.value
    if(focus>=0)pins[focus].classList.toggle('written',!!note.value)
  }
  pins.forEach((pin,i)=>pin.onclick=()=>{focus=focus===i?-1:i;page=0;show()})
  all.onclick=()=>{focus=-1;page=0;show()}
  prev.onclick=()=>{page=(page+selected().length-1)%selected().length;show()}
  next.onclick=()=>{page=(page+1)%selected().length;show()}
  const observer=new ResizeObserver(()=>{if(board.isConnected&&dialog.open)draw();else observer.disconnect()})
  function cleanup(){
    delete dialog.refreshWall
    observer.disconnect()
    dialog.classList.remove('wallDialog')
    dialog.removeEventListener('close',cleanup)
  }
  dialog.refreshWall=(next,updated)=>{
    clues=next.clues.slice().reverse()
    el('.wallCount').textContent='My leads · '+clues.length+' / 18'
    pins.forEach((pin,i)=>pin.querySelector('b').textContent=['','×','✓','?'][updated.marks[Math.floor(i/6)][i%6]])
    if(document.activeElement!==note){focus=-1;page=0}
    show()
  }
  el('.close').onclick=()=>{cleanup();close()}
  el('.toBook').onclick=()=>{cleanup();back()}
  dialog.addEventListener('close',cleanup)
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  show()
  observer.observe(board)
}
