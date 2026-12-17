// Exercise the embedded module itself, without browser or off-project assets.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {Script} from 'node:vm'
import {checkChart} from "./chart.mjs"
import {checkChartUI} from "./chart-ui.mjs"
const html=file('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
new Script(script)
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const F=JSON.parse(script.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const shaderText=[
  script.match(/const screen=`([\s\S]+?)`/)[1],
  script.match(/const skyShader=`([\s\S]+?)`/)[1],
  ...script.match(/const main=program\(\s*`([\s\S]+?)`,\s*`([\s\S]+?)`\)/).slice(1)
]
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=shaderText.flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
game.start(42,F.ORBIT)
const read=k=>game.readGame(F.GAME,0,k)
const ship=k=>game.readGame(F.SHIP,0,k)
const tile=(id,k)=>game.readGame(F.TILE,id,k)
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const restore=bytes=>{
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
  return game.restore(bytes.length)
}
const controls=file('web/camera.js','utf8')
assert.ok(script.includes(controls))
const {orbitCamera,gesture}=new Script(controls+'\n;({orbitCamera,gesture})').runInNewContext()
function render(path,width,height,z=1,cx=0,cz=0,angle=0) {
  const before=save()
  const camera=orbitCamera()
  camera.resize(width,height)
  camera.home(cx,cz)
  camera.scale(z)
  camera.rotate(angle)
  const count=game.draw(...camera.view,1.35,-1,0,0)
  assert.ok(count>0 && count%3===0 && count<320000)
  const solid=game.opaqueCount()
  assert.ok(solid>0 && solid%3===0 && solid<=count)
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),count*16)
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0 && depth<=1)
  }
  assert.deepEqual(save(),before)
  console.log(path, count,'vertices,',solid,'opaque')
  if(process.platform==='darwin'){
    const input=Buffer.concat([word(width),word(height),word(count),word(solid),...shaders,vertices])
    const result=spawnSync('./build/render',['snapshots/'+path+'.png'],{input,stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
assert.equal(game.draw(0,0,0,0,0,0,0,-1,0,0),0)
assert.equal(read(F.SCENARIO),F.ORBIT)
assert.equal(ship(F.UNDERWAY),0)
render('chart-small',612,672)
render('chart-wide',1440,900)

const first=save()
for(const test of [[F.ADVANCE,1],[F.COURSE,0,0],[F.COURSE,1000000001,2000],[F.PAUSE_FLIGHT,2],[F.SELECT,9]]){
  assert.equal(game.act(...test),0)
}
assert.deepEqual(save(),first)
const [tx,tz]=[-22,-14.5]
assert.equal(game.pick(tx,tz),-1)
assert.equal(game.act(F.COURSE,tx*1000,tz*1000,0),1)
assert.equal(ship(F.GOAL_ID),-1)
assert.equal(ship(F.UNDERWAY),1)
let prev=[ship(F.HEADING_X),ship(F.HEADING_Z)]
for(let i=0;i<75;i++){
  assert.equal(game.act(F.ADVANCE,1,0,0),1)
  const next=[ship(F.HEADING_X),ship(F.HEADING_Z)]
  const dot=prev[0]*next[0]+prev[1]*next[1]
  assert.ok(dot>.997 && Math.abs(Math.hypot(...next)-1)<1e-8)
  if(i===0)assert.ok(dot<.99999)
  prev=next
}
const x=ship(F.SHIP_X),z=ship(F.SHIP_Z)
assert.ok(x<0&&z<0)
const alignment=prev[0]*(tx-x)+prev[1]*(tz-z)
assert.ok(alignment/Math.hypot(tx-x,tz-z)>.99999)
render('chart-flight',1024,720,1.4,-5,-4)
assert.equal(game.act(F.COURSE,8243,13192,0),1)
assert.equal(ship(F.SHIP_X),x)
assert.equal(ship(F.SHIP_Z),z)
assert.equal(game.act(F.ADVANCE,20,0,0),1)
assert.ok((ship(F.HEADING_X)*prev[0]+ship(F.HEADING_Z)*prev[1])<.5)
render('chart-turn',612,672,3,x,z)
assert.equal(game.act(F.PAUSE_FLIGHT,1,0,0),1)
const paused=save()
assert.deepEqual(paused,file('build/orbit.snapshot'))
assert.equal(game.act(F.ADVANCE,3600,0,0),0)
assert.deepEqual(save(),paused)
function arrive(){
  assert.equal(game.act(F.PAUSE_FLIGHT,0,0,0),1)
  assert.equal(game.act(F.ADVANCE,600,0,0),1)
  assert.equal(ship(F.UNDERWAY),0)
  assert.equal(ship(F.SHIP_X),8.243)
  assert.equal(ship(F.SHIP_Z),13.192)
  assert.equal(game.readGame(F.LOG,0,F.EVENT),F.ARRIVED)
  return save()
}
const arrival=arrive()
game.start(19,F.DRILL)
assert.equal(restore(paused),1)
const damaged=Buffer.from(paused)
damaged[28]^=32
assert.equal(restore(damaged),0)
assert.deepEqual(save(),paused)
assert.deepEqual(arrive(),arrival)
for(let i=0;i<read(F.TILES);i++){
  const x=tile(i,F.X),z=tile(i,F.Z)
  assert.equal(game.pick(x,z),i)
  assert.equal(game.act(F.SELECT,i,0,0),1)
  assert.equal(game.act(F.ADVANCE,1600,0,0),1)
  assert.equal(ship(F.UNDERWAY),0)
  assert.equal(ship(F.GOAL_ID),i)
  assert.ok(Math.hypot(ship(F.SHIP_X)-x,ship(F.SHIP_Z)-z)>tile(i,F.RADIUS)*1.3)
  if(i===0)render('chart-port',1248,800,1.95,x+3,z,.29)
}
const distant=[412350,-715820]
assert.equal(game.act(F.COURSE,...distant,0),1)
for(let n=0;n<3;n++)game.act(F.ADVANCE,3600,0,0)
assert.equal(ship(F.UNDERWAY),0)
assert.equal(ship(F.SHIP_X),distant[0]/1000)
assert.equal(ship(F.SHIP_Z),distant[1]/1000)
assert.equal(game.act(F.COURSE,-907430,180300,0),1)
assert.equal(game.act(F.ADVANCE,240,0,0),1)
render('chart-deep',612,672,2.4,ship(F.SHIP_X),ship(F.SHIP_Z),-.7)
for(let n=0;n<100;n++)assert.equal(game.act(F.COURSE,n*4000,0,0),1)
assert.equal(read(F.RECORDS),32)
assert.equal(restore(save()),1)
console.log('Free course, smooth turn, pause, C++/Wasm replay, port arrival, distant flight and log wrap OK')

// Test camera and gesture math without a browser.
const before=save()
for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
  const cam=orbitCamera()
  cam.resize(w,h)
  cam.home(0,0)
  for(let i=0;i<42;i++){
    cam.rotate(i*.5)
    cam.pan(-23,17)
    const u=w*.29,v=h*.72
    const [a,b]=cam.world(u,v)
    cam.scale(i%2===0?.37:2.81,u,v)
    const [px,py]=cam.project(a,b)
    assert.ok(Math.hypot(u-px,v-py)<1e-5)
    const count=game.draw(...cam.view,1.35,0,0,0)
    assert.ok(count>0 && count<319990 && count%3===0)
  }
}
assert.deepEqual(save(),before)
const start={button:0,clientX:21,clientY:34,pointerId:1,isPrimary:true}
assert.equal(gesture(start).click(21,34),true)
for(const overwrite of [{button:2},{button:1},{shiftKey:true},{isPrimary:false}])
  assert.equal(gesture({...start,...overwrite}).click(21,34),false)
const pan=gesture(start)
assert.equal(pan.move(39,70).dx,18)
assert.equal(pan.click(21,34),false)
const wheel=gesture(start)
wheel.cancel()
assert.equal(wheel.click(21,34),false)
assert.equal(gesture(start).click(100,300),false)
console.log('Camera round trips, pointer anchoring, and suppression of camera gestures OK')

checkChart({game,F,ship,read,save,restore,render})
checkChartUI(html,script)
