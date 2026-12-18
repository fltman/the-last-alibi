import {paintHotel,encodeAtlas} from './hotel-lighting.js'
import {readFileSync as read, writeFileSync as write,copyFileSync as copy,mkdirSync} from 'node:fs'
import * as T from 'three'
import {names,cast} from './public/data.js'
const resources='tvOS/GameData/'
mkdirSync(resources,{recursive:true})
const source=f=>read(f,'utf8').replace(/^import .*$/gm,'').replace(/^export /gm,'')
const core=[source('public/data.js').split('// Derive the card')[0],source('game.js'),source('party.js')].join('\n')
write(resources+'Engine.txt',core+`
const party=createParty()
function handle(ticket){ return JSON.stringify(party.request(JSON.parse(ticket))) }
function status(){return JSON.stringify(party.screen())}
function command(action){party.command(action)}
function preparePortrait(json){return JSON.stringify(party.preparePortrait(JSON.parse(json)))}
function portrait(id){return party.portrait(id)}
`)
for(const file of ['phone.html','phone.js','style.css','icon.svg','data.js','art/title.png','art/city.png','art/city.mp4','art/cast.png','art/weapons.png','art/rooms.png'])
 copy('public/'+file,resources+file.split('/').pop())
write(resources+'cast.json',JSON.stringify(cast))
write(resources+'names.json',JSON.stringify(names))
for(const file of [...Array.from({length:19},(_,i)=>'charge'+i+'.mp3'),...cast.flatMap((_,i)=>[0,1,2].map(q=>'reply'+i+q+'.mp3')),'theme.m4a','lounge.m4a','intro.mp3','bell.mp3','door.mp3','paper.mp3',...Array.from({length:6},(_,i)=>'voice'+i+'.mp3')])
 copy('public/audio/'+file,resources+file)

// Export the same architectural primitives and pawn models, with interleaved
// float positions, normals and baked vertex colours for the tvOS GPU.
const build=Function('T','rooms',source('public/detectives.js')+'\n'+source('public/scene.js')+';return buildHotel')(T,names[2])
const scene=new T.Scene()
const {detectives,lights,halos}=build(scene)
const {atlas,colours,coords}=paintHotel(scene,lights)
write(resources+'Hotel.png',encodeAtlas(atlas))
write(resources+'Lamps.json',JSON.stringify(halos.map(([s,opacity])=>[...s.position.toArray(),s.scale.x,opacity,s.material.color.b>s.material.color.r?1:0])))
function geometry(parent,pawn=false){
 const vertices=[],triangles=[]
 for(const m of parent.children){
  if(!m.isMesh||m.userData.surface==='shade')continue
  const offset=vertices.length/11
  const {position:p,normal:n,color:c}=m.geometry.attributes
  const colour=colours.get(m),uv=coords.get(m)
  for(let i=0;i<p.count;i++){
   vertices.push(p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i))
   if(pawn)vertices.push(c.getX(i)**.82,c.getY(i)**.82,c.getZ(i)**.82,0,0)
   else vertices.push((colour[i*3]/255)**2.2,(colour[i*3+1]/255)**2.2,(colour[i*3+2]/255)**2.2,uv[i*2],uv[i*2+1])
  }
  for(const idx of m.geometry.index.array)triangles.push(offset+idx)
 }
 const ints=new Uint32Array([vertices.length/11,triangles.length])
 return Buffer.concat([ints,new Float32Array(vertices),new Uint32Array(triangles)].map(a=>Buffer.from(a.buffer)))
}
write(resources+'Hotel.bin',Buffer.concat([geometry(scene),...detectives.map(d=>geometry(d,true))]))
