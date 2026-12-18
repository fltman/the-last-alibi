import * as T from './three.module.js'
import {sculptDetective} from './detectives.js'
import {rooms} from './data.js'

const PI=Math.PI, sin=Math.sin, cos=Math.cos
const places=[[-8,-3.6],[0,-3.6],[8,-3.6],[-8,3.8],[0,3.8],[8,3.8]]
const brass=0xbb8448, gold=0xf1bc6c, ink=0x14151b, wood=0x542619, trim=0x311a18, cream=0xffe6be, ruby=0x8c1722
let seed=1938
const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function texture(size,paint){
 const cn=document.createElement('canvas')
 cn.width=cn.height=size
 const c=cn.getContext('2d')
 paint(c,size)
 const map=new T.CanvasTexture(cn)
 map.colorSpace=T.SRGBColorSpace
 map.anisotropy=4
 return map
}
function surface(type){
 return texture(1024,(c,s)=>{
  if(type==='tile'){
   c.fillStyle='#322b28';c.fillRect(0,0,s,s)
   for(let i=0;i<16;i++)for(let j=0;j<16;j++){
    c.fillStyle=(i+j)%2?'#24232a':'#d6c6ab';c.fillRect(i*64+1,j*64+1,63,63)
   }
  }else if(type==='rug'){
   c.fillStyle='#781725';c.fillRect(0,0,s,s)
   for(let i=0;i<7;i++){
    c.lineWidth=[12,5,7,26,4,8,2][i]
    c.strokeStyle=['#a36b38','#ffd389','#3c1520','#341a21','#e7af64','#ac6133','#fec473'][i]
    c.strokeRect(i*14,i*14,s-i*28,s-i*28)
   }
   for(let i=0;i<17;i++)for(let j=0;j<17;j++){
    c.save();c.translate(128+i*48,128+j*48);c.rotate(PI/4)
    c.fillStyle=(i+j)%2?'#ae4f34':'#4c1823';c.fillRect(-9,-9,18,18);c.restore()
   }
   for(let i=0;i<4;i++){
    c.save();c.translate(512,512);c.rotate(PI/4+i*PI/2);c.strokeStyle='#e3a457'
    for(let d=0;d<3;d++)c.strokeRect(-210+d*18,-210+d*18,420-36*d,420-36*d)
    c.restore()
   }
  }else{
   c.fillStyle='#271811';c.fillRect(0,0,s,s)
   c.translate(512,512);c.rotate(.7854)
   for(let j=-42;j<42;j++)for(let i=-16;i<16;i++){
    c.save()
    c.translate(i*160+j*20,j*20)
    c.fillStyle='hsl('+(18+rnd()*12)+' 47% '+(20+rnd()*20)+'%)'
    c.fillRect(0,0,159,19)
    for(let k=0;k<8;k++){
     c.fillStyle='rgba(25,4,1,.14)';c.fillRect(0,rnd()*18,160,1)
    }
    c.restore()
   }
   c.resetTransform()
  }
  for(let i=0;i<50000;i++){
   c.fillStyle=rnd()>.5?'#ffffff0d':'#00000012';c.fillRect(rnd()*s,rnd()*s,2,2)
  }
  if(type!=='rug')for(let i=0;i<4;i++){
   const grad=c.createLinearGradient(0,0,0,180)
   grad.addColorStop(0,'#000000e0');grad.addColorStop(.4,'#00000055');grad.addColorStop(1,'#00000000')
   c.fillStyle=grad;c.fillRect(0,0,s,180);c.translate(s,0);c.rotate(PI/2)
  }
 })
}

// A dry-brush field with distinct values for paint density, direction and bristles.
// Paint stays fixed on the canvas as the camera moves, like a print on paper.
function brushMap(){
 let state=38
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 const paint=texture(1024,(ctx,s)=>{
   ctx.fillStyle='#888';ctx.fillRect(0,0,s,s)
   for(let i=0;i<19000;i++){
     const x=rand()*s,y=rand()*s,scale=i<5800?1:.46
     const angle=.43*sin(y*.021)+.56*sin(x*.016)-.6+(rand()-.5)*.8
     const width=scale*(4+rand()*12),length=width*(1.9+rand()*3.5)
     const red=rand()*255,green=rand()*255,blue=rand()*255
     const color=(alpha)=>'rgba('+red+','+green+','+blue+','+alpha+')'
     ctx.save();ctx.translate(x,y);ctx.rotate(angle)
     ctx.fillStyle=color(.37)
     ctx.beginPath();ctx.moveTo(-length*.5,0)
     ctx.lineTo(-length*.16,-width*.47);ctx.lineTo(length*.5,-width*.28)
     ctx.lineTo(length*.28,width*.46);ctx.lineTo(-length*.39,width*.38)
     ctx.fill()
     ctx.strokeStyle=color(.52);ctx.lineWidth=.85
     ctx.beginPath()
     for(let k=0;k<6;k++){
       const dy=(rand()-.5)*width
       ctx.moveTo(-length*rand()*.65,dy)
       ctx.lineTo(length*rand()*.7,dy-width*.12)
     }
     ctx.stroke();ctx.restore()
   }
 })
 paint.colorSpace=T.NoColorSpace
 paint.wrapS=paint.wrapT=T.RepeatWrapping
 return paint
}

