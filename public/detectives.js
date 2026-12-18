// Each figure is sculpted in local coordinates, facing +Z. Both renderers
// flatten these parts into a single coloured mesh per player.
export function sculptDetective(T,id,emit){
 const {PI,sin,cos,abs,pow}=Math
 const female=id%2===1, broad=id===4
 const coat=[0xc9a46e,0x45829a,0x9e4343,0x42836b,0x725582,0xb6b5ad][id]
 const hair=[0x3c2a22,0x231e21,0x62382b,0x9d643e,0x938c82,0x402827][id]
 const skin=[0xc18a60,0xc9926e,0x9d6747,0xe1b386,0xc1906d,0x9e6549][id]
 const ink=0x141721,leather=0x32232a,gold=0xd4a15b,linen=0xf5e4bd
 const pigment=(color,f)=>new T.Color(color).multiplyScalar(f)
 const dark=pigment(coat,.38),light=pigment(coat,1.33)
 const sphere=new T.SphereGeometry(1,12,8),cube=new T.BoxGeometry()
 const part=(geo,c,x=0,y=0,z=0,w=1,h=1,d=1,ry=0,rz=0,rx=0)=>emit(geo,x,y,z,w,h,d,c,'',ry,rz,rx)
 const oval=(c,x,y,z,w,h,d,...angle)=>part(sphere,c,x,y,z,w,h,d,...angle)
 const block=(c,x,y,z,w,h,d,...angle)=>part(cube,c,x,y,z,w,h,d,...angle)
 const vector=p=>new T.Vector3(...p)
 function link(c,start,end,r,s=r){
   const a=vector(start),b=vector(end),axis=b.clone().sub(a)
   const mid=a.add(b).multiplyScalar(.5)
   const geo=new T.CylinderGeometry(s,r,axis.length(),12)
   geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
   part(geo,c,mid.x,mid.y,mid.z)
 }
 function cord(c,points,r){
   const path=new T.CatmullRomCurve3(points.map(vector))
   part(new T.TubeGeometry(path,points.length*3,r,6,false),c)
 }
 // Sections run from the hem to the shoulders. The final optional value
 // darkens a seam or crease before the scene lights are applied.
 function loft(c,rows,sculpt=null,n=28){
   const xyz=[],uv=[],tones=[],indices=[]
   rows.forEach(([y,w,d,z=0,x=0,tone=1],j)=>{
     for(let k=0;k<n;k++){
       const angle=2*PI*k/n
       const p={x:x+w*sin(angle),y,z:z+d*cos(angle),tone}
       if(sculpt)sculpt(p,angle,j)
       xyz.push(p.x,p.y,p.z);tones.push(p.tone);uv.push(k/n,j/(rows.length-1))
       if(j){
         const a=(j-1)*n+k,b=(j-1)*n+(k+1)%n
         indices.push(a,b,a+n,b,b+n,a+n)
       }
     }
   })
   const geo=new T.BufferGeometry()
   for(const [key,a,width] of [['position',xyz,3],['uv',uv,2],['tone',tones,1]])
     geo.setAttribute(key,new T.Float32BufferAttribute(a,width))
   geo.setIndex(indices);geo.computeVertexNormals()
   part(geo,c)
 }
 // Thin, two-sided folds with an angular ridge along the centre.
 function panel(c,points,rise=.01){
   const vs=points.map(vector),mid=new T.Vector3()
   for(const pt of vs)mid.add(pt)
   mid.multiplyScalar(1/vs.length);mid.z+=rise
   const positions=[]
   vs.forEach((v,j)=>{
     const next=vs[(j+1)%vs.length]
     for(const pt of [mid,v,next,mid,next,v])positions.push(...pt.toArray())
   })
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
   geo.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(positions.length/3*2),2))
   geo.computeVertexNormals();part(geo,c)
 }

 // Turned ebony base with an inset enamel band and six different indices.
 loft(ink,[[.008,0,0],[.008,.438,.438],[.031,.482,.482],[.067,.482,.482],[.09,.45,.45],[.146,.422,.422],[.166,.401,.401],[.166,0,0]],null,48)
 for(const [y,r] of [[.046,.485],[.133,.439]])
   loft(gold,[[y-.014,r-.012,r-.012],[y-.008,r,r],[y+.008,r,r],[y+.014,r-.012,r-.012]],null,48)
 loft(coat,[[.065,.481,.481],[.116,.453,.453]],null,48)
 for(let k=0;k<=id;k++){
   const a=(k-id*.5)*.136
   block(linen,.47*sin(a),.092,.47*cos(a),.033,.033,.014,a,PI/4)
 }
 const hem=[.63,.65,.92,.54,.79,.69][id],flare=female?.293:.278
 const stride=[.09,.048,-.075,.095,.025,-.072][id]
 for(const s of [-1,1]){
   const x=s*(female?.096:broad?.157:.129),z=s*stride
   const foot=female?.065:.083
   oval(ink,x+s*.016,.225,z+.045,foot,.057,.151,s*.2)
   oval(leather,x+s*.023,.196,z+.066,foot,.024,.15,s*.2)
   block(ink,x,.211,z-.059,foot*1.52,.087,.089,s*.2)
   const radius=female?.054:.094
   loft(female?0x554341:0x2a2930,[
     [.232,radius,.069,z,x],[.289,radius*.92,.068,z,x],[.325,radius*1.06,.08,z,x,.75],
     [.435,radius*1.14,radius*1.11,z*.8,x*.93],[.525,radius*1.08,radius*.98,z*.5,x*.84],
     [hem+.01,radius*.85,radius*.85,z*.29,x*.75],[hem+.11,radius*.71,.063,0,s*.083,.64]
   ],null,14)
 }
 const waist=female?.153:broad?.228:.192,shoulder=female?.214:broad?.277:.25
 const pleats=(p,a,j)=>{
   const f=Math.max(0,(1.13-p.y)/(1.13-hem))
   const fold=sin(a*10+p.y*2.6)
   p.x+=sin(a)*.019*fold*f
   p.z+=cos(a)*.018*fold*f-.007*f*f
   p.y+=f*(.024*sin(a+.63)+.028*cos(a*3))
   p.tone*=1+f*(.21*fold-.21)
   if(broad&&j>2&&cos(24*a)>.85)p.tone*=1.38
 }
 const skirt=id===1||id===5
 if(skirt)loft(dark,[[hem,.001,.001],[hem,flare,.212],[hem+.024,flare,.212],[.85,.228,.168],[1,.183,.127],[1.1,.143,.1]],pleats,48)
 const cut=skirt?.99:hem,edge=skirt?.222:flare
 loft(coat,[
   [cut,0,0],[cut,edge,.188,0,0,.68],[cut+.022,edge,.188],[cut+.092,edge*.96,.174],
   [1.078,waist+.031,.153],[1.2,waist,.132,0,0,.7],[1.27,waist+.008,.138],
   [1.445,shoulder*.94,.172,.014],[1.534,shoulder,.15],[1.58,shoulder-.008,.119],
   [1.632,.119,.099],[1.633,0,0]
 ],pleats,48)
 if(id!==2&&id!==4){
   loft(leather,[[1.166,waist+.02,.15],[1.18,waist+.022,.15],[1.238,waist+.014,.147],[1.24,waist,.13]])
   block(gold,.012,1.203,.153,.092,.057,.018)
   block(ink,.012,1.203,.165,.058,.032,.01)
   block(dark,-.147,1.135,.121,.043,.195,.024,-.48,-.38)
 }
 // Shirt front, tie, notched lapels and raised collar.
 panel(linen,[[-.092,1.62,.12],[0,1.327,.2],[.092,1.62,.12]])
 if(!female){
   panel(id===2?ink:0x682735,[[0,1.56,.184],[-.041,1.378,.227],[0,1.31,.202],[.041,1.378,.227]])
   oval(ink,0,1.559,.179,.037,.036,.027)
 }
 for(const s of [-1,1]){
   const w=s*(shoulder-.035)
   panel(light,[[s*.108,1.642,.091],[w,1.563,.107],[s*.143,1.527,.154],[w,1.506,.133],[s*.026,1.303,.182],[s*.049,1.476,.211]],.024)
   const x=s*.075
   for(let j=0;j<3;j++)oval(gold,x,1.3-j*.119,j===1?.147:.152,.014,.014,.014)
   cord(dark,[[s*.128,1.048,.136],[s*.168,1.09,.104],[s*.192,1.118,.07]],.014)
   oval(dark,s*.133,1.603,-.016,.057,.086,.14,0,-s*.71)
 }
 if(id===4)cord(gold,[[.034,1.29,.17],[.15,1.218,.13],[.219,1.277,.064]],.008)
 if(id===5){
   for(let k=-7;k<=7;k++){
     const a=k*.34
     oval(k%2?0xa9a090:0x938577,.219*sin(a),1.566-.053*cos(a),.157*cos(a),.08,.08,.074)
   }
 }
 // Elbow and glove positions are posed around each detective's prop.
 const grips=[
   [[-.155,1.116,.152],[.274,1.39,.31]],
   [[-.22,1.24,.245],[.108,1.204,.281]],
   [[-.171,1.324,.295],[.183,1.362,.295]],
   [[-.288,.925,.066],[.166,1.177,.141]],
   [[-.166,1.084,.161],[.305,1.13,.218]],
   [[-.125,1.188,.255],[.159,1.326,.269]]
 ][id]
 for(const s of [-1,1]){
   const upper=[s*shoulder,1.514,0],hand=grips[s>0?1:0]
   const elbow=[s*(shoulder+.08),1.209,hand[2]>.2?.109:-.032]
   const wrist=vector(hand).lerp(vector(elbow),.23).toArray()
   loft(coat,[
     [elbow[1],.079,.081,elbow[2],elbow[0],.72],
     [1.262,.085,.081,elbow[2]*.73,elbow[0]-.008*s],
     [1.29,.078,.079,elbow[2]*.7,elbow[0]-.011*s,.83],
     [1.472,.093,.104,.012,upper[0]+s*.011],
     [1.545,.092,.099,0,upper[0]],[1.584,.072,.077,0,upper[0]-.021*s],
     [1.603,.039,.046,0,upper[0]-.04*s],[1.607,0,0,0,upper[0]-.052*s]
   ],null,16)
   oval(coat,...elbow,.078,.083,.086)
   link(coat,elbow,wrist,.084,.063)
   const cuff=vector(wrist).lerp(vector(elbow),.19).toArray()
   link(dark,cuff,wrist,.077,.071)
   link(linen,wrist,hand,.055,.04)
   oval(gold,cuff[0]+s*.052,cuff[1],cuff[2]+.051,.015,.015,.015)
   oval(leather,...hand,.061,.071,.056)
   for(let j=0;j<3;j++)oval(leather,hand[0],hand[1]+(j-1)*.025,hand[2]+.036,.051,.016,.026,0,s*.12)
   oval(leather,hand[0]-s*.041,hand[1]+.025,hand[2]+.025,.031,.042,.032)
 }
 if(id===0){
   link(leather,[.266,1.32,.292],[.302,1.555,.336],.021,.014)
   part(new T.TorusGeometry(.117,.017,8,32),gold,.32,1.667,.36,1,1,1,-.28,0,-.32)
   cord(linen,[[.237,1.699,.347],[.272,1.749,.371],[.315,1.763,.393]],.009)
 }else if(id===1){
   block(0x935335,-.052,1.307,.223,.384,.261,.052,0,.24)
   block(linen,-.051,1.325,.226,.363,.254,.036,0,.24)
   block(0xf0dcac,-.013,1.361,.253,.123,.039,.01,0,.24)
   block(gold,.047,1.452,.235,.085,.027,.039,0,.24)
 }else if(id===2){
   for(const s of [-1,1])cord(leather,[[s*.116,1.63,.068],[s*.158,1.485,.225],[s*.14,1.344,.297]],.015)
   block(ink,0,1.323,.302,.328,.219,.163)
   block(0x97857a,0,1.416,.302,.33,.041,.162)
   for(const [z,r,c] of [[.381,.097,gold],[.406,.087,ink],[.427,.069,0x405577]])
     link(c,[0,1.311,z],[0,1.311,z+.026],r)
   oval(linen,-.023,1.339,.455,.014,.014,.006)
   link(ink,[-.096,1.41,.295],[-.096,1.542,.295],.018)
   oval(linen,-.096,1.568,.307,.083,.082,.038)
   oval(gold,-.096,1.568,.34,.029,.029,.015)
 }else if(id===3){
   cord(leather,[[-.287,.775,-.046],[-.287,.923,.063],[-.287,.775,.176]],.017)
   block(leather,-.289,.699,.07,.131,.218,.36)
   for(const z of [-.085,.225])block(0x714431,-.289,.699,z,.14,.221,.039)
   block(gold,-.289,.805,.07,.138,.016,.334)
   oval(gold,-.353,.774,.064,.017,.024,.026)
 }else if(id===4){
   link(ink,[.257,.155,.209],[.305,1.12,.217],.017,.026)
   oval(gold,.308,1.181,.222,.064,.052,.054)
   link(gold,[.299,1.009,.217],[.301,1.058,.217],.027)
 }else{
   block(0x602932,0,1.28,.222,.291,.326,.068,0,-.29)
   block(gold,0,1.333,.259,.161,.025,.009,0,-.29)
   block(gold,-.012,1.302,.259,.109,.009,.009,0,-.29)
 }
 // Sculpted jaw, cheekbones and recessed eyes. The brim shades the temples.
 link(skin,[0,1.566,0],[0,1.772,.011],.078,.084)
 const jaw=female?.086:.107
 loft(skin,[
   [1.672,0,0,.091],[1.69,.062,.078,.071],[1.731,jaw,.116,.037],
   [1.81,.137,.144,.014],[1.844,.131,.138,.014,0,.57],
   [1.873,.14,.151,.009,0,.56],[1.971,.14,.145,.004,0,.4],[2.013,0,0]
 ],(p,a)=>{p.y+=.028*(1-cos(a));p.tone*=.86-.12*sin(a)})
 for(const s of [-1,1]){
   oval(skin,.133*s,1.816,.002,.025,.046,.026)
   oval(ink,s*.059,1.842,.144,.033,.007,.008,s*.32,s*.095)
   oval(0x1e1616,s*.054,1.836,.146,.01,.011,.008)
   oval(hair,s*.061,1.872,.145,.046,.009,.009,s*.31,s*.14)
   if(female)oval(gold,s*.142,1.77,.029,.016,.022,.015)
 }
 panel(pigment(skin,.9),[[-.018,1.84,.151],[-.026,1.787,.16],[0,1.775,.18],[.026,1.787,.16],[.018,1.84,.151]],.03)
 oval(female?0x762635:0x58372e,0,1.739,.156,.044,.008,.009)
 if(broad)for(const s of [-1,1])oval(hair,s*.034,1.759,.155,.045,.014,.014,0,-s*.2)
 oval(hair,0,1.889,-.05,.159,.178,.14)
 for(const s of [-1,1]){
   oval(hair,.125*s,1.905,0,.037,.103,.108)
   if(female)for(let k=0;k<4;k++){
     oval(hair,s*(.129-k*.017),1.861-k*.041,-.052,.057,.09,.116,s*.38,s*.24)
     oval(pigment(hair,1.4),s*.148,1.906-k*.035,.039-k*.012,.025,.027,.042,0,s*.32)
   }
 }
 // Individually blocked hats. Roll the sides up and dip the brim in front.
 const radius=[.304,.226,.207,.361,.274,.188][id]
 const tilt=[-.047,.205,.048,-.196,.064,.263][id]
 const hat=id===0||id===4?dark:coat
 const felt=(p,a,j)=>{
   const f=Math.hypot(p.x,p.z)/radius
   p.y+=tilt*p.x+.038*f*f*sin(a)**2-.021*f*cos(a)
   if(id===2)p.y-=.036*cos(a)*f
   if((id===0||id===4)&&j>=3){
     const dent=pow(abs(cos(a)),3)
     p.y-=.025*dent
     p.x*=1-.14*Math.max(0,cos(a))
   }
   p.tone*=.92+.08*cos(4*a)
 }
 const r=radius
 if(id!==2&&id!==5)loft(hat,[
   [1.929,.15,.166,0,0,.38],[1.928,r,r*1.12,0,0,.46],[1.948,r,r*1.12],[1.95,.155,.17]
 ],felt,40)
 if(id===2){
   oval(ink,0,1.917,.115,.155,.016,.156,0,0,.14)
   loft(coat,[[1.928,.16,.17],[1.96,.204,.212,.025],[2.007,.191,.19,.015],[2.053,.145,.157,-.012],[2.09,0,0,-.04]],felt,32)
   oval(gold,0,2.095,-.04,.022,.012,.023)
 }else{
   const crown=[
     [[2.129,.159,.193],[2.17,.155,.183],[2.17,.119,.149],[2.115,.077,.109],[2.113,0,0]],
     [[2.06,.182,.195],[2.122,.145,.161],[2.157,.081,.099],[2.164,0,0]],
     null,
     [[2.053,.161,.179],[2.117,.12,.143],[2.133,0,0]],
     [[2.145,.178,.205],[2.179,.149,.181],[2.171,.081,.133],[2.119,0,0]],
     [[2.056,.191,.193],[2.088,.167,.174],[2.09,0,0]]
   ][id]
   loft(hat,[[1.93,0,0],[1.932,.186,.203],[1.994,.183,.201],...crown],felt,36)
   loft(id===0||id===4?coat:ink,[[1.953,.191,.208],[2.019,.188,.206]],felt,36)
   oval(gold,-.141,1.986-tilt*.141,.134,.037,.024,.021,-.77)
   if(id===1||id===3||id===5){
     const s=id===3?1:-1
     for(let k=0;k<3;k++)oval(k===1?gold:dark,s*(.169+k*.032),2.073-k*.019+tilt*s*.17,.018,.041,.127-k*.018,.022,0,-s*(.23+.46*k))
   }
 }
}
