let enabled=localStorage.alibiSound!=='off',current=0,voice,effect
const tracks=['theme','lounge'].map(id=>new Audio('audio/'+id+'.m4a'))
for(const track of tracks){
 track.preload='none'
 track.onended=()=>{current=1-current;music()}
}
export const isOn=()=>enabled
export function music(){
 const song=tracks[current]
 song.volume=voice?.paused===false?.08:.29
 if(enabled&&song.paused&&!document.hidden)song.play().catch(()=>{})
}
export function silence(){
 voice?.pause();voice=null
 tracks[current].volume=.29
}
export function toggle(){
 enabled=!enabled;localStorage.alibiSound=enabled?'on':'off'
 if(enabled)music()
 else{silence();effect?.pause();tracks[current].pause()}
}
export function cue(name,speech=false,then){
 if(!enabled)return
 const sound=new Audio('audio/'+name+'.mp3')
 if(speech){
  silence();voice=sound
  tracks[current].volume=.08
  sound.onended=()=>{if(voice===sound){silence();then?.()}}
 }else{
  effect?.pause();effect=sound;sound.volume=name==='bell'?.26:.48
 }
 sound.play().catch(()=>{if(speech)silence()})
}
export function readCharge(guess){
 const lines=[0,1+guess[0],7+guess[1],13+guess[2]]
 const speak=()=>{if(lines.length)cue('charge'+lines.shift(),true,speak)}
 speak()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){silence();tracks[current].pause()}
 else if(document.hasFocus()&&navigator.userActivation?.hasBeenActive)music()
})
