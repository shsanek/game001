import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Repeatedly cross the longitude seam, approach both poles and fly to an
// exact antipode. All framing and user gestures use the packed handlers.
const dot=(p,q)=>p.reduce((d,x,i)=>d+x*q[i],0)
let frames=0
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const {game,F,$,read,key,advance,click,paint,snapshot,view}=loadPage(w,h)
  const ship=k=>game.readGame(F.SHIP,0,k)
  const camera=i=>new Float32Array(game.memory.buffer,game.worldView()+4*i,3).slice()
  const pos=()=>[F.SHIP_X,F.SHIP_Y,F.SHIP_Z].map(ship)
  key('Digit1');advance(64);click('descend')
  // Sample the tangent frame finely even at a simulated 10 Hz refresh.
  for(let i=0;i<5&&$('flightRate').textContent!=='×4';i++)key('KeyY')
  assert.equal($('flightRate').textContent,'×4')
  const still=snapshot()
  const start=view()[4]
  const wheel=deltaY=>$('scene').onwheel({deltaY,deltaMode:0,clientX:w/2,clientY:h*.48,preventDefault(){}})
  wheel(-240);advance(9)
  assert.ok(view()[4]>start*1.5)
  for(let i=0;i<32;i++)key('ArrowRight',true)
  key('KeyQ');advance(10)
  assert.ok(dot(camera(40),pos())<0)
  assert.equal($('towns').children[0].hidden,true)
  assert.equal($('groundCompass').children[0].hidden,false)
  key('Home');advance(16)
  assert.ok(dot(camera(40),pos())>.999999)
  assert.deepEqual(still,snapshot())
  let before=camera(16)
  function tick(){
    advance(1)
    if($('boardingNotice').open)click('boardingAvoid')
    else if(ship(F.UNDERWAY)&&ship(F.PAUSED))key('Space')
    assert.ok(dot(camera(16),before)>.998,'jump in tangent basis')
    before=camera(16)
    assert.ok(dot(camera(40),pos())>.9993,'lost ship while tracking')
    frames++
  }
  function fly(q){
    assert.equal(game.act(F.COURSE,...q.map(v=>Math.round(v*1e6))),1)
    if(ship(F.PAUSED))key('Space')
    for(let i=0;i<350&&ship(F.UNDERWAY);i++){
      if(i===23)key('KeyM')
      if(i===96)key('Home')
      tick()
    }
    assert.equal(ship(F.UNDERWAY),0)
    assert.ok(dot(pos(),q)>.999999)
    assert.equal(ship(F.PAUSED),1)
  }
  fly([0,1,0])
  fly([0,-1,0])
  const a=Math.PI/24
  fly([-Math.sin(a),0,-Math.cos(a)])
  fly([Math.sin(a),0,-Math.cos(a)])
  fly([-Math.sin(a),0,-Math.cos(a)])
  for(const id of [3,0,5]){
    key('Digit'+(id+1))
    for(let i=0;i<350&&read(F.DOCKED)!==id;i++)tick()
    assert.equal(read(F.DOCKED),id)
    assert.ok(!$('towns').children[id].hidden)
    paint()
  }
}
console.log('Globe navigation:',frames,'frames, polar and antipodal flight, longitude seam, zoom and bearings OK')
