// Feed the actual standalone module and its projected triangles to the
// existing off-screen renderer. No window, browser or test-only geometry.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
import {checkMovementUI} from './movement.mjs'
import {checkDamageScene} from './damage.mjs'
import {checkMapFrames} from './map-frames.mjs'
const html=file('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
new Script(script)
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const F=JSON.parse(script.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const read=k=>game.readGame(F.GAME,0,k)
const tile=(id,k)=>game.readGame(F.TILE,id,k)
const unit=(id,k)=>game.readGame(F.UNIT,id,k)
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
const sources=['outfit','camera','itemskills','movement','combat','gear','perks','crew','fauna','hull','intercept','debrief','stories','download','shuttle','shift26','salvage26','urban28','tactical','pirates'].map(name=>file('web/'+name+'.js','utf8'))
for(const source of sources)assert.ok(script.includes(source))
const ids=new Map([...html.matchAll(/ id="(\w+)"/g)].map(([,id])=>[id,{setAttribute(){},classList:{toggle(){}}}]))
const $=id=>ids.get(id)
const document={body:{classList:{toggle(){}}}}
const {trainingScene,automaticTurns}=new Script(sources.join('\n')+'\n;({trainingScene,automaticTurns})')
  .runInNewContext({game,F,read,$,document,note(){}})
function frame(camera,hover=-1,name,prefix='02-',seconds=1.35,age=-1){
  const before=save()
  const count=game.draw(...camera.view,seconds,hover,0,0,0,age)
  const solid=game.opaqueCount()
  assert.ok(count%3===0&&count<320000&&solid%3===0&&solid>0&&solid<count)
  const vertices=Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),count*16))
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
  }
  assert.deepEqual(save(),before)
  if(name){
    console.log(name,count,'vertices,',solid,'opaque')
    if(process.platform==='darwin'){
      const [width,height]=camera.view
      const input=Buffer.concat([word(width),word(height),word(count),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),192)])
      const result=spawnSync('./build/render',['snapshots/'+prefix+name+'.png'],{input,stdio:['pipe','inherit','inherit']})
      assert.equal(result.status,0)
    }
  }
  return vertices
}
game.start(42,F.ORBIT)
assert.equal(game.act(F.COURSE,-32000,49000,0),1)
assert.equal(game.act(F.ADVANCE,187,0,0),1)
assert.equal(game.readGame(F.SHIP,0,F.UNDERWAY),1)
for(const [w,h,paused] of [[1440,900,false],[612,672,true]]){
  if(paused)assert.equal(game.act(F.PAUSE_FLIGHT,1,0,0),1)
  const before=save()
  const field=trainingScene(w,h)
  const camera=field.camera
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.CREW_COUNT),12)
  assert.equal(read(F.UNITS),18)
  assert.equal(read(F.TILES),117)
  assert.equal($('crewTotal').textContent,12)
  assert.equal($('pirateTotal').textContent,6)
  const start=frame(camera,-1,paused?'small':'start')
  assert.ok(!frame(camera,58).equals(start))
  function position(id){
    return [game.projectHex(id,F.X,...camera.view),game.projectHex(id,F.Y,...camera.view)]
  }
  const check=(id)=>{
    const [u,v]=position(id)
    assert.equal(field.pick(u,v),id)
    const height=tile(id,F.OCCUPANT)>=0?1.12:tile(id,F.COVER)===F.HIGH_COVER?1.2:.49
    if(tile(id,F.OCCUPANT)>=0||tile(id,F.COVER)!==F.OPEN){
      assert.equal(field.pick(u,v-height*.626*camera.zoom),id)
    }
    field.select(field.pick(u,v))
    assert.equal(read(F.SELECTED),id)
    if(tile(id,F.OCCUPANT)>=0&&unit(tile(id,F.OCCUPANT),F.CONTROLLABLE)){
      assert.equal(read(F.FOCUS),tile(id,F.OCCUPANT))
    }
  }
  for(let id=0;id<117;id++)check(id)
  assert.ok(!frame(camera).equals(start))
  const selected=save()
  field.select(field.pick(-1,0))
  assert.deepEqual(save(),selected)
  field.focus(11)
  for(let i=0;i<12;i++){
    field.cycle(1)
    assert.equal(read(F.FOCUS),i)
    assert.equal(read(F.SELECTED),unit(i,F.CELL))
  }
  // Check all projected cell centres and actor heads under rotation,
  // translation and magnification, including raised and hidden cells.
  field.focus(11)
  for(let i=0;i<12;i++){
    camera.rotate(i*Math.PI/6)
    camera.scale(i%2?.54:2.27)
    for(let id=0;id<117;id++){
      const [u,v]=position(id)
      camera.pan(w*.5-u,h*.49-v)
      check(id)
    }
  }
  camera.home(0,-.1)
  field.focus(0)
  assert.ok(frame(camera).equals(start))
  if(!paused){
    camera.resize(1152,768)
    camera.home(-7.85,-.37)
    camera.scale(4.5)
    camera.rotate(.46)
    frame(camera,-1,'crew')
    camera.resize(1024,720)
    camera.home(7.53,-.52)
    camera.scale(3.9)
    camera.rotate(-.72)
    field.select(62)
    assert.equal(read(F.FOCUS),0)
    assert.equal($('object').textContent,'Пират 01')
    frame(camera,-1,'pirates')
    camera.resize(1440,900)
    camera.home(0,0)
    camera.scale(.68)
    camera.rotate(-Math.PI/6)
    field.select(45)
    frame(camera,71,'turn')
  }
  assert.equal(field.close(),1)
  assert.equal(read(F.SCENARIO),F.ORBIT)
  assert.deepEqual(save(),before)
}
console.log('TACTICAL: 12 crew, 6 pirates, 3042 cell checks, camera, hover and in-flight/paused return OK')
checkMovementUI({game,F,read,$,trainingScene,save,frame})
checkDamageScene({game,F,read,unit,tile,$,trainingScene,save,frame})

