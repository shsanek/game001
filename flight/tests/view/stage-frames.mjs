// Run from flight/ after ./build.sh and test-view.sh (which builds render).
// Use exactly the embedded binary and WebGL shaders. No DOM overlays.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const html=file('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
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
const {dockCamera,boardingView}=new Script(['camera','tactical'].map(name=>file('web/'+name+'.js','utf8')).join('\n')+'\n;({dockCamera,boardingView})').runInNewContext({})
function frame(name,site,id,entry=0,w=1440,h=900,x=0,z=-.1,yaw=0,ratio=1){
  if(process.argv.length>2 && !process.argv.slice(2).includes(name))return
  assert.ok(game.startEncounter(42,site,id))
  const before=save()
  const c=dockCamera(w,h)
  c.home(x,z)
  c.rotate(yaw)
  c.scale(ratio)
  const v=entry?boardingView(c.view,entry):c.view
  const n=game.draw(...v,entry||3.1,-1,0,0,entry),solid=game.opaqueCount()
  assert.ok(n%3===0 && n<319990 && solid%3===0 && solid>0 && solid<n)
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),n*16)
  let parts=0,shadows=0
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
    if(i<solid*16 && vertices[i+15]>=233 && vertices[i+15]<=238)parts++
    if(i>=solid*16 && vertices[i+15]>0 && vertices.readUInt32LE(i+12)%16777216===0)shadows++
  }
  assert.ok(parts>0&&shadows>0)
  assert.deepEqual(save(),before)
  console.log(name,n,'vertices,',parts,'character vertices')
  if(process.platform==='darwin'){
    const input=Buffer.concat([word(w),word(h),word(n),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),32)])
    const result=spawnSync('./build/render',['snapshots/stage-'+name+'.png'],{input,stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
frame('threshold',F.REEF,0,.001)
frame('airlock',F.REEF,0,.48)
frame('airlock-small',F.DECK,0,.56,612,672)
frame('exit',F.DECK,1,1.02)
frame('board',F.DECK,0)
frame('board-small',F.DECK,0,0,612,672)
frame('valley',F.SURFACE,0)
frame('valley-small',F.SURFACE,0,0,612,672)
frame('crew',F.DECK,0,0,1440,1060,-7.77,-1.34,.66,4.6)
frame('watch',F.REEF,0,0,1440,1060,7.44,-.91,-1.24,4.6)
