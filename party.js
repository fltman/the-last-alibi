import {randomInt} from 'node:crypto'
import {advanceTurn,finishLead,move,newPlayer,reset,view} from './game.js'
import {names,interviewIndex} from './public/data.js'

function validJPEG(url,max){
  return typeof url==='string'&&url.length<=max&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/.test(url)
}
const noirPrompt='Paint one square cinematic detective portrait from this selfie. Preserve the person’s identity, age, features, complexion, hairstyle and glasses. Face centered, looking at us, tight head and shoulders, entire head visible. 1938 Hotel Meridian at midnight. Tailored period coat, hard slanting light through Venetian blinds, long painted shadows, luminous eyes, near-black background. Expressive gouache brushwork, elegant classic film noir, charcoal black and ivory with the faintest warm silver tint. Keep the face readable at postage-stamp size. No lettering, frames, logos or other people.'

// The TV is a public display, never a detective. The same table runs in Node
// and JavaScriptCore. Only the detective who searched a room gets its evidence.
export function createParty(now=Date.now,chances=true){
  const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const code=Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('')
  const game={players:[],code,number:1,narrate:true,chances}
  reset(game)
  let event=null,seq=0
  let draws=[]
  function preparePortrait(m){
    active()
    if(m.code!==code||typeof m.ticket!=='string'||!/^[a-f0-9]{32}$/.test(m.ticket))
      return {error:'Scan the current QR code.'}
    if(game.phase!=='lobby'||game.players.length>=6||game.players.some(p=>p.token===m.ticket))
      return {error:'Portraits are available before joining an open table.'}
    if(!validJPEG(m.photo,180000))return {error:'Choose a different photo.'}
    const time=now()
    draws=draws.filter(d=>time-d.time<3600000)
    if(draws.length>=12||draws.filter(d=>d.ticket===m.ticket).length>=2)
      return {error:'Portrait limit reached. You can still join the game.'}
    draws.push({ticket:m.ticket,time})
    // The host chooses the model and prompt. Only the resized selfie goes upstream.
    return {model:'google/gemini-2.5-flash-image',modalities:['image','text'],image_config:{aspect_ratio:'1:1'},
      messages:[{role:'user',content:[{type:'text',text:noirPrompt},{type:'image_url',image_url:{url:m.photo}}]}]}
  }
  function portrait(id){
    return game.players.find(p=>p.id===id)?.portrait?.split(',')[1]||''
  }
  function active(){
    const t=now()
    if(game.pending&&t>=game.pending.until){
      const {player,guess}=game.pending
      game.pending=null
      game.narrate=false
      game.acted=false
      move(game,player,{action:'accuse',guess,round:game.round,ply:game.ply},t)
      game.narrate=true
      event=null
    }
    for(const p of game.players)p.socket=t-p.last<18000
    if(game.phase==='lobby')game.players=game.players.filter(p=>t-p.last<90000)
    if(finishLead(game,t))event=null
    const current=game.players.find(p=>p.id===game.turn)
    if(!game.pending&&current&&t-current.last>=60000&&game.players.some(p=>p.socket&&!p.failed))advanceTurn(game,t)
    return game.players.find(p=>p.socket)
  }
  function screen(){
    const leader=active()
    if(event?.kind==='clue'&&!game.acted)event=null
    const {phase,players,number,result,solution}=game
    return {code,phase,number,lap:game.lap,chance:phase==='play'?game.chance:null,turn:game.turn,ply:game.ply,acted:game.acted,leader:leader?.id||'',result,event,
      players:players.map(p=>({id:p.id,name:p.name,portrait:!!p.portrait,room:p.room,online:p.socket,count:p.seen.length,failed:p.failed})),
      answer:phase==='end'?solution.map((v,k)=>names[k][v]):null}
  }
  function command(action){
    if(action==='start'){
      active()
      if(game.phase!=='lobby'||!game.players.length)throw Error('Waiting for detectives.')
      move(game,game.players[0],{action},now())
    }else if(action==='again'&&game.phase==='end'){
      move(game,game.players[0],{action},now())
      event=null
    }else throw Error('This command is unavailable.')
  }
  function request(m){
    try{
      active()
      if(m.code!==code)return {expired:true,error:'Scan the current QR code on the TV.'}
      if(!/^[a-f0-9]{32}$/.test(m.ticket)||typeof m.ticket!=='string')throw Error('Invalid ticket.')
      let p=game.players.find(p=>p.token===m.ticket)
      if(!p){
        if(m.action!=='join')return {join:true,phase:game.phase,code}
        if(game.phase!=='lobby')throw Error('This game has started. Join the next case.')
        const name=String(m.name??'').trim().replace(/\s+/g,' ')
        if(!name||name.length>16)throw Error('Choose a name of 1–16 characters.')
        if(game.players.length>=6)throw Error('The table is full.')
        if(game.players.some(q=>q.name.toLowerCase()===name.toLowerCase()))throw Error('That name is taken.')
        p=newPlayer(name);p.token=m.ticket
        if(validJPEG(m.portrait,34000))p.portrait=m.portrait
        game.players.push(p)
      }
      p.last=now()
      const leader=active()
      if(m.action==='leave'&&game.phase==='lobby'){
        game.players=game.players.filter(q=>q!==p)
        return {join:true,phase:'lobby',code}
      }
      if(m.action==='start'||m.action==='again'){
        if(p!==leader)throw Error('Only the lead detective can do that.')
        command(m.action)
      }else if(['clue','accuse'].includes(m.action)){
        if(game.pending)throw Error('The accusation is being read.')
        if(m.round!==game.round)throw Error('A new case has opened.')
        move(game,p,m,now())
        const index=m.action==='clue'?m.index:-1
        event={seq:++seq,name:p.name,kind:m.action,index:index>=12?index-12:index}
        if(game.pending)event.guess=game.pending.guess
        if(interviewIndex(index)){
          const {question,reply,take}=game.clues[index]
          Object.assign(event,{question,reply,take})
        }
      }else if(!['join','poll'].includes(m.action))throw Error('Unknown action.')
      const state=view(game,p)
      state.players.forEach((item,i)=>{item.portrait=!!game.players[i].portrait})
      state.lead=leader===p
      state.reading=game.pending?event.name:null
      return {state}
    }catch(error){return {error:error.message}}
  }
  return {screen,command,request,preparePortrait,portrait}
}
