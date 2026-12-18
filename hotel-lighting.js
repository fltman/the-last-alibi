// Bake the cutaway at build time. SceneKit draws the entire hotel in one pass.
// Shadow maps use the ground plane as their coordinate system: a point at height
// y projects to (x + dx*y, z + dz*y). Blinds and furniture cast real silhouettes.
import {deflateSync,crc32} from 'node:zlib'
const size=4096, pad=3
const clamp=x=>Math.max(0,Math.min(1,x))
const fract=x=>x-Math.floor(x)
const noise=(a,b)=>{
 let t=Math.imul(a|0,1973)^Math.imul(b|0,9277)
 t=Math.imul(t^(t>>>15),0x2c1b3c6d)
 return ((t^(t>>>12))>>>0)/4294967296
}

function shadowMap(meshes,dx,dz,scale){
 const width=42*scale,height=32*scale
 const map=new Float32Array(width*height).fill(-1)
 for(const mesh of meshes){
   const {position:p}=mesh.geometry.attributes
   const indices=mesh.geometry.index.array
   const sx=new Float32Array(p.count),sy=new Float32Array(p.count)
   for(let i=0;i<p.count;i++){
     sx[i]=(p.getX(i)+dx*p.getY(i)+21)*scale
     sy[i]=(p.getZ(i)+dz*p.getY(i)+16)*scale
   }
   for(let j=0;j<indices.length;j+=3){
     const a=indices[j],b=indices[j+1],c=indices[j+2]
     const h=p.getY(a),hb=p.getY(b),hc=p.getY(c)
     if(Math.max(h,hb,hc)<.045)continue
     // The back windows and the west arcade admit the key light.
     if((p.getZ(a)<-6.61&&p.getX(a)>-4&&h<4.3)||(p.getX(a)<-11.68&&h<2.1))continue
     const x=sx[a],y=sy[a],bx=sx[b]-x,by=sy[b]-y,cx=sx[c]-x,cy=sy[c]-y
     const det=bx*cy-cx*by
     if(Math.abs(det)<.001)continue
     const x0=Math.max(0,Math.ceil(Math.min(x,sx[b],sx[c]))),x1=Math.min(width-1,Math.floor(Math.max(x,sx[b],sx[c])))
     const y0=Math.max(0,Math.ceil(Math.min(y,sy[b],sy[c]))),y1=Math.min(height-1,Math.floor(Math.max(y,sy[b],sy[c])))
     for(let v=y0;v<=y1;v++)for(let u=x0;u<=x1;u++){
       const s=((u-x)*cy-(v-y)*cx)/det,t=((v-y)*bx-(u-x)*by)/det
       if(s<0||t<0||s+t>1)continue
       const at=v*width+u
       map[at]=Math.max(map[at],h+(hb-h)*s+(hc-h)*t)
     }
   }
 }
 return (x,y,z)=>{
   const at=Math.round((x+dx*y+21)*scale)+width*Math.round((z+dz*y+16)*scale)
   if(y<0||at<0||at>=map.length)return 1
   const limit=y+.028
   return ((map[at]<=limit)+(map[at+1]<=limit)+(map[at-1]<=limit)+(map[at-width]<=limit)+(map[at+width]<=limit))*.2
 }
}

// Each broad face gets its own UV island. Hardware mipmapping needs a gutter
// filled with the edge colour to prevent seams between unrelated surfaces.
function layout(meshes){
 const faces=[]
 for(const m of meshes){
   const {position:p,normal:n}=m.geometry.attributes
   const length=(a,b)=>Math.hypot(p.getX(a)-p.getX(b),p.getY(a)-p.getY(b),p.getZ(a)-p.getZ(b))
   for(const base of m.userData.boxes)for(let k=base;k<base+24;k+=4){
     const w=length(k,k+1),h=length(k,k+2)
     if(Math.min(w,h)<.13||w*h<.24||n.getY(k)<-.1||p.getY(k)<-.16)continue
     const floor=['wood','rug','tile'].includes(m.userData.surface)
     const density=floor?113:Math.min(w,h)<.4?28:49
     faces.push({m,k,w:Math.ceil(w*density),h:Math.ceil(h*density)})
   }
 }
 faces.sort((a,b)=>b.h-a.h)
 let x=0,y=14,row=0
 for(const f of faces){
   if(x+f.w+2*pad>size){y+=row;row=0;x=0}
   if(y+f.h+2*pad>size)throw Error('Hotel texture atlas full at row '+y)
   f.x=x+pad;f.y=y+pad
   row=Math.max(row,f.h+2*pad)
   x+=f.w+2*pad
 }
 return faces
}

