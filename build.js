import {readFileSync,writeFileSync,readdirSync} from 'node:fs'

const read=f=>readFileSync(f,'utf8')
const source=f=>read(f).replace(/^import .*$/gm,'').replace(/^export /gm,'')
const embed=(path,mime)=>'data:'+mime+';base64,'+readFileSync('public/'+path).toString('base64')
const icon=embed('icon.svg','image/svg+xml')
const tracks=Object.fromEntries(readdirSync('public/audio').filter(f=>/\.(mp3|m4a)$/.test(f))
  .map(f=>['audio/'+f,embed('audio/'+f,f.endsWith('.m4a')?'audio/mp4':'audio/mpeg')]))
const css=read('public/style.css').replace(/url\((art\/\w+.png)\)/g,(_,path)=>'url('+embed(path,'image/png')+')')
const runtime=`
const T=(()=>{const exports={};\n${read('node_modules/three/build/three.cjs')}\nreturn exports})()
const randomInt=n=>crypto.getRandomValues(new Uint32Array(1))[0]%n,randomUUID=()=>crypto.randomUUID()
${source('public/data.js')}
const localGame=(()=>{${source('game.js')}\nreturn {localTable}})()
${source('public/detectives.js')}
${source('public/scene.js')}
const builtVersion=${read('public/version.json')}
const audioFiles=${JSON.stringify(tracks)}
const localAudio=path=>new Audio(audioFiles[path])
${source('public/sound.js').replaceAll('new Audio(','localAudio(')}
${source('public/client.js')}
`
const html=read('public/index.html')
  .replaceAll('icon.svg',icon)
  .replace('art/title.png',()=>embed('art/title.png','image/png'))
  .replace('art/city.mp4',()=>embed('art/city.mp4','video/mp4'))
  .replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>')
  .replace(/<script type="module".*<\/script>/,()=>'<script type="module">'+runtime.replace(/<\/script/gi,'<\\/script')+'</script>')
writeFileSync('The Last Alibi.html',html)
