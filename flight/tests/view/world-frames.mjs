import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const html=file('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
new Script(script)
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const F=JSON.parse(script.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=`([\s\S]+?)`/)[1],
  script.match(/const skyShader=`([\s\S]+?)`/)[1],
  ...script.match(/const main=program\(\s*`([\s\S]+?)`,\s*`([\s\S]+?)`\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
const dockCamera=new Script(file('web/camera.js','utf8')+'\n'+file('web/tactical.js','utf8')+'\n;dockCamera').runInNewContext()
function frame(name,id,w,h,x=0,z=-.1,scale=1,angle=0){
  if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
  const site=name.startsWith('asteroid')?F.ASTEROID:F.SURFACE
  assert.ok(game.startEncounter(42,site,id))
  const camera=dockCamera(w,h)
  camera.home(x,z)
  camera.scale(scale)
  camera.rotate(angle)
  const before=save()
  const count=game.draw(...camera.view,1.35,-1,0,0)
  const solid=game.opaqueCount()
  console.log('world-'+name,count,solid)
  assert.ok(count%3===0&&count<319990&&solid%3===0&&solid>0)
  const vertices=Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),count*16))
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
  }
  assert.deepEqual(save(),before)
  if(process.platform==='darwin'){
    const input=Buffer.concat([word(w),word(h),word(count),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),32)])
    const result=spawnSync('./build/render',['snapshots/world-'+name+'.png'],{input,stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
frame('alta',0,1440,900)
frame('alta-small',0,612,672)
frame('zenith',1,1440,900)
frame('mira',3,1440,900)
frame('kassia',4,1440,900)
frame('thalassa',5,1440,900)
frame('aurora',7,1440,900)
frame('asteroid',4,1440,900,0,0,.92,-.12)
frame('asteroid-small',4,612,672)
frame('asteroid-detail',4,1280,800,2,1.3,2.4,.51)
frame('alta-detail',0,1280,800,.3,1.3,2.65,.45)
frame('zenith-detail',1,1280,800,2,-4.45,2.43,.2)
frame('mira-detail',3,1280,800,-.6,-1.37,2.42,-.33)
frame('kassia-detail',4,1280,800,3.8,2.37,2.48,.5)
