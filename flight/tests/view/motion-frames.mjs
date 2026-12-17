import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {loadPage,store} from './packed.mjs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const script=file('dist/index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1]
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=\x60([\s\S]+?)\x60/)[1],
  script.match(/const skyShader=\x60([\s\S]+?)\x60/)[1],
  ...script.match(/const main=program\(\s*\x60([\s\S]+?)\x60,\s*\x60([\s\S]+?)\x60\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
function frame(page,name,view=page.view(),age){
  if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
  const {game,F,read,snapshot}=page
  const [w,h]=view
  assert.ok(read(F.TILES)>0)
  const before=snapshot()
  if(age==null)page.paint()
  const count=age==null?page.lastDrawn():game.draw(...view,2+age,-1,0,0,0,age),solid=game.opaqueCount()
  assert.ok(count%3===0&&count<319990&&solid%3===0&&solid>0&&solid<=count)
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),count*16)
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
  }
  assert.deepEqual(snapshot(),before)
  console.log('motion-'+name,count,'vertices')
  if(process.platform==='darwin'){
    const blocks=[word(w),word(h),word(count),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),192)]
    const result=spawnSync('./build/render',['snapshots/motion-'+name+'.png'],
      {input:Buffer.concat(blocks),stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const page=loadPage(w,h)
  const {click,$,advance}=page
  click('training')
  const suffix=w===612?'-small':''
  advance(4)
  frame(page,'landing'+suffix)
  advance(11)
  frame(page,'ramp'+suffix)
  advance(5)
  frame(page,'company'+suffix)
  click('chooseMap')
  $('beltSites').children[0].onclick()
  click('beginMap')
  advance(3)
  frame(page,'asteroid'+suffix)
  advance(13)
  frame(page,'vacuum'+suffix)
}
// The campaign crew has only three suits. Verify replaying an untouched
// battle after leaving the map does not start a second landing.
store.clear()
const trip=loadPage()
trip.key('KeyG')
trip.key('Digit2')
trip.click('transfer')
trip.advance(90)
trip.key('Digit2')
trip.advance(60)
trip.key('Space')
trip.advance(60)
trip.click('boardingStart')
assert.equal(trip.read(trip.F.CREW_COUNT),3)
trip.advance(17)
frame(trip,'voyage')
const fresh=trip.snapshot()
trip.click('resume')
trip.click('ongoing')
assert.deepEqual(fresh,trip.snapshot())
assert.ok(Math.abs(trip.view()[2]-new Float32Array(trip.game.memory.buffer,trip.game.worldView(),8)[4])<.001)

// Sample the AI via the real handlers, without a test-only camera.
store.clear()
const auto=loadPage()
auto.click('training')
for(let i=0;i<800;i++){
  if(!auto.read(auto.F.AUTOMATIC))auto.key('Space')
  auto.advance(1)
  if(!auto.read(auto.F.ATTEMPTS))continue
  auto.advance(5)
  frame(auto,'pirate')
  break
}
assert.ok(auto.read(auto.F.ATTEMPTS))

// Close views of journal events from the original replay fixtures.
const saved=JSON.parse(gunzipSync(file('tests/core/v6.json.gz')))
const p=loadPage()
const {game:g,read,F}=p
const cmd=(type,id=0)=>assert.ok(g.act(type,read(F.ACTIVE),id,0))
function load(name){
  const bytes=Buffer.from(saved[name],'base64')
  new Uint8Array(g.memory.buffer,g.savePtr(),bytes.length).set(bytes)
  assert.ok(g.restore(bytes.length))
}
function action(name,age,yaw=.22,near=7){
  const axis=k=>[F.FROM_CELL,F.TARGET].reduce((sum,key)=>sum+
    g.readGame(F.TILE,g.readGame(F.ACTION,0,key),k)/2,0)
  const x=axis(F.X),z=axis(F.Z)
  const w=612,h=672
  frame(p,name,[w,h,x-.82*Math.sin(yaw),z-.82*Math.cos(yaw),Math.min(w/near,122),yaw],age)
}
load('contact-4')
cmd(F.ATTACK,36)
action('wind',.179,.26,4.4)
action('contact',.335,.26,4.4)
action('impact',.471,.26,4.4)
load('reaction-0')
cmd(F.MOVE,47)
action('reaction',.343,-.37,5.6)
load('approach-42')
cmd(F.ATTACK,63)
action('pulse',.411,.08,8.5)
action('miss',.594,.08,8.5)
g.start(42,F.TACTICAL)
cmd(F.MOVE,56)
cmd(F.ATTACK,62)
action('cover',.53,.39,6.6)
g.start(2,F.TACTICAL)
cmd(F.MOVE,56)
cmd(F.ATTACK,62)
assert.equal(g.readGame(F.ACTION,0,F.EVENT),F.SCATTERED)
action('scatter',.61,0,15)
g.start(42,F.TACTICAL)
cmd(F.EQUIP,F.BACKUP)
cmd(F.END_TURN)
while(read(F.ACTIVE)!==0)cmd(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN)
cmd(F.ATTACK,g.readGame(F.UNIT,14,F.CELL))
action('charge',.347,-.39,13.93)
action('focus',.553,-.39,13.93)
action('focused-loss',.735,-.39,13.93)
