import {randomInt,randomUUID} from 'node:crypto'
import {names,categories,questions,testimony,interviewIndex} from './public/data.js'
const indices=n=>Array.from({length:n},(_,i)=>i)
function shuffle(list){
  const copy=list.slice()
  for(let i=copy.length-1;i>0;i--){
    const j=randomInt(i+1)
    ;[copy[i],copy[j]]=[copy[j],copy[i]]
  }
  return copy
}
const negatives=[
  ['A press photograph places @ across town when Hale died.','A live radio broadcast gives @ an alibi.','The night porter never lost sight of @. Rule that suspect out.','A toll receipt proves @ was still on the bridge at eleven.'],
  ['The coroner ruled out the @.','The @ was under glass. The seal is intact.','The @ turned up in a locked safe. It was never used.','The laboratory found no trace of the @. Cross it off.'],
  ['The police cleared the @ after checking the dust on the floor.','The @ was under guard all evening. Hale never went in.','A timed photograph rules out the @ as the murder scene.','No disturbance in the @. The guests there were still playing cards.']
]
function statement([k,v]){
  const n=names[k][v]
  return [n+' killed Hale','the killer used the '+n.toLowerCase(),'Hale died in the '+n][k]
}
function link(kind,a,b){
  const A=statement(a),B=statement(b)
  const templates={
    implies:['If '+A+', then '+B+'.','The ledger leaves one condition. If '+A+', then '+B+'.','A reconstruction shows that if '+A+', then '+B+'.'],
    same:['These two reports stand or fall together. Either both are true or both false. '+A+' · '+B+'.','One source filed both reports. They are both true or both false. '+A+' · '+B+'.'],
    conflict:['At least one report is false. '+A+' · '+B+'.','These statements cannot both be true. '+A+' · '+B+'.']
  }
  const lines=templates[kind]
  return {kind,options:[a,b],type:{implies:'Condition',same:'Linked reports',conflict:'Conflict'}[kind],text:lines[randomInt(lines.length)]}
}
function leavesAlternatives(clues){
  let count=0
  for(let n=0;n<216;n++){
    const guess=[n%6,Math.floor(n/6)%6,Math.floor(n/36)]
    if(clues.every(c=>{
      if(c.kind==='exclude')return !c.vals.includes(guess[c.k])
      const [a,b]=c.options.map(([k,v])=>guess[k]===v)
      return c.kind==='same'?a===b:c.kind==='implies'?!a||b:!a||!b
    })&&++count>=3)return true
  }
  return false
}
export function makeCase(){
  const orders=indices(3).map(()=>shuffle(indices(6)))
  const solution=orders.map(o=>o[0])
  const clues=[]
  // Six roots and nine dependent eliminations. Every conditional points to
  // an already disprovable statement from a different category.
  const paths=indices(3).map(k=>shuffle(negatives[k]))
  for(const [k,order] of orders.entries()){
    for(const v of order.slice(1,3)){
      const text=paths[k].pop().replace('@',names[k][v])
      clues.push({kind:'exclude',k,vals:[v],type:categories[k],text})
    }
  }
  for(const layer of [3,4,5]){
    const direction=randomInt(2)+1
    for(const k of indices(3)){
      const other=(k+direction)%3
      const prior=layer===3?1:layer===4?2:3+randomInt(2)
      const a=[k,orders[k][layer]],b=[other,orders[other][prior]]
      if(randomInt(3)===0)clues.push(link('same',...shuffle([a,b])))
      else clues.push(link('implies',a,b))
    }
  }
  // True implications and incompatible reports keep a link from being
  // an automatic exclusion. None of these can contradict the chosen case.
  for(const k of indices(3)){
    const o=(k+1)%3
    if(randomInt(2))clues.push(link('implies',[k,solution[k]],[o,solution[o]]))
    else clues.push(link('conflict',...shuffle([[k,orders[k][1+randomInt(5)]],[o,orders[o][randomInt(6)]]])))
  }
  // Reserve one root in each category for private forensic follow-ups.
  const late=shuffle([clues[0],clues[2],clues[4]])
  const pool=[clues[1],clues[3],clues[5],...clues.slice(6)]
  let early=shuffle(pool)
  if(!leavesAlternatives(early.slice(0,12))){
    // Leave the entire last layer untested. Either the real answer or
    // the final untested candidate in each category still fits.
    return {solution,clues:[...shuffle(clues.slice(0,12)),...shuffle(clues.slice(12))]}
  }
  return {solution,clues:[...early.slice(0,12),...shuffle([...late,...early.slice(12)])]}
}
export function newPlayer(name){
  return {token:randomUUID(),id:randomUUID(),name,seen:[],room:4,failed:false,socket:null}
}
// Functions stay with the host. A phone gets only the current card,
// legal choices and its own tips. There is no client-side random draw.
const incidentDeck=[]
function incident(id,title,detail,allow=null,hint=null){
  incidentDeck.push({id,title,detail,allow,hint})
}
const linksOf=c=>c.options??[[c.k,c.vals[0]]]
const mentions=(c,k)=>linksOf(c).some(([group])=>group===k)
const linkedName=([k,v])=>names[k][v]
const roomIn=(...ids)=>i=>!interviewIndex(i)&&ids.includes(i%6)
const nearFile=(c,p,g)=>linksOf(c).some(([k,v])=>p.seen.some(i=>linksOf(g.clues[i]).some(([a,b])=>a===k&&b===v)))
const flag=test=>(i,c,p,g)=>test(i,c,p,g)?'◆ Priority':null

