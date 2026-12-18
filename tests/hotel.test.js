import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const asset=name=>readFileSync(new URL('../tvOS/GameData/'+name,import.meta.url))

test('SceneKit can read the hotel and six indexed detective models',()=>{
 const data=asset('Hotel.bin')
 const stride=11  // position, normal, linear RGB and atlas UV
 let offset=0
 for(let model=0;model<7;model++){
   const vertices=data.readUInt32LE(offset),count=data.readUInt32LE(offset+4)
   assert.ok(vertices>0 && count>0 && count%3===0)
   offset+=8
   const values=new Float32Array(data.buffer,data.byteOffset+offset,vertices*stride)
   offset+=values.byteLength
   const indices=new Uint32Array(data.buffer,data.byteOffset+offset,count)
   offset+=indices.byteLength
   assert.ok(indices.every(index=>index<vertices))
   assert.ok(values.every(Number.isFinite))
   let mapped=0
   for(let i=0;i<values.length;i+=stride){
     const u=values[i+9],v=values[i+10]
     assert.ok(u>=0 && u<=1 && v>=0 && v<=1)
     if(v>12/4096)mapped++
   }
   if(model===0)assert.ok(mapped>0 && mapped<vertices)
   else assert.equal(mapped,0)
 }
 assert.equal(offset,data.length)
})

test('hotel atlas and billboards match the tvOS loader',()=>{
 const png=asset('Hotel.png')
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert.equal(png.readUInt32BE(16),4096)
 assert.equal(png.readUInt32BE(20),4096)
 const lamps=JSON.parse(asset('Lamps.json'))
 assert.ok(lamps.length>0)
 for(const lamp of lamps){
   assert.ok(lamp.length===6 && lamp.every(Number.isFinite))
   const [,,,size,opacity,cool]=lamp
   assert.ok(size>0 && opacity>0 && opacity<=1 && [0,1].includes(cool))
 }
})