// Use the same command timer and preview code as the standalone game.
const orbit=save()
const battle=trainingScene(612,672)
const autoplay=automaticTurns(battle)
assert.ok(battle.advance(F.END_TURN))
assert.ok(battle.advance(F.END_TURN))
assert.equal(read(F.ACTIVE),12)
const before=save()
autoplay.tick(0)
assert.equal(game.routeInfo(0,F.PATH_STEPS),2)
assert.equal(game.routeInfo(0,F.PATH_AP),5)
assert.equal(read(F.AUTO_DESTINATION),73)
frame(battle.camera,-1,'approach','05-')
assert.deepEqual(save(),before)
autoplay.tick(.85)
assert.equal(unit(12,F.CELL),73)
assert.equal(unit(12,F.AP),4)
// An automatic decision cannot replace the two visible strides after
// the old 520 ms result timeout. Advance both clocks as the host does.
for(let i=0;i<17;i++){
  battle.tickEntry(.1,autoplay.rate)
  autoplay.tick(.1)
  if(i<16){
    assert.ok(battle.playing)
    assert.equal(game.actionInfo(F.AIM_CELL),-1)
  }
}
assert.ok(!battle.playing)
assert.equal(game.actionInfo(F.AIM_CELL),67)
assert.equal(game.actionInfo(F.ACTOR),12)
assert.equal(game.actionInfo(F.REASON),F.READY)
battle.camera.resize(1440,900)
battle.camera.home(0,.95)
battle.camera.scale(1.38)
frame(battle.camera,-1,'aim','05-')
autoplay.tick(.8)
assert.equal(game.readGame(F.ACTION,0,F.ACTOR),12)
assert.equal(game.readGame(F.ACTION,0,F.AIM_CELL),67)
assert.equal(unit(12,F.AP),0)
assert.equal(battle.close(),1)
assert.deepEqual(save(),orbit)
console.log('Pirate scene: 612px route, 1440px action, prices, preview and save purity OK')
checkMapFrames({game,F,read,tile,frame,save,trainingScene})

import {checkPortraits} from './portrait-frames.mjs'
checkPortraits({game,save,shaders,word})

import {checkDebriefFrames} from './debrief-frames.mjs'
checkDebriefFrames({game,F,read,tile,frame,save,camera:battle.camera})