// Dispatches that change where the detectives can go.
incident('blackout','Blackout','The lights go out. Search a room by torchlight. No interviews this round.',i=>!interviewIndex(i))
incident('press','Press conference','Witnesses gather downstairs. Interview one of them this round.',interviewIndex)
incident('lab','The lab calls','New results are in. Follow up on a room you have already searched.',i=>i>=12)
incident('cordon','Police cordon','Officers sealed the rooms you searched. Try a new room or an interview.',i=>i<12)
incident('key','Skeleton key','A porter lets you into an unsearched room. Pick a first visit.',i=>i<6)
incident('fire','Fire escape','Smoke fills the lobby. Reach only the Library, Ballroom or Dining Room.',roomIn(0,1,2))
incident('rain','Cloudburst','The north wing is flooded. Search the Billiard Room, Grand Lobby or Velvet Bar.',roomIn(3,4,5))
incident('banquet','A banquet for two','Two place settings remain. Search the Dining Room or the Velvet Bar.',roomIn(2,5))
incident('gala','Last waltz','Follow the music. Search the Ballroom, Grand Lobby or Velvet Bar.',roomIn(1,4,5))
incident('gamblers','A debt of honour','The card players left two doors open. Search the Library or Billiard Room.',roomIn(0,3))
incident('ink','A trail of ink','The register and an atlas share a stain. Search the Grand Lobby or Library.',roomIn(4,0))
incident('footprints','Wet footprints','A trail runs through the Ballroom and Billiard Room. Search either room.',roomIn(1,3))
incident('rush','The dinner rush','The staff block the Dining Room and Velvet Bar. All other leads stay open.',i=>!roomIn(2,5)(i))
incident('quarantine','Under guard','The police guard the lobby and ballroom. Investigate elsewhere.',i=>!roomIn(4,1)(i))
incident('echo','An echo upstairs','Retrace your steps or question a witness. No first visits this round.',i=>i>=6)
incident('hotel','House rules','The night manager insists on witnesses who work at the hotel. Ask Vera, Cora or Theo.',i=>[6,10,11].includes(i))
incident('outsiders','Out-of-town guests','Three names are missing from the register. Question Jack, Mei or Arthur.',i=>[7,8,9].includes(i))
incident('deadline','The evening edition','A newspaper threatens to print the ledger. Speak to Jack or Theo.',i=>i===7||i===11)
incident('duet','An encore','A song plays behind locked doors. Question Vera or Cora, or search the Velvet Bar.',i=>i===6||i===10||roomIn(5)(i))
incident('blueprint','A hidden staircase','Ask Mei about the plans, or inspect the Library or Grand Lobby.',i=>i===8||roomIn(0,4)(i))