function pattern(key,x,z,u,v,width,height){
 const {abs,sin,floor,min,max}=Math
 if(key==='tile'){
   const a=(x+z)*1.38,b=(x-z)*1.38
   const q=fract(a),r=fract(b)
   const light=(floor(a)+floor(b))&1
   const vein=sin(x*15+z*8+2*sin(z*9+x*3)+.33*sin(x*56+z*33))
   if(min(q,1-q,r,1-r)<.014)return .21
   if(abs(q-.5)+abs(r-.5)>.84)return .58
   return (light?.48:.062)*(1+.09*vein-.19*(vein>.96))
 }
 if(key==='rug'){
   const a=abs(u-.5)*2,b=abs(v-.5)*2
   const border=min((1-a)*width,(1-b)*height)*.5
   const field=(width<3.6)?.15:.105
   if(border<.035)return .035
   if(border<.055||abs(border-.27)<.015||abs(border-.34)<.013)return .66
   if(border<.27){
     const l=(1-a)*width<(1-b)*height?b*height:a*width
     return abs(abs(fract(l*1.95)-.5)+abs(border-.155)*3-.31)<.066?.48:.062
   }
   const diamond=abs(a*1.5+b-.69)
   const fan=abs(sin(Math.atan2(b,a)*16))*.07
   if(diamond<.015||abs(diamond-.05)<.009||abs(Math.hypot(a,b)-.265-fan)<.014)return .55
   if(abs(a*1.5+b-.19)<.04)return .62
   return field*(.8+.28*(fract(6*a+6*b)>.88)+.32*(fract(6*a-6*b)>.88))
 }
 if(key==='wood'){
   const a=(x+z)*4.2,b=(z-x)*4.2
   const i=floor(a),j=floor(b),on=fract((i+j)/10)<.5
   const along=on?b:a,across=on?a:b
   const gap=fract(across)
   const tint=noise(floor(across),floor((floor(across)+along)/5))
   return (gap<.045?.07:.15+.21*tint)*(1+.075*sin(137*across+2*sin(along*4)))
 }
 return 1
}