function noirRenderer(renderer,scene,camera){
 // Low moon over the back-left facade. Keep the shadow projection independent
 // of the viewer, so a detective's shadow stays attached when orbiting.
 const moon=new T.OrthographicCamera(-16,16,12,-12,1,80)
 moon.position.set(-23,14,-26);moon.lookAt(0,0,0);moon.updateMatrixWorld()
 const depth=new T.WebGLRenderTarget(3072,2304,{
    depthTexture:new T.DepthTexture(3072,2304,T.UnsignedIntType),
    minFilter:T.NearestFilter,magFilter:T.NearestFilter
 })
 const caster=new T.ShaderMaterial({
   colorWrite:false,side:T.DoubleSide,
   vertexShader:`
    varying vec3 p;
    void main(){
      p=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
   fragmentShader:`
    varying vec3 p;
    void main(){
      // Let the light come through the glazing. Keep the mullions and curtains.
      if((p.z < -6.615 && p.x > -4. && p.y>.25 && p.y<(p.x>4.?3.23:4.29)) ||
          (p.x < -11.68 && p.y>.27 && p.y<2.10))discard;
      gl_FragColor=vec4(1.);
    }`
 })
 const sunUniforms={
   moonDepth:{value:depth.depthTexture},
   moonMatrix:{value:new T.Matrix4().multiplyMatrices(moon.projectionMatrix,moon.matrixWorldInverse)},
   moonDir:{value:moon.position.clone().normalize()}
 }
 let changed=true
 const brushes=brushMap()
 const makeFrame=samples=>new T.WebGLRenderTarget(1,1,{
   samples,colorSpace:T.SRGBColorSpace,depthTexture:new T.DepthTexture(1,1)
 })
 const still=makeFrame(4),moving=makeFrame(0)
 const worldFromClip=new T.Matrix4()
 const selectedRoom=new T.Vector3()
 const quadScene=new T.Scene(),lens=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const grade=new T.ShaderMaterial({
  uniforms:{
    image:{value:null},brush:{value:brushes},viewport:{value:new T.Vector2()},moving:{value:false},
    sceneDepth:{value:null},worldFromClip:{value:worldFromClip},selectedRoom:{value:selectedRoom}
  },
  depthTest:false,depthWrite:false,
  vertexShader:`
    varying vec2 coord;
    void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
  `,
  fragmentShader:`
    varying vec2 coord;
    uniform sampler2D image,brush,sceneDepth;
    uniform mat4 worldFromClip;
    uniform vec3 selectedRoom;
    uniform vec2 viewport;
    uniform bool moving;
    float luma(vec3 x){return dot(x,vec3(.30,.59,.11));}
    // Flatten small gradients along the brush stroke without blurring silhouettes.
    vec3 stroke(vec2 p,vec2 a,vec2 b,vec3 center){
      vec3 sum=center;
      float weight=1.;
      float y=sqrt(luma(center));
      for(int i=0;i<10;i++){
        float f=float(i);
        vec2 shift=(mod(f,5.)-2.)*a+(i<5?-1.:1.)*b;
        vec3 sampleColor=texture2D(image,p+shift).rgb;
        float delta=abs(sqrt(luma(sampleColor))-y);
        float w=1.-smoothstep(.035,.21,delta);
        sum+=w*sampleColor;
        weight+=w;
      }
      return sum/weight;
    }
    void main(){
      vec2 uv=coord,px=1./viewport;
      vec2 canvas=uv*viewport;
      vec3 pigment=texture2D(brush,canvas/490.).rgb-.5;
      vec3 bristle=texture2D(brush,canvas.yx/181.).bgr-.5;
      vec2 p=uv+px*(pigment.rg*1.94+bristle.gb*.58);
      vec4 source=texture2D(image,p);
      if(source.a<.004){gl_FragColor=vec4(0.);return;}
      vec2 axis=normalize(vec2(1.,.51+pigment.z*2.9));
      vec2 a=axis*px*(1.+pigment.r),b=vec2(-axis.y,axis.x)*px*.89;
      vec3 paint=source.rgb;
      if(!moving)paint=mix(paint,stroke(p,a,b,paint),.83);
      vec3 nearGlow=texture2D(image,p+a*3.).rgb+texture2D(image,p-a*3.).rgb+
                    texture2D(image,p+b*3.).rgb+texture2D(image,p-b*3.).rgb;
      float edge=max(0.,sqrt(luma(nearGlow*.25))-sqrt(luma(paint)));
      float fleck=pigment.r*.32+pigment.b*.24+bristle.r*.17;
      float y=sqrt(max(0.,luma(paint)));
      y=clamp((y-.038)*1.15,0.,1.);
      y=mix(y,smoothstep(-.14,1.08,y),.65);
      y*=1.+fleck*(1.25-y*1.06);
      y-=edge*.16;
      // Print blacks are cool. Only light sources retain a wash of amber.
      float warm=smoothstep(.18,.93,y)*smoothstep(.01,.39,paint.r-paint.b);
      vec3 tint=mix(vec3(.77,.87,.96),vec3(1.,.98,.93),smoothstep(.03,.78,y));
      vec3 color=mix(tint,vec3(1.13,.97,.74),warm*.83)*y;
      color+=.085*(paint-luma(paint));
      // Reconstruct the visible surface, so the colour wash stops at the walls
      // even when a neighbouring room is in front of the camera.
      if(selectedRoom.z>0.){
        float depth=texture2D(sceneDepth,p).r;
        vec4 world=worldFromClip*vec4(vec3(p,depth)*2.-1.,1.);
        vec3 pos=world.xyz/world.w;
        vec2 d=abs(pos.xz-selectedRoom.xy)-vec2(4.,3.5);
        float mask=(1.-smoothstep(-.12,.09,max(d.x,d.y)))*smoothstep(-.16,0.,pos.y);
        vec3 pigmentColor=sqrt(max(paint,vec3(0.)));
        vec3 chroma=pigmentColor-luma(pigmentColor);
        color+=chroma*selectedRoom.z*mask*.48;
      }
      color+=vec3(.013,.019,.027)+max(nearGlow*.25-.42,0.)*.095;
      color+=bristle.b*.027;
      gl_FragColor=vec4(clamp(color,0.,1.)*source.a,source.a);
    }`
 })
 quadScene.add(new T.Mesh(new T.PlaneGeometry(2,2),grade))
 return {
   sunUniforms,
   invalidate(){changed=true},
   resize(){
     const size=renderer.getDrawingBufferSize(new T.Vector2())
     still.setSize(size.x,size.y)
     moving.setSize(innerWidth,innerHeight)
     grade.uniforms.viewport.value.set(innerWidth,innerHeight)
   },
   draw(inMotion,room,amount){
     if(changed){
       const hidden=[]
       scene.traverse(obj=>{
         if(obj.visible&&(obj.isSprite||obj.material?.transparent||obj.userData.glass)){
           obj.visible=false;hidden.push(obj)
         }
       })
       scene.overrideMaterial=caster
       renderer.setRenderTarget(depth)
       renderer.render(scene,moon)
       scene.overrideMaterial=null
       hidden.forEach(obj=>obj.visible=true)
       changed=false
     }
     const frame=inMotion?moving:still
     renderer.setRenderTarget(frame)
     renderer.render(scene,camera)
     grade.uniforms.image.value=frame.texture
     grade.uniforms.sceneDepth.value=frame.depthTexture
     worldFromClip.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse)
     selectedRoom.set(places[room][0],room<3?-3.5:3.5,amount)
     grade.uniforms.moving.value=inMotion
     renderer.setRenderTarget(null)
     renderer.render(quadScene,lens)
   }
 }
}

export function startScene(select){
 const host=document.querySelector('#stage'), labels=document.querySelector('#rooms')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(29,1,.1,180)
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
 host.append(renderer.domElement)
 const noir=noirRenderer(renderer,scene,camera)
 const materials={wood:surface('wood'),tile:surface('tile'),rug:surface('rug')}
 const shadow=texture(128,c=>{
   const g=c.createRadialGradient(64,64,0,64,64,64)
   g.addColorStop(0,'#000f');g.addColorStop(.52,'#000b');g.addColorStop(1,'#0000')
   c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 const flare=texture(128,c=>{
   const g=c.createRadialGradient(64,64,0,64,64,64)
   for(const [a,b] of [[0,1],[.12,.52],[.35,.2],[.7,.05],[1,0]])g.addColorStop(a,'rgba(255,255,255,'+b+')')
   c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 const {roomAt,pickBoxes,halos,roomLight,detectives}=buildHotel(scene,noir,materials,shadow,flare)
 const focusRing=new T.Mesh(new T.RingGeometry(.55,.604,48),new T.MeshBasicMaterial({color:0xffdd81,side:T.DoubleSide}))
 focusRing.rotation.x=-PI/2;scene.add(focusRing)
 const markers=rooms.map((name,i)=>{
   const el=document.createElement('button')
   el.innerHTML='<span>'+name+'</span>';el.className='marker';el.onclick=()=>select(i)
   el.onpointerenter=e=>{if(e.pointerType!=='touch')highlight(i)}
   el.onpointerleave=clearHover
   el.onfocus=()=>{if(el.matches(':focus-visible'))highlight(i)}
   el.onblur=clearHover
   labels.append(el)
   return el
 })
 const defaults={yaw:.31,pitch:.655,zoom:1,x:0,z:0}
 const goal={...defaults},view={...goal}
 let settling=false,dragging=false,px,py,moved=false,active=-1,previous=0,dirty=true
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
 const mouse=new T.Vector2(),ray=new T.Raycaster(),pointHit=new T.Vector3()
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let hovered=-1,pointer=null,colourRoom=0,colour=0
 function highlight(index){
   if(active>=0)index=-1
   if(index===hovered)return
   hovered=index
   markers.forEach((m,i)=>m.classList.toggle('hover',i===index))
   host.style.cursor=index>=0?'pointer':'grab'
   dirty=true
 }
 function clearHover(){pointer=null;highlight(-1)}
 function fadeRooms(dt){
   let changed=false
   if(active>=0)colourRoom=active
   const targetColour=active>=0?1:0
   if(colour!==targetColour){
     const delta=(colour-targetColour)*Math.exp(-dt*6.5)
     colour=reduced.matches||Math.abs(delta)<.008?targetColour:targetColour+delta
     dirty=true
   }
   for(let i=0;i<roomLight.length;i++){
     const goal=i===hovered?1:i===active?Math.fround(.38):0
     if(roomLight[i]===goal)continue
     const delta=(roomLight[i]-goal)*Math.exp(-dt*(goal?15:11))
     roomLight[i]=reduced.matches||Math.abs(delta)<.012?goal:goal+delta
     changed=true
   }
   if(changed){
     for(const [sprite,opacity,i] of halos){
       sprite.material.opacity=opacity*(1+.55*roomLight[i])
     }
     dirty=true
   }
 }
 function hit(e){
   mouse.set(e.clientX/innerWidth*2-1,-e.clientY/innerHeight*2+1)
   ray.setFromCamera(mouse,camera)
   let nearest=Infinity,index=-1
   for(const box of pickBoxes){
     if(!ray.ray.intersectBox(box,pointHit))continue
     const distance=pointHit.distanceToSquared(ray.ray.origin)
     if(distance>=nearest)continue
     nearest=distance
     index=roomAt(pointHit.x,pointHit.z)
   }
   return index
 }
 function track(e){
   if(e.pointerType==='touch'||active>=0)return
   pointer=e
   highlight(hit(e))
 }
 host.onpointerenter=track
 host.onpointerdown=e=>{host.setPointerCapture(e.pointerId);dragging=true;moved=false;px=e.clientX;py=e.clientY}
 host.onpointermove=e=>{
   if(!dragging)return track(e)
   if(!moved&&Math.hypot(e.clientX-px,e.clientY-py)<4)return
   if(!moved)clearHover()
   moved=true;goal.yaw-=(e.clientX-px)*.006
   goal.pitch=clamp(goal.pitch+(e.clientY-py)*.004,.34,1.33)
   px=e.clientX;py=e.clientY
 }
 host.onpointerleave=clearHover
 host.onpointerup=e=>{
   dragging=false
   if(moved)return track(e)
   const i=hit(e)
   if(i>=0)select(i)
 }
 host.onpointercancel=()=>{dragging=false;clearHover()}
 addEventListener('blur',clearHover)
 function zoom(factor){goal.zoom=clamp(goal.zoom*factor,.74,2.4)}
 host.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.001))}
 function reset(){Object.assign(goal,defaults);active=-1;dirty=true}
 function resize(){
   renderer.setPixelRatio(Math.min(2,devicePixelRatio,Math.sqrt(5100000/(innerWidth*innerHeight))))
   renderer.setSize(innerWidth,innerHeight)
   noir.resize()
   camera.aspect=innerWidth/innerHeight
   camera.updateProjectionMatrix();dirty=true
 }
 addEventListener('resize',resize);resize()
 function frame(time){
   requestAnimationFrame(frame)
   const dt=Math.min(.09,(time-previous)*.001)
   previous=time
   for(const k in view){
    if(Math.abs(view[k]-goal[k])>.0001){
     view[k]+=(goal[k]-view[k])*(1-Math.exp(-dt*8));dirty=true
    }
   }
   const moving=Object.keys(view).some(k=>Math.abs(view[k]-goal[k])>.002)
   fadeRooms(dt)
   if(!dirty&&!settling)return
   const cameraChanged=moving||settling
   settling=moving
   dirty=false
   const {x,z,yaw,pitch}=view
   const focus=new T.Vector3(x,1.25,z)
   const wide=camera.aspect>1.15
   const dist=Math.max(42,56/camera.aspect)/view.zoom
   camera.position.set(sin(yaw)*cos(pitch),sin(pitch),cos(yaw)*cos(pitch)).multiplyScalar(dist).add(focus)
   camera.lookAt(focus)
   camera.setViewOffset(innerWidth,innerHeight,0,innerHeight*(wide?.044:.027),innerWidth,innerHeight)
   camera.updateMatrixWorld()
   if(cameraChanged&&pointer&&!dragging)highlight(hit(pointer))
   for(let i=0;i<6;i++){
    const [x,z]=places[i]
    const point=new T.Vector3(x,.66,z+1.86).project(camera)
    const m=markers[i]
    m.style.left=(point.x+1)*50+'%';m.style.top=(1-point.y)*50+'%'
    m.hidden=active>=0||point.y<-.63||point.y>.79
   }
   noir.draw(moving,colourRoom,colour)
 }
 requestAnimationFrame(frame)
 return {reset,zoom,focus(i){
   clearHover()
   const [x,z]=places[i]
   Object.assign(goal,{zoom:innerWidth>700?1.82:2.26,x:x+(innerWidth>700?3.2:0),z:z+(innerWidth>700?0:1.25),yaw:.29,pitch:.65})
   active=i;dirty=true
 },update(state){
   noir.invalidate()
   markers.forEach((m,i)=>m.classList.toggle('visited',state.clues.some(c=>c.index===i+12)))
   detectives.forEach((pawn,i)=>{
    const p=state.players[i];pawn.visible=!!p&&!p.failed
    if(!p)return
    const [x]=places[p.room]
    const here=state.players.filter(q=>q.room===p.room&&!q.failed)
    const offset=(here.indexOf(p)-(here.length-1)/2)*1.03
    const depth=[-1.42,-.50,-1.37,5.85,3.55,4.76]
    pawn.position.set(x+offset,.05,depth[p.room])
    pawn.rotation.y=.62
    if(p.id===state.id){focusRing.position.copy(pawn.position);focusRing.position.y=.095;focusRing.visible=!p.failed}
   })
   dirty=true
 }}
}

// Geometry is shared by the WebGL renderer and the offline SceneKit exporter.
export function buildHotel(scene,noir={sunUniforms:{}},materials={},shadow=null,flare=null){
 seed=1938
 const groups=new Map(),lights=[],halos=[],pickBoxes=[]
 const roomLight=new Float32Array(rooms.length)
 const roomAt=(x,z)=>Math.min(2,Math.max(0,Math.floor((x+12)/8)))+(z>0?3:0)
 const cube=new T.BoxGeometry(),round=new T.SphereGeometry(1,12,10)
 const shapes=new Map()
 let origin=new T.Matrix4(),target=scene
 function place(x,y,z,angle,fn){
   const old=origin
   origin=old.clone().multiply(new T.Matrix4().makeRotationY(angle).setPosition(x,y,z))
   fn()
   origin=old
 }
 function shape(geo,x,y,z,w,h,d,color,mat='',ay=0,az=0,ax=0){
   const key=mat
   if(!groups.has(key))groups.set(key,{pos:[],norm:[],col:[],uv:[],index:[],boxes:[]})
   const batch=groups.get(key)
   const matrix=origin.clone().multiply(new T.Matrix4().makeRotationFromEuler(new T.Euler(ax,ay,az,'YXZ')).scale(new T.Vector3(w,h,d)).setPosition(x,y,z))
   const nm=new T.Matrix3().getNormalMatrix(matrix)
   const {position,normal,uv}=geo.attributes, offset=batch.pos.length/3,vec=new T.Vector3()
   if(geo===cube)batch.boxes.push(offset)
   const tint=new T.Color(color)
   // Keep small picking volumes before batching the furniture into one mesh.
   const bounds=target===scene&&mat!=='shade'?new T.Box3():null
   for(let i=0;i<position.count;i++){
     vec.fromBufferAttribute(position,i).applyMatrix4(matrix)
     bounds?.expandByPoint(vec)
     batch.pos.push(vec.x,vec.y,vec.z)
     vec.fromBufferAttribute(normal,i).applyNormalMatrix(nm)
     batch.norm.push(vec.x,vec.y,vec.z)
     const value=geo.attributes.tone?.getX(i)??1
     batch.col.push(tint.r*value,tint.g*value,tint.b*value);batch.uv.push(uv.getX(i),uv.getY(i))
   }
   if(bounds&&bounds.max.y>=0)pickBoxes.push(bounds)
   if(geo.index)for(const i of geo.index.array)batch.index.push(offset+i)
   else for(let i=0;i<position.count;i++)batch.index.push(offset+i)
 }
 const box=(...args)=>shape(cube,...args)
 function cyl(x,y,z,r,h,c,top=1,mat='',sides=20,tilt=0){
   const key=top+'-'+sides
   if(!shapes.has(key))shapes.set(key,new T.CylinderGeometry(top,1,1,sides))
   shape(shapes.get(key),x,y,z,r,h,r,c,mat,0,tilt)
 }
 const orb=(x,y,z,r,c,mat='',h=r,d=r)=>shape(round,x,y,z,r,h,d,c,mat)
 const plane=new T.PlaneGeometry()
 const shade=(x,z,w,d,y=.026)=>shape(plane,x,y,z,w,d,1,0xffffff,'shade',0,0,-PI/2)
 function glow(x,y,z,size,color=0xff9a36,opacity=.55){
   const sp=new T.Sprite(new T.SpriteMaterial({map:flare,blending:T.AdditiveBlending,transparent:true,opacity,depthWrite:false,color}))
   sp.position.set(x,y,z).applyMatrix4(origin);sp.scale.setScalar(size)
   halos.push([sp,opacity,roomAt(sp.position.x,sp.position.z)]);target.add(sp)
 }
 function light(x,y,z,power,color=0xffad59){
   const pos=new T.Vector3(x,y,z).applyMatrix4(origin)
   lights.push([pos,new T.Color(color).multiplyScalar(power)])
 }
 function finish(){
   for(const [key,b] of groups){
     const geo=new T.BufferGeometry()
     for(const [name,arr] of [['position',b.pos],['normal',b.norm],['color',b.col],['uv',b.uv]])geo.setAttribute(name,new T.Float32BufferAttribute(arr,name==='uv'?2:3))
     geo.setIndex(b.index)
     let mat
     if(key==='lit'||key==='shade'){
       mat=new T.MeshBasicMaterial({vertexColors:true,...(key==='shade'?{map:shadow,transparent:true,depthWrite:false,opacity:.87}:{})})
     }else{
       mat=new T.ShaderMaterial({
         vertexColors:true,
         uniforms:{...noir.sunUniforms,roomLight:{value:roomLight},lp:{value:lights.map(l=>l[0])},lc:{value:lights.map(l=>l[1])},tex:{value:materials[key]||null}},
         vertexShader:`
           varying vec3 vPos,vN,vCol;
           varying vec2 vUv;
           void main(){
             vPos=(modelMatrix*vec4(position,1.)).xyz;
             vN=mat3(modelMatrix)*normal;
             vUv=uv; vCol=color;
             gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
           }`,
         fragmentShader:`
           varying vec3 vPos,vN,vCol;
           varying vec2 vUv;
           uniform vec3 lp[${lights.length}],lc[${lights.length}];
           uniform sampler2D tex;
           uniform sampler2D moonDepth;
           uniform mat4 moonMatrix;
           uniform vec3 moonDir;
           uniform float roomLight[6];
           float moonlight(vec3 p,vec3 n){
             vec3 uvw=(moonMatrix*vec4(p+n*.018,1.)).xyz*.5+.5;
             float d=uvw.z-.00032;
             float amount=0.;
             for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
               vec2 shift=vec2(float(i),float(j))*vec2(.00045,.00060);
               amount+=step(d,texture2D(moonDepth,uvw.xy+shift).r);
             }
             return amount/9.;
           }

           void main(){
             vec3 n=normalize(vN), v=normalize(cameraPosition-vPos);
             vec3 base=vCol${materials[key]?'*texture2D(tex,vUv).rgb':''};
             float sun=moonlight(vPos,n);
             vec3 cool=vec3(.091,.136,.214);
             vec3 diffuse=cool*(.36+.45*max(n.y,0.)+.65*max(dot(n,normalize(vec3(-.4,.65,-.5))),0.));
             vec3 spec=vec3(0.);
             for(int i=0;i<${lights.length};i++){
               vec3 delta=lp[i]-vPos;
               float dist=dot(delta,delta);
               if(dist<33.){
                 vec3 dir=normalize(delta);
                 vec3 flux=lc[i]*pow(1.-dist/33.,2.)/(.55+dist);
                 diffuse+=flux*(.13+.87*max(dot(n,dir),0.));
                 spec+=flux*pow(max(dot(n,normalize(dir+v)),0.),32.);
               }
             }
             float pool=smoothstep(.8,3.8,diffuse.r);
             float shadowWeight=mix(.22,1.,sun);
             diffuse*=mix(shadowWeight,.95,pool*.86);
             float incidence=max(dot(n,moonDir),0.);
             float rim=pow(1.-max(0.,dot(n,v)),3.);
             diffuse+=sun*(incidence*2.45+.12)*vec3(.78,.93,1.12);
             vec3 col=base*diffuse+spec*(.055+base*.32)*mix(.43,1.,shadowWeight);
             col+=sun*rim*(.17+incidence)*vec3(.37,.45,.58);
             col+=sun*.43*vec3(.6,.81,1.)*pow(max(dot(n,normalize(moonDir+v)),0.),28.);
             // Bring up the practical lights and a soft overhead pool in one room.
             // Keep the grazing moonlight and its cast shadows intact.
             int bay=int(clamp(floor((vPos.x+12.)/8.),0.,2.));
             float amount=roomLight[bay+(vPos.z>0.?3:0)];
             if(amount>0. && vPos.y>=-.01){
               vec2 center=vec2(float(bay)*8.-8.,vPos.z>0.?3.5:-3.5);
               vec2 local=vPos.xz-center;
               float falloff=1.-smoothstep(.66,1.04,max(abs(local.x)/4.,abs(local.y)/3.5));
               vec3 lightDir=normalize(vec3(-local.x,4.6-vPos.y,-local.y+.35));
               float bounce=.22+.78*max(0.,dot(n,lightDir));
               vec3 fill=(sqrt(base)*.78+.038)*bounce*vec3(1.,.75,.46);
               col+=amount*falloff*(col*.83+fill*(.62+.38*sun));
             }
             gl_FragColor=vec4(col/(1.+col*.59),1.);
             #include <colorspace_fragment>
           }`
       })
     }
     const mesh=new T.Mesh(geo,mat)
     mesh.userData.boxes=b.boxes
     mesh.userData.surface=key
     mesh.userData.glass=key==='lit'
     target.add(mesh)
   }
   groups.clear()
 }
 // The Meridian rises out of the mist below the cutaway.
 box(0,-5.7,0,24,11,14,0x151c24)
 for(let i=0;i<4;i++)place(0,0,0,i*PI/2,()=>{
   const w=i%2?14:24,z=i%2?12:7
   for(let k=0;k<w;k++){
     const x=k-w/2+.5
     box(x-.46,-5.3,z,.14,10.3,.24,0x35404a)
     for(let j=0;j<4;j++){
       const y=-1.98-j*2.35
       const c=rnd()>.73?[0xc38246,0x9b683c,0x77442a][Math.floor(rnd()*3)]:0x1f303b
       box(x,y,z+.03,.61,1.3,.04,c,'lit')
       box(x,y,z+.07,.04,1.4,.08,ink);box(x,y+.28,z+.07,.67,.06,.08,ink)
     }
   }
 })
 for(const [y,h,extra,c] of [[-.68,.43,.42,ink],[-.44,.05,.6,brass],[-.32,.19,.52,trim],[-.22,.06,.68,gold],[-.13,.14,.56,ink]])box(0,y,0,24+extra,h,14+extra,c)
 for(let i=0;i<6;i++)place(places[i][0],0,i<3?-3.5:3.5,0,()=>{
   box(0,-.045,0,8,.09,7,0xffffff,i===4||i===2?'tile':'wood')
   for(const s of [-1,1]){
     box(3.84*s,.006,0,.044,.01,6.8,brass);box(0,.006,3.34*s,7.7,.01,.044,brass)
   }
 })
 function column(x,z,h=3.5,w=.19){
   box(x,h/2,z,w*2,h,w*2,ink)
   for(const s of [-1,1])box(x+s*w*.64,h/2,z+w,.032,h,.04,brass)
   for(const [y,r] of [[.14,1.46],[.36,1.2],[h-.3,1.25],[h-.12,1.52]])box(x,y,z,w*2*r,.13,w*2*r,brass)
 }
 function lamp(x,z,y=0){
   cyl(x,y+.06,z,.23,.1,brass,.72)
   cyl(x,y+.45,z,.042,.8,brass)
   cyl(x,y+.91,z,.37,.45,0xffdb8a,.55,'lit',12)
   for(const a of [-1,1])cyl(x,y+.91+.22*a,z,a<0?.38:.22,.03,brass)
   orb(x,y+1.18,z,.06,brass)
   glow(x,y+.9,z,3.6);light(x,y+.84,z,3.1)
 }
 // The palms are curved fronds with a raised midrib, not scaled spheres.
 function frond(){
   const p=[],uv=[],idx=[]
   for(let i=0;i<=7;i++){
     const t=i/7, width=.145*Math.pow(Math.sin(PI*t),.68)+.003
     for(let j=-1;j<=1;j++){
       p.push(t,.71*t+.4*sin(PI*t)-(j===0?0:width*.62),width*j)
       uv.push(t,(j+1)*.5)
     }
     if(i)for(let k=0;k<2;k++){
       const a=(i-1)*3+k
       idx.push(a,a+1,a+3,a+3,a+1,a+4)
     }
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
   geo.setIndex(idx);geo.computeVertexNormals()
   return geo
 }
 const leaf=frond()
 function plant(x,z,s=1){
   shade(x,z,1.5,1.2)
   cyl(x,.32,z,.26,.64,trim,1.4,'',14)
   for(const y of [.09,.54,.63])cyl(x,y,z,.28+.16*y,.045,brass)
   for(let j=0;j<20;j++){
     const a=j*2.4,l=s*(.76+rnd()*.41)
     place(x,.59,z,a,()=>{
       const f=(j%5)/4
       shape(leaf,0,0,0,l*(1.15-f*.6),l*(.89+f),l,j%2?0x305844:0x688454,'',0,f*.31-.12)
     })
   }
 }
 function pane(x,z,w,h){
   box(x,h/2,z,w,h,.14,0x222432)
   for(const s of [-1,1]){
     box(x+s*w*.44,h/2,z+.09,.046,h,.07,brass)
     box(x,h/2+s*h*.44,z+.09,w*.9,.05,.07,brass)
   }
 }
 function windowAt(x,z,w,h){
   box(x,h/2+.24,z,w,h,.12,0x9aaab0,'lit')
   for(let k=0;k<11;k++){
     let height=.35+rnd()*h*.58
     box(x+w*(k-5)/11,.24+height/2,z+.07,w/10.8,height,.02,0x243b4d,'lit')
     for(let b=0;b<4;b++)box(x+w*(k-5)/11,.4+height*rnd(),z+.09,.044,.06,.01,rnd()>.6?0xffcc89:0x648ea4,'lit')
   }
   for(let k=-2;k<=2;k++)box(x+w*k/4,h/2+.24,z+.12,.075,h,.09,ink)
   for(const a of [.04,.62,.82,1])box(x,h*a+.24,z+.13,w,.067,.08,ink)
   for(const side of [-1,1])for(let i=0;i<5;i++){
     const dx=side*(w*.5-.19+i*.09)
     cyl(x+dx,h*.5+.15,z+.21+sin(i*2)*.08,.12,h+.32,i%2?ruby:0x500d19,1.6,'',8)
     cyl(x+dx,1.3,z+.21+sin(i*2)*.08,.14,.11,brass)
   }
   glow(x,2,z+.32,5.6,0xc3d6e0,.38)
 }
 // Outside walls, bookcases and pilasters.
 for(let i=0;i<3;i++)place(i*8-8,0,-7,0,()=>{
   const h=i===1?4.7:3.6
   box(0,h/2,0,8,h,.32,trim)
   for(const s of [-1,1])column(s*3.86,.13,h)
   for(let k=-3;k<=3;k++)pane(k,.19,1,h-.2)
   for(let k=0;k<3;k++)box(0,h-k*.14,0,8.2,.12,.58-k*.06,k===1?brass:ink)
   if(i===0){
    for(let a=-2;a<=2;a++)place(a*1.38,0,.52,0,()=>{
     box(0,1.6,0,1.4,3.2,.38,0x180f0e)
     for(let j=0;j<6;j++){
       box(0,j*.48+.26,.12,1.35,.07,.45,wood)
       for(let k=-5;k<=5;k++){
         const bh=.22+rnd()*.19
         const color=[0xb44824,0x315f60,0x8b5121,0x623530,0x694029,0xd3984f][Math.floor(rnd()*6)]
         box(k*.11,.3+j*.48+bh/2,.22,.094,bh,.17,color)
         box(k*.11,.37+j*.48,.31,.095,.019,.02,gold)
       }
     }
     box(.68,1.59,.18,.11,3.22,.5,wood)
    })
   }else for(let k=-1;k<=1;k++)windowAt(k*2.31,.31,2.02,h-.67)
   for(const side of [-1,1]){
     const x=side*3.55
     box(x,2.1,.55,.3,.86,.27,brass)
     cyl(x,2.16,.71,.12,.69,0xffdf96,1,'lit')
     glow(x,2.2,.82,3.8)
     light(x,2.16,1.02,3)
   }
 })
 for(const side of [-1,1]){
  place(12*side,0,0,-side*PI/2,()=>{
   box(0,1.03,0,14,2,.29,trim)
   for(let i=-6;i<=6;i++)pane(i,.15,1,2)
   for(let i=-5;i<=5;i+=2)windowAt(i,.23,1.55,1.85)
   box(0,2.18,0,14,.11,.56,brass)
   for(const x of [-6.9,0,6.9])column(x,0,2.55)
  })
  for(const z of [-4.75,.02,5.25])place(side*4,0,z,PI/2,()=>{
    const w=z===.02?2.45:z>0?3.5:4.5,h=z<0?2.35:1.04
    box(0,h/2,0,w,h,.28,wood)
    for(let j=-1;j<2;j++)for(const a of [-1,1])place(j*w/3,0,.17*a,a<0?PI:0,()=>pane(0,0,w/3,h))
    box(0,h,0,w+.12,.09,.43,brass)
    for(const a of [-1,1])column(w*.47*a,0,h+.34,.15)
  })
  for(const x of [side*5.15,side*10.85]){
   box(x,.62,0,2.3,1.24,.32,trim)
   box(x,1.26,0,2.35,.08,.42,brass)
   column(x-side*Math.sign(Math.abs(x)-8)*1.1,0,1.72,.14)
  }
 }
 function rug(x,z,w,d){box(x,.015,z,w,.018,d,0xffffff,'rug')}
 // Upholstery and carved trim soften the silhouettes at room scale.
 function chair(x,z,angle,c=0x711323,w=.86){
  place(x,0,z,angle,()=>{
   shade(0,0,w*1.95,1.85)
   for(const a of [-1,1])for(const b of [-1,1]){
     cyl(a*w*.38,.24,b*.29,.046,.48,trim,1.4,'',10)
     cyl(a*w*.38,.065,b*.29,.051,.07,brass,1,'',10)
   }
   box(0,.445,0,w,.14,.76,trim)
   orb(0,.56,.035,w*.54,c,'',.143,.47)
   box(0,.88,-.34,w,.73,.14,trim)
   orb(0,1.19,-.348,w*.51,trim,'',.26,.092)
   for(let j=-3;j<=3;j++){
     const f=1-Math.abs(j)*.068
     orb(j*w*.131,.94,-.265,w*.092,c,'',.456*f,.107)
   }
   for(const side of [-1,1]){
     cyl(side*w*.45,.68,.26,.041,.37,brass)
     orb(side*w*.45,.86,0,.088,trim,'',.074,.44)
     for(let j=0;j<4;j++)orb(side*w*.44,.65+j*.17,-.247,.024,gold)
   }
  })
 }
 function table(x,z,w,d,y=.92,c=wood){
   shade(x,z,w*1.52,d*1.7)
   for(const a of [-1,1])for(const b of [-1,1])cyl(x+a*(w*.5-.15),y*.5,z+b*(d*.5-.15),.065,y,trim,1.6)
   box(x,y-.165,z,w-.09,.21,d-.09,trim)
   box(x,y-.106,z,w+.035,.027,d+.035,brass)
   box(x,y-.049,z,w,.101,d,c)
 }
 function bottle(x,y,z,c){
   cyl(x,y+.155,z,.079,.31,c,1,'',10)
   cyl(x,y+.34,z,.08,.063,c,.46,'',10)
   cyl(x,y+.43,z,.035,.15,c,1,'',10)
   cyl(x,y+.49,z,.042,.032,brass,1,'',10)
   cyl(x,y+.19,z,.081,.099,cream,1,'',10)
 }
 function chandelier(x,y,z,r){
   // A stepped crystal pendant with open rings and champagne glass.
   for(let k=0;k<3;k++){
     const rr=r*(1-k*.26)
     const ring=new T.TorusGeometry(1,.039,6,36)
     const level=y-k*.24
     shape(ring,x,level,z,rr,rr,rr,brass,'',0,0,PI/2)
     for(let j=0;j<24;j++){
       const a=j*PI/12,dx=x+cos(a)*rr,dz=z+sin(a)*rr
       cyl(dx,level-.14,dz,.044,.27,j%3?0xffe6aa:0x997047,.51,'lit',6)
       if(!k&&j%3===0){
         cyl(dx,level+.13,dz,.048,.29,brass,.55,'',8)
         orb(dx,level+.32,dz,.067,cream,'lit',.12)
         box(x+cos(a)*rr*.5,y,z+sin(a)*rr*.5,rr,.033,.031,brass,'',-a)
       }
     }
   }
   cyl(x,y+.14,z,.045,1.3,brass)
   orb(x,y-.52,z,r*.31,cream,'lit',.38)
   orb(x,y-.88,z,.079,gold)
   glow(x,y-.3,z,5.3,0xffc478,.46);light(x,y-.82,z,8.5)
 }
 function cartouche(x,y,z,r){
   // A radial Art Deco sunburst, repeated on the dais and host stand.
   for(let i=-6;i<=6;i++){
     const a=i*.225
     box(x+sin(a)*r*.51,y+cos(a)*r*.51,z,.024,r*(i%2?.72:.94),.025,brass,'',0,-a)
   }
   orb(x,y,z,.105,gold,'',.105,.036)
 }
 // Library
 rug(-8,-3.15,5.9,4.7)
 table(-8.1,-3.6,3.55,1.52,1.07)
 chair(-8,-4.92,0,0x652c18,1.25)
 for(const x of [-10.65,-5.35])chair(x,-2.69,-Math.sign(x+8)*1.97,0x21615a,1.05)
 // Green-shaded brass reading lamp, pen, blotter, and a short stack of folios.
 box(-8.04,1.076,-3.57,1.6,.01,.95,0x211c1a)
 for(let j=0;j<3;j++)place(-6.87,1.08+j*.105,-3.94,.18-j*.15,()=>{
   box(0,.04,0,.64,.082,.46,cream);box(0,.088,0,.69,.026,.495,j===1?ruby:trim)
 })
 cyl(-9.29,1.119,-3.9,.215,.08,brass,.65)
 cyl(-9.29,1.419,-3.9,.033,.58,brass)
 orb(-9.29,1.766,-3.9,.446,0x377c65,'',.21,.21)
 orb(-9.29,1.685,-3.9,.409,0xffecb5,'lit',.08,.22)
 glow(-9.29,1.615,-3.9,1.62,0xffe0b1,.42)
 light(-9.29,1.58,-3.9,2.38)
 box(-7.74,1.15,-3.39,.52,.034,.034,ink,'',.49)
 for(let i=0;i<5;i++)box(-8+rnd()*.7,1.09+i*.009,-3.49+rnd()*.3,.43,.01,.58,cream,'',rnd())
 cyl(-10.65,.61,-4,.12,1.2,brass)
 orb(-10.65,1.38,-4,.63,0x3f8682)
 cyl(-10.65,1.38,-4,.65,.045,brass)
 shape(new T.TorusGeometry(.704,.022,6,48),-10.65,1.38,-4,1,1,1,gold,'',-.56,.4)
 for(let j=-2;j<=2;j++)cyl(-10.65,1.38+.185*j,-4,Math.sqrt(.634**2-(.185*j)**2),.012,brass,1,'',28)
 cyl(-10.65,.106,-4,.42,.18,trim,.77)
 plant(-5.3,-5.7)
 light(-7.3,2.4,-3.85,9)
 light(-8.1,2.5,-4.9,3.8)
 // Ballroom stage, grand piano and red-carpeted double stair.
 for(let k=0;k<4;k++){
   box(0,.1+k*.2,-4-k*.24,7.88,.21,5.88-k*.48,trim)
   box(0,.2+k*.2,-1.06-k*.48,7.92,.025,.07,gold)
   box(0,.21+k*.2,-1.31-k*.48,2.85,.024,.48,ruby)
 }
 rug(0,-.17,2.84,1.86)
 for(const side of [-1,1]){
   for(let j=0;j<7;j++){
     let y=.88+j*.118,z=-1.05-j*.315
     cyl(side*1.52,y/2,z,.046,y,brass)
     orb(side*1.52,y,z,.081,gold)
   }
   box(side*1.52,1.245,-1.99,.076,.085,2.126,brass,'',0,0,.36)
   plant(side*3.1,-1.94)
   lamp(side*3.1,-4,.82)
 }
 place(-.45,.82,-4.27,-.55,()=>{
   for(const [x,z] of [[-.85,.5],[.85,.5],[.5,-1]])cyl(x,.49,z,.075,.98,ink,1.4)
   box(0,1,.05,2.3,.52,1.5,ink);cyl(.22,1,-.72,.92,.52,ink)
   box(0,1.28,.05,2.31,.048,1.52,brass)
   cyl(.21,1.285,-.71,.89,.038,trim)
   for(let i=-8;i<9;i++)box(i*.093,1.318,-.21,.012,.014,1.72,brass)
   box(0,1.79,.02,2.44,.076,1.6,ink,'',0,.42)
   box(.94,1.68,.64,.039,.84,.042,brass,'',0,.06)
   box(0,1.31,.74,.98,.46,.033,trim,'',0,0,-.26)
   for(const side of [-1,1]){
     box(.21*side,1.34,.775,.403,.398,.018,cream,'',0,0,-.26)
     for(let i=0;i<5;i++)box(.21*side,1.23+i*.049,.822-i*.013,.306,.009,.012,ink)
   }
   box(0,.88,.95,2.32,.19,.5,ink)
   for(let k=-13;k<=13;k++){
     box(k*.079,.99,.97,.072,.052,.36,cream)
     if(k%3)box(k*.079,1.023,.87,.046,.054,.21,ink)
   }
   table(0,1.68,1.15,.59,.56,ink)
 })
 chandelier(1.46,4.57,-4.97,.78)
 light(-.7,2.55,-2.16,4.6,0xffd393)
 // Supper service
 rug(8,-3.68,6.6,4.6)
 table(8,-3.67,4.96,1.84,.98,0xe6c9a7)
 for(const s of [-1,1]){
   chair(8+s*2.99,-3.67,-s*PI/2)
   for(let k=-1;k<=1;k++){
     const x=8+k*1.54
     chair(x,-3.67+s*1.29,s===1?PI:0)
     cyl(x,1.012,-3.67+s*.58,.29,.04,cream)
     cyl(x,1.04,-3.67+s*.58,.2,.03,0xffffff)
     for(const a of [-1,1]){
       box(x+.365*a,1.03,-3.67+s*.61,.034,.024,.37,cream)
       box(x+.366*a,1.048,-3.67+s*.74,.055,.022,.159,brass)
     }
     cyl(x+.39,1.035,-3.67+s*.28,.072,.022,cream)
     cyl(x+.39,1.13,-3.67+s*.28,.015,.19,brass)
     cyl(x+.39,1.265,-3.67+s*.28,.045,.138,0xaab7bd,1.87)
     cyl(x+.39,1.334,-3.67+s*.28,.084,.013,cream)
     box(x,1.085,-3.67+s*.58,.144,.045,.35,0x963c37,'',.22)
   }
   for(let k=-1;k<=1;k++){
     const x=8+s*1.12+k*.19,y=k?1.46:1.75
     cyl(x,(1+y)/2,-3.67,.045,y-1,brass);orb(x,y,-3.67,.06,0xffdd81,'lit',.14);glow(x,y,-3.67,.84)
   }
 }
 chandelier(8.42,3.74,-4.85,.64)
 plant(10.96,-5.83)
 // Billiard table
 rug(-8,3.36,6.44,4.68)
 table(-8,3.45,4.95,2.76,.99,0x17604a)
 for(const s of [-1,1]){
   box(-8,1,3.45+s*1.38,5.13,.22,.21,wood)
   box(-8+s*2.46,1,3.45,.21,.22,2.8,wood)
   for(let i=-1;i<=1;i++)cyl(-8+i*2.37,1.125,3.45+s*1.27,.14,.026,ink)
 }
 for(let i=0;i<12;i++)orb(-9.78+rnd()*3.5,1.105,2.5+rnd()*1.95,.105,[0xffd76c,0x1745bf,0xa70610,ink,cream][i%5])
 box(-8.5,1.18,4,3.42,.044,.052,gold,'',-.28)
 box(-8,2.89,3.39,3.46,.06,.06,brass)
 for(let i=-1;i<=1;i++){
   const x=-8+1.41*i
   cyl(x,2.68,3.39,.49,.43,0x186452,.34)
   cyl(x,2.47,3.39,.5,.04,0xffdc87,1,'lit')
   glow(x,2.38,3.39,1.58,0xffda8b,.3)
   light(x,2.2,3.39,2.5,0xffefa9)
 }
 plant(-10.8,1.18);lamp(-5.01,1.34)
 // Cue rack, rail diamonds and the brass shades over the felt.
 for(let k=-5;k<=5;k++)for(const side of [-1,1])if(k)
   box(-8+k*.39,1.118,3.45+side*1.38,.059,.011,.059,cream,'',.785)
 for(let k=-1;k<=1;k++){
   cyl(-8+1.41*k,2.46,3.39,.507,.035,brass)
   cyl(-8+1.41*k,2.96,3.39,.126,.19,brass,.75)
 }
 for(let i=0;i<6;i++)cyl(-11.38,.96,2.77+i*.19,.036,1.92,i%2?brass:cream,.45,'',8)
 for(const y of [.17,1.35])box(-11.38,y,3.23,.23,.094,1.39,wood)
 // Bar
 rug(8,4.3,6.28,4.1)
 // Backlit stepped bottle shelves and the radiating brass panel behind the bar.
 box(8,1.07,.91,5.94,2.14,.21,trim)
 for(const s of [-1,1]){
   pane(8+s*1.92,1.093,1.91,2.12)
   for(const y of [.19,.89,1.59]){
     box(8+s*1.92,y,1.344,1.79,.096,.43,brass)
     box(8+s*1.92,y-.063,1.337,1.67,.042,.225,0xffcf84,'lit')
     for(let k=-2;k<=2;k++)bottle(8+s*1.92+.323*k,y+.06,1.347,k%2?0x4a2d22:0x275048)
   }
   light(8+s*1.92,1.53,1.73,2.1)
 }
 cartouche(8,1.13,1.074,1.04)
 box(8,2.22,.89,6.11,.145,.49,brass)
 table(8,2.4,5.98,1.06,1.24,0x8c4b26)
 box(8,.58,2.5,5.66,1.16,.65,trim)
 for(let i=-2;i<=2;i++){
   const x=8+i*1.09
   pane(x,2.86,1.07,1.08)
   shade(x,3.76,1.12,1.13)
   cyl(x,.4,3.76,.12,.8,brass,.55)
   cyl(x,.09,3.76,.28,.1,brass)
   cyl(x,.77,3.76,.352,.058,brass)
   orb(x,.856,3.76,.352,ruby,'',.119)
   shape(new T.TorusGeometry(.216,.02,5,20),x,.35,3.76,1,1,1,brass,'',0,0,PI/2)
   for(let k=0;k<2;k++)bottle(x+k*.25-.4,1.25,2.23+rnd()*.31,[0x1d6243,0x762024,0xc2833b,0x183a40][k])
 }
 for(const s of [-1,1]){
   lamp(8+s*2.67,2.41,1.26)
   cyl(8+s*1.87,.42,6,.11,.84,brass)
   cyl(8+s*1.87,.86,6,.64,.12,wood)
   for(const a of [-1,1])chair(8+s*1.87+a*.9,6,-a*PI/2)
   bottle(8+s*1.87,.93,6,0x10522d)
 }
 light(8,2.55,4.95,9.4,0xffac69)
 light(7.1,1.82,2.85,2.85,0xffb76a)
 // Lobby
 rug(0,4.32,2.98,5.27)
 for(const side of [-1,1]){
   plant(side*3.06,1.28)
   lamp(side*3.27,5.82)
   for(let k=0;k<6;k++)cyl(side*(1.68+k*.42),.41,6.91,.042,.82,brass)
   box(side*2.86,.87,6.91,2.46,.096,.12,brass)
   column(side*1.66,6.9,1.52,.14)
   orb(side*1.66,1.61,6.91,.16,0xffe6a8,'lit')
   glow(side*1.66,1.61,6.91,1.58)
 }
 // Concierge desk, key pigeonholes and bell in the grand lobby.
 box(2.51,.6,2.37,1.61,1.2,.96,trim)
 for(const y of [.12,1.13])box(2.51,y,2.37,1.71,.055,1.085,brass)
 box(2.51,1.22,2.37,1.82,.11,1.17,wood)
 cartouche(2.52,.38,2.88,.64)
 cyl(2.97,1.32,2.57,.14,.06,brass)
 orb(2.97,1.37,2.57,.113,gold)
 box(2.16,1.29,2.45,.52,.04,.39,cream,'',-.12)
 for(let i=0;i<3;i++)box(2.12+i*.39,1.68,1.917,.35,.76,.14,trim)
 for(let i=0;i<4;i++)box(2.51,1.38+i*.216,2.01,1.24,.032,.18,brass)
 for(let i=0;i<3;i++)for(let j=0;j<3;j++)orb(2.12+i*.39,1.49+j*.217,2.033,.036,gold)
 light(2.38,2.29,2.63,2.9)
 light(0,3.5,3.16,6.2,0xffc686)
 for(let k=0;k<4;k++){
   box(0,-k*.19-.1,7.25+k*.41,3.54,.22,.42,ink)
   box(0,-k*.19+.016,7.25+k*.41,2.9,.026,.41,ruby)
   box(0,-k*.19+.016,7.44+k*.41,3.53,.022,.035,gold)
 }
 finish()
 // Brass-edged detective miniatures
 const detectives=[]
 for(let i=0;i<6;i++){
   target=new T.Group()
   sculptDetective(T,i,shape)
   finish();scene.add(target);target.visible=i===0;detectives.push(target)
 }
 target=scene
 return {roomAt,pickBoxes,halos,roomLight,detectives,lights}
}