// Private previews. A hint names the subject of a lead, never the solution.
incident('index','The stolen index','A clerk slips you the filing index. Preview the type of evidence under each lead.',null,(i,c)=>c.type)
incident('wire','Wiretap','An operator whispers the first item mentioned in each available lead.',null,(i,c)=>linkedName(linksOf(c)[0]))
incident('margin','In the margin','A pencil rubbing reveals the second item in every linked report.',null,(i,c)=>c.options?linkedName(c.options[1]):null)
incident('portraits','The mug book','Police photos identify the suspects mentioned in leads you can pursue.',null,(i,c)=>linksOf(c).filter(([k])=>k===0).map(linkedName).join(''))
incident('inventory','Lost property','Tags identify the weapons mentioned in available leads.',null,(i,c)=>linksOf(c).filter(([k])=>k===1).map(linkedName).join(''))
incident('map','A marked map','Red circles reveal which locations your next leads mention.',null,(i,c)=>linksOf(c).filter(([k])=>k===2).map(linkedName).join(''))
incident('alibi','The night watch','A guard marks leads that directly rule something out.',null,flag((i,c)=>c.kind==='exclude'))
incident('twins','Carbon copies','Two identical signatures. The clerk marks reports that stand or fall together.',null,flag((i,c)=>c.kind==='same'))
incident('dispute','A shouting match','The porter flags conflicting reports among your available leads.',null,flag((i,c)=>c.kind==='conflict'))
incident('conditions','Fine print','A lawyer marks leads where one statement requires another.',null,flag((i,c)=>c.kind==='implies'))
incident('thread','The loose thread','A pin catches your sleeve. Mark leads that overlap evidence already on your wall.',null,flag((i,c,p,g)=>nearFile(c,p,g)))
incident('fresh','A clean slate','New files arrive. Mark leads that mention only items absent from your evidence.',null,flag((i,c,p,g)=>!nearFile(c,p,g)))
incident('whisper','Behind the curtain','Hear a fragment from each unasked witness. See the first item in their evidence.',null,(i,c)=>interviewIndex(i)?linkedName(linksOf(c)[0]):null)
incident('prints','Fingerprints','The lab marks the types of evidence waiting in previously searched rooms.',null,(i,c)=>i>=12?c.type:null)
incident('door','Through the keyhole','A glimpse into each unsearched room reveals one item in its file.',null,(i,c)=>i<6?linkedName(linksOf(c)[0]):null)
incident('file','The red folder','File tabs reveal which categories a lead connects.',null,(i,c)=>linksOf(c).map(([k])=>categories[k]).join(' + '))

// A change of procedure can both restrict a search and help choose it.
incident('police','The inspector’s orders','Pursue evidence that mentions a suspect. The inspector labels each report.',(i,c)=>mentions(c,0),(i,c)=>c.type)
incident('examiner','Medical examiner','Only leads mentioning weapons are open. Their file types are visible.',(i,c)=>mentions(c,1),(i,c)=>c.type)
incident('survey','The surveyor','Trace a location through the files. Each open lead mentions a room.',(i,c)=>mentions(c,2),(i,c)=>c.type)
incident('chain','Chain of custody','Look for a connection between two items. The first is marked for you.',(i,c)=>!!c.options,(i,c)=>linkedName(linksOf(c)[0]))