export function paintHotel(scene,lights){
 const meshes=scene.children.filter(m=>m.isMesh&&m.userData.surface!=='shade')
 const faces=layout(meshes)
 const atlas=Buffer.alloc(size*size*3)
 atlas.fill(255,0,12*size*3)
 const sun=shadowMap(meshes,1.3,1.48,82)
 const ambient=[[.47,.14],[-.47,-.14],[.16,-.54],[-.16,.54],[1,1],[-1,1],[1,-1],[-1,-1]].map(([x,z])=>shadowMap(meshes,x,z,30))
 const local=lights.map(([p,c])=>[p.x,p.y,p.z,c.r])
 const colours=new Map(),coords=new Map()
 const {max,min,sqrt,pow,abs,sin}=Math
 function paint(dst,at,x,y,z,nx,ny,nz,r,g,b,key,u=0,v=0,w=0,h=0){
   const linear=r*.3+g*.59+b*.11
   if(key==='lit'){
     const level=sqrt(linear)
     const hot=r>b*1.15
     const value=level*(y<0?.85:1.12)
     dst[at]=min(255,255*value*(hot?1.18:.86))
     dst[at+1]=min(255,255*value)
     dst[at+2]=min(255,255*value*(hot?.75:1.1))
     return
   }
   const metal=r>g*1.6&&g>.145&&b<.22
   const surface=key==='rug'||key==='wood'||key==='tile'
   let base=surface?pattern(key,x,z,u,v,w,h):linear+.004
   const grain=noise(x*125+y*13,z*140+y*173)-.5
   const bristle=noise(x*32+z*13,z*48-x*24+y*60)-.5
   if(w>0){
     const edge=min(u*w,(1-u)*w,v*h,(1-v)*h)
     if(!surface){
       base*=1+.09*sin(78*(z+x*.28+y)+1.4*sin(x*4+y*4))+.09*bristle
       if(edge<.021)base+=.09
       if(edge>.05&&edge<.08)base*=.69
     }
   }
   const px=x+nx*.036,py=y+ny*.04,pz=z+nz*.036
   let sky=0
   for(const cast of ambient)sky+=cast(px,py,pz)
   sky=sky*.125
   const visibility=sun(px,py,pz)
   const inc=max(0,(-1.3*nx+ny-1.48*nz)*.45)
   // Light combed through the glazing and slats, continuing across the set.
   const band=fract((x-z*.82-y*.09)*.59)
   const blinds=.28+.72*clamp((abs(band-.5)-.08)*34)
   const keyLight=visibility*(.06+inc*1.95)*blinds
   let warm=0,spec=0
   for(let j=0;j<local.length;j++){
     const l=local[j],a=l[0]-x,c=l[2]-z
     if(abs(a)>4.8||abs(c)>4.8)continue
     const d=l[1]-y,d2=a*a+d*d+c*c
     if(d2>=23)continue
     const dot=nx*a+ny*d+nz*c
     const flux=l[3]*(1-d2/23)**2/(.72+d2)
     warm+=flux*(.13+.87*max(0,dot/sqrt(.001+d2)))
     const sx=a+.22*sqrt(d2),sy=d+.61*sqrt(d2),sz=c+.76*sqrt(d2)
     spec+=flux*pow(max(0,(nx*sx+ny*sy+nz*sz)/sqrt(.001+sx*sx+sy*sy+sz*sz)),16)
   }
   const occlusion=.22+.78*sky
   const cool=keyLight+(.045+.155*sky)*(.86+.5*ny+.41*nz)
   warm*=.71*occlusion
   const edge=pow(1-clamp(.22*nx+.61*ny+.76*nz),3)
   const sheen=spec*(metal?.38:surface?.036:.07)+edge*visibility*.068
   let value=max(0,base*(cool+warm)+sheen)
   if(y<-.1)value*=.32
   const l=pow(value/(1+value*.64),.59)
   const heat=(warm*.52-cool*.37)/(.12+warm+cool)
   const lift=metal?.09:key==='rug'?.06:0
   const ink=clamp(l*(1+grain*.14+bristle*.09))
   dst[at]=min(255,4+244*ink*(.968+heat*.26+lift))
   dst[at+1]=min(255,6+239*ink*(1+heat*.015))
   dst[at+2]=min(255,10+244*ink*(1-heat*.31-1.8*lift))
 }
 for(const m of meshes){
   const {position:p,normal:n,color:c}=m.geometry.attributes
   const rgb=new Uint8ClampedArray(p.count*3),uv=new Float32Array(p.count*2).fill(6/size)
   colours.set(m,rgb);coords.set(m,uv)
   for(let i=0;i<p.count;i++)paint(rgb,i*3,p.getX(i),p.getY(i),p.getZ(i),n.getX(i),n.getY(i),n.getZ(i),c.getX(i),c.getY(i),c.getZ(i),m.userData.surface)
 }
 for(const {m,k,w,h,x,y} of faces){
   const {position:p,normal:n,color:c}=m.geometry.attributes
   const rgb=colours.get(m),uv=coords.get(m)
   const x0=p.getX(k),y0=p.getY(k),z0=p.getZ(k)
   const ax=p.getX(k+1)-x0,ay=p.getY(k+1)-y0,az=p.getZ(k+1)-z0
   const bx=p.getX(k+2)-x0,by=p.getY(k+2)-y0,bz=p.getZ(k+2)-z0
   const width=Math.hypot(ax,ay,az),height=Math.hypot(bx,by,bz)
   rgb.fill(255,k*3,(k+4)*3)
   for(let i=0;i<4;i++){
     uv[(k+i)*2]=(x+.5+(i%2)*(w-1))/size
     uv[(k+i)*2+1]=(y+.5+(i>>1)*(h-1))/size
   }
   for(let j=-pad;j<h+pad;j++)for(let i=-pad;i<w+pad;i++){
     const u=clamp(i/(w-1)),v=clamp(j/(h-1))
     paint(atlas,3*((y+j)*size+x+i),x0+ax*u+bx*v,y0+ay*u+by*v,z0+az*u+bz*v,n.getX(k),n.getY(k),n.getZ(k),c.getX(k),c.getY(k),c.getZ(k),m.userData.surface,u,v,width,height)
   }
 }
 return {atlas,colours,coords}
}

// Unfiltered RGB scanlines keep the offline exporter dependency-free.
export function encodeAtlas(atlas){
 function word(n){const data=Buffer.alloc(4);data.writeUInt32BE(n);return data}
 function chunk(type,...data){
   const body=Buffer.concat([Buffer.from(type),...data])
   return Buffer.concat([word(body.length-4),body,word(crc32(body))])
 }
 const rows=Buffer.alloc((size*3+1)*size)
 for(let y=0;y<size;y++)atlas.copy(rows,y*(size*3+1)+1,y*size*3,(y+1)*size*3)
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
   chunk('IHDR',word(size),word(size),Buffer.from([8,2,0,0,0])),
   chunk('IDAT',deflateSync(rows,{level:3})),chunk('IEND')])
}
