// These command transcripts reference the original 13 × 9 cell numbers.
import {loadLegacy as loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Real event handlers, renderer entry point and simulation snapshots. Only
// the buttons, timers, storage and final GPU upload use test stand-ins.
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const {game,F,$,read,key,click,pick,advance,snapshot}=loadPage(w,h)
  const camera=()=>new Float32Array(game.memory.buffer,game.worldView(),8)
  const x=()=>camera()[4]
  const enter=()=>{
    click('chooseMap')
    $('shipSites').children[0].onclick()
    click('beginMap')
    assert.ok(x()>12)
  }
  click('training')
  assert.ok(x()>12)
  const before=snapshot()
  advance(6)
  assert.ok(x()>11)
  advance(22)
  assert.equal(x(),0)
  assert.deepEqual(snapshot(),before)
  const zoom=camera()[7]
  enter()
  const ship=snapshot()
  assert.equal(read(F.REVISION),0)
  // Already saved at revision zero. Resume never replays the shot.
  click('resume')
  click('training')
  assert.equal(x(),0)
  assert.deepEqual(snapshot(),ship)
  const restored=loadPage(w,h)
  restored.click('training')
  assert.deepEqual(restored.snapshot(),ship)
  assert.equal(new Float32Array(restored.game.memory.buffer,restored.game.worldView(),8)[4],0)
  enter()
  pick(62)
  assert.equal(x(),0)
  enter()
  key('Space')
  advance(1)
  assert.equal(read(F.ACTIVE),1)
  assert.equal(x(),0)
  enter()
  $('scene').onwheel({clientX:w*.5,clientY:h*.4875,deltaY:-96,preventDefault(){}})
  advance(1)
  assert.ok(camera()[7]>zoom)
  assert.equal(x(),0)
  enter()
  click('results')
  advance(1)
  assert.equal(x(),0)
  click('chooseMap')
  $('landSites').children[0].onclick()
  click('beginMap')
  assert.ok(x()<0)
  advance(31)
  assert.equal(x(),0)
  store.clear()
  const quiet=loadPage(w,h,true)
  quiet.click('training')
  assert.equal(new Float32Array(quiet.game.memory.buffer,quiet.game.worldView(),8)[4],0)
  assert.deepEqual(quiet.snapshot(),before)
}

// Sweep through the shot, then sample the common detail switch on each
// field. Replaying a frame cannot consume randomness or move an occupant.
store.clear()
const {game,F,snapshot}=loadPage()
const decks=[[F.REEF,0],[F.DECK,0],[F.DECK,1]]
const sites=[...decks,...[0,1,3,4,5,7].map(i=>[F.SURFACE,i]),...[4,5,6,7].map(i=>[F.ASTEROID,i])]
let peak=0,frames=0
function draw(w,h,x,z,zoom,yaw,t=0){
  const n=game.draw(w,h,x,z,zoom,yaw,2.4,-1,0,0,t)
  assert.ok(n>0&&n<319990&&n%3===0&&game.opaqueCount()<=n,`${n} vertices at ${w}x${h} ${zoom}`)
  peak=Math.max(peak,n)
  frames++
  return n
}
for(const [site,id] of sites){
  assert.ok(game.startEncounter(42,site,id))
  const before=snapshot()
  const mesh=t=>Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),draw(612,672,0,-.1,24,0,t)*16))
  const idle=mesh(0)
  const board=mesh(.48)
  if(site===F.REEF||site===F.DECK){
    assert.ok(!board.equals(idle))
    for(let i=1;i<=75;i++)draw(1440,900,11-i*.14,0,104-i*.89,-1.3+i*.017,i/30)
    assert.deepEqual(mesh(2.48),idle)
  }else{
    assert.ok(!board.equals(idle))
    assert.deepEqual(mesh(2.84),idle)
  }
  for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
    for(let i=0;i<8;i++){
      draw(w,h,0,-.1,76,i*Math.PI/4)
      draw(w,h,0,-.1,76.1,i*Math.PI/4)
    }
  }
  assert.deepEqual(mesh(.48),board)
  assert.deepEqual(snapshot(),before)
}
console.log('Boarding: skip, resume, reduced motion, deterministic geometry,',frames,'frames, peak',peak)