export function newLap(g,roll=randomInt){
  g.lap++
  g.chance=null
  if(g.chances===false||g.lap-g.lastDraw<=2||roll(5)!==0)return
  if(!g.deck.length)g.deck=shuffle(incidentDeck)
  const {id,title,detail}=g.deck.pop()
  g.chance={id,title,detail}
  g.lastDraw=g.lap
}
function choices(g,p){
  const all=indices(g.clues.length).filter(i=>!p.seen.includes(i)&&(i<12||p.seen.includes(i-12)))
  const rule=g.chance&&incidentDeck.find(c=>c.id===g.chance.id)
  const allowed=rule?.allow?all.filter(i=>rule.allow(i,g.clues[i])):all
  const available=allowed.length?allowed:all
  const tips={}
  if(rule?.hint)for(const i of available){
    const tip=rule.hint(i,g.clues[i],p,g)
    if(tip)tips[i]=tip
  }
  return {available,tips,exempt:!allowed.length&&all.length>0}
}
export function reset(game){
  Object.assign(game,makeCase(),{result:null,phase:game.code?'lobby':'play',winner:null,round:randomUUID()})
  game.turn=null
  game.ply=0
  game.chance=null
  game.lap=1
  game.deck??=[]
  game.lastDraw=-2
  game.acted=false
  game.leadUntil=null
  for(const p of game.players) Object.assign(p,{seen:[],room:4,failed:false})
}
function check(condition,reason){if(!condition) throw new Error(reason)}
// Seat order is authoritative. The turn number rejects delayed taps even
// when the same detective becomes active again.
export function advanceTurn(g,now=Date.now()){
  g.acted=false
  g.leadUntil=null
  if(g.phase!=='play'){g.turn=null;g.chance=null;return}
  const start=g.players.findIndex(x=>x.id===g.turn)
  for(let offset=1;offset<=g.players.length;offset++){
    const next=g.players[(start+offset)%g.players.length]
    if(next.failed||(!next.socket&&next.last!=null&&now-next.last>=60000))continue
    if(start+offset>=g.players.length)newLap(g)
    g.turn=next.id
    g.ply++
    return
  }
}
// Both hosts use the same presentation clock. Only the server can release a
// completed lead, even if the detective's phone goes to sleep mid-interview.
export function finishLead(g,now=Date.now()){
  if(g.leadUntil==null||now<g.leadUntil||g.pending||g.phase!=='play')return false
  advanceTurn(g,now)
  return true
}
export function move(g,p,m,now=Date.now()){
  const host=g.players[0]===p
  if(m.action==='start'){
    check(host&&g.phase==='lobby'&&g.players.filter(x=>x.socket).length>=2,'Wait for at least two detectives.')
    g.players=g.players.filter(x=>x.socket)
    g.phase='play'
    advanceTurn(g,now)
    return
  }
  if(m.action==='again'){
    check(host&&g.phase==='end','Only the host can open the next case.')
    g.number++
    reset(g)
    return
  }
  check(g.phase==='play'&&!p.failed,'This investigation is closed.')
  if(g.turn){
    check(p.id===g.turn,'Wait for your turn.')
    check(m.round===g.round&&m.ply===g.ply,'The turn has changed. Check the board.')
    check(!g.acted,'Please wait for the next turn.')
  }
  if(m.action==='clue'){
    const i=m.index
    check(Number.isInteger(i)&&i>=0&&i<g.clues.length&&!p.seen.includes(i),'That lead is already in your casebook.')
    if(g.chance)check(choices(g,p).available.includes(i),g.chance.detail)
    if(!interviewIndex(i)){
      check(i<12||p.seen.includes(i-12),'Search the room first.')
      p.seen.push(i)
      p.room=i%6
    }else{
      // Testimony is heard at the table. Include sleeping phones and
      // eliminated detectives, so their walls also match after reconnect.
      const q=m.question??randomInt(questions.length)
      check(Number.isInteger(q)&&q>=0&&q<questions.length,'Choose one question.')
      Object.assign(g.clues[i],{question:questions[q],reply:testimony[i-6][q],take:q})
      for(const player of g.players)player.seen.push(i)
    }
  }else if(m.action==='accuse'){
    check(Array.isArray(m.guess)&&m.guess.length===3&&m.guess.every(v=>Number.isInteger(v)&&v>=0&&v<6),'Complete your accusation.')
    if(g.narrate){
      g.pending={player:p,guess:m.guess.slice(),until:now+12000}
      g.acted=true
      return
    }
    if(m.guess.every((v,i)=>v===g.solution[i])){
      g.winner=p.id
      g.result={name:p.name,count:p.seen.length}
      g.phase='end'
    }else{
      p.failed=true
      if(g.players.every(x=>x.failed))g.phase='end'
    }
  }else throw new Error('Unknown action.')
  if(g.turn){
    if(m.action==='clue'){
      g.acted=true
      // Allow for the TV poll and the longest recorded reply (5.54 s).
      g.leadUntil=now+(interviewIndex(m.index)?6600:3200)
    }else advanceTurn(g,now)
  }
}
export function view(g,p){
  const {available,exempt,tips}=choices(g,p)
  return {
    lap:g.lap,chance:g.phase==='play'?g.chance:null,available,exempt,tips,
    code:g.code,phase:g.phase,number:g.number,round:g.round,winner:g.winner,result:g.result,id:p.id,
    players:g.players.map(x=>({id:x.id,name:x.name,count:x.seen.length,room:x.room,failed:x.failed,online:!!x.socket})),
    solution:g.phase==='end'?g.solution:undefined,turn:g.turn,ply:g.ply,acted:g.acted,
    clues:p.seen.map(index=>({index,...g.clues[index]})),
  }
}

// Same-device games expose only the current detective's view between handoffs.
export function localTable(size=1,number=1,chances=true){
  const players=indices(size).map(i=>({...newPlayer('Player '+(i+1)),socket:true}))
  const game={players,number,chances,code:size>1?'LOCAL':''}
  let seat=0,used=false
  function begin(){
    seat=0;used=false
    reset(game)
    game.phase='play'
  }
  begin()
  return {
    get used(){return used},
    view(){return view(game,players[seat])},
    submit(action,extra={}){
      if(action==='again'){
        check(game.phase==='end','Finish this case first.')
        game.number++;begin()
      }else{
        check(!used,'Pass to the next detective first.')
        move(game,players[seat],{action,...extra})
        if(action==='clue'&&size>1)used=true
      }
      return this.view()
    },
    pass(){
      check(game.phase==='play'&&size>1,'No turn to pass.')
      do{seat=(seat+1)%size;if(seat===0)newLap(game)}while(players[seat].failed)
      used=false
      return players[seat].name
    }
  }
}
