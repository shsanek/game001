import {loadLegacy,store} from './packed.mjs'
import {renderFrame} from './render-frame.mjs'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

// Sample the actual standalone mesh. On the compact deck the first
// twelve crew contacts and the lead pirate are always in camera here.
// Each contact starts with three 12-triangle fans, body and two soles.
const page=loadLegacy(),{game:g,F,read,snapshot}=page
const view=[612,672,0,-.1,24,0]
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const log=k=>g.readGame(F.LOG,0,k),active=()=>read(F.ACTIVE)
const act=(cmd,to=0)=>assert.ok(g.act(cmd,active(),to,0))
const mesh=(game,n)=>Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),n*16))
const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function contact(game,view,actor=0,foot=0){
  const first=game.opaqueCount()+actor*108+foot*36
  const p=game.mesh()+16*first
  const [x,y]=new Float32Array(game.memory.buffer,p,2)
  const opacity=new Uint8Array(game.memory.buffer,p+15,1)[0]
  if(!foot)assert.equal(opacity,142)
  return {x:(1+x)*view[0]/2,y:(1-y)*view[1]/2,opacity}
}
function at(game,view,id,actor=0){
  const [x,y]=[F.X,F.Y].map(axis=>game.projectHex(id,axis,...view))
  assert.ok(apart(contact(game,view,actor),{x,y})<.001,'actor '+actor+' should occupy '+id)
}
function route(to){
  assert.ok(g.previewPath(active(),to))
  return Array.from({length:g.routeInfo(0,F.PATH_STEPS)},(_,i)=>g.routeInfo(i,F.PATH_CELL))
}
let peak=0,samples=0,images=0
function draw(path,t,cam=view){
  const n=g.draw(...cam,2,-1,0,0,0,t,path.length,...path)
  assert.ok(n>0&&n<319990&&n%3===0&&g.opaqueCount()<n)
  peak=Math.max(peak,n)
  samples++
  return n
}
function frame(name,path,t,ids,zoom,yaw=0){
  const mid=k=>ids.reduce((sum,id)=>sum+tile(id,k)/ids.length,0)
  const w=784,h=520
  const rise=.68+.8*mid(F.Y)
  const cam=[w,h,mid(F.X)-rise*Math.sin(yaw),mid(F.Z)-rise*Math.cos(yaw),zoom,yaw]
  const before=snapshot()
  renderFrame(g,draw(path,t,cam),w,h,'stride-'+name)
  assert.deepEqual(snapshot(),before)
  images++
}
function check(path,id,ms,actor=0){
  const before=snapshot()
  const duration=g.actionDuration(path.length,...path)
  assert.equal(Math.round(duration*1000),ms)
  const idle=mesh(g,draw(path,-1))
  const first=mesh(g,draw(path,0))
  assert.ok(!first.equals(idle))
  at(g,view,path[0],actor)
  for(let i=1;i<=path.length;i++){
    draw(path,.14+.68*i)
    at(g,view,i===path.length?id:path[i],actor)
  }
  assert.ok(mesh(g,draw(path,ms/1000)).equals(idle))
  assert.deepEqual(mesh(g,draw(path,0)),first)
  assert.deepEqual(snapshot(),before)
}
for(const [id,ms] of [[55,960],[56,1640],[43,2320],[44,3000],[82,2320]]){
  g.start(42,F.TACTICAL)
  const path=route(id)
  act(F.MOVE,id)
  assert.equal(unit(0,F.CELL),id)
  assert.equal(unit(0,F.AP),id===82?0:9-2*path.length)
  assert.equal(unit(0,F.FATIGUE),id===82?26:4*path.length)
  check(path,id,ms)
  console.log('Reef',path.concat(id).map(i=>i+1).join(' → '),ms+' ms')
  if(id===55){
    for(const [suffix,t] of [['start',0],['step',.53],['stop',.96]])
      frame('one-'+suffix,path,t,[54,55],200,.18)
  }
  if(id!==44)continue
  for(const [suffix,t] of [['start',0],['turn',1.5],['step',1.68],['stop',3.01]])
    frame('four-'+suffix,path,t,[54,44],90,.23)
  // No position jumps through either bend. One boot remains planted
  // through the middle of stance while the other clears the deck.
  let previous,foot,swings=[0,0]
  for(let i=0;i<=180;i++){
    const t=i/60
    draw(path,t)
    const p=contact(g,view)
    if(previous)assert.ok(apart(previous,p)<1.5,'discontinuous step at '+t)
    previous=p
    const a=contact(g,view,0,1),b=contact(g,view,0,2)
    if(a.opacity<100)swings[0]++
    if(b.opacity<100)swings[1]++
    if(t>=.32&&t<=.4){
      assert.equal(b.opacity,221)
      if(foot)assert.ok(apart(foot,b)<.01)
      foot=b
    }
  }
  assert.ok(swings.every(n=>n>20))
}

// A missed reaction releases the next step. A hit stops this same
// route at the intervening hex, even though the next step cost was paid.
const saved=JSON.parse(gunzipSync(readFileSync('tests/core/v6.json.gz')))
for(const hit of [false,true]){
  const bytes=Buffer.from(saved[hit?'approach-42':'approach-3'],'base64')
  new Uint8Array(g.memory.buffer,g.savePtr(),bytes.length).set(bytes)
  assert.ok(g.restore(bytes.length))
  const planned=route(21)
  assert.deepEqual(planned,[47,35])
  act(F.MOVE,21)
  const stop=hit?35:21
  assert.equal(log(F.TARGET),stop)
  assert.equal(log(F.EVENT),hit?F.INTERRUPTED:F.MOVED)
  assert.equal(g.readGame(F.ACTION,0,F.EVENT),F.REACTED)
  assert.equal(g.readGame(F.ACTION,0,F.TARGET),35)
  const path=hit?[47]:planned
  const before=snapshot()
  const duration=g.actionDuration(path.length,...path)
  assert.equal(Math.round(duration*1000),hit?2095:2660)
  for(const [t,id] of [[0,47],[.96,35],[1.75,35],[duration,stop]]){
    draw(path,t)
    at(g,view,id)
  }
  const show=(name,t)=>frame('reaction'+name,path,t,[47,21,36],107,1.35)
  if(!hit){
    show('-start',0)
    show('',1.31)
    show('-resume',2.18)
  }
  show(hit?'-halt':'-arrive',duration)
  assert.deepEqual(snapshot(),before)
}

g.start(42,F.TACTICAL)
act(F.END_TURN)
act(F.END_TURN)
const pirate=route(read(F.AUTO_DESTINATION))
assert.deepEqual(pirate,[62,74])
act(F.AUTO_STEP)
check(pirate,73,1640,12)
for(const [name,t] of [['start',0],['turn',.82],['stop',1.64]])
  frame('pirate-'+name,pirate,t,[62,73],123,-.19)

// Both active movement abilities use the same pace. In an exchange the
// two allies pass shoulder to shoulder, never occupying the same point.
assert.ok(g.startCrew(42,F.TRAINING))
while(g.readGame(F.PERSON,4,F.PERK_POINTS)<5)assert.ok(g.exercise())
for(const skill of [F.PERK_REST,F.PERK_IGNITION,F.PERK_EXCHANGE,F.PERK_RALLY,F.PERK_PASSAGE])
  assert.ok(g.act(F.LEARN_PERK,4,skill,0))
for(const [skill,to] of [[F.PERK_EXCHANGE,54],[F.PERK_PASSAGE,55]]){
  assert.ok(g.restartEncounter(42,F.REEF,0))
  while(active()!==4)act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN)
  const from=unit(4,F.CELL)
  assert.equal(g.previewPerk(4,skill,to),F.READY)
  assert.ok(g.act(F.SELECT,to,0,0))
  act(F.USE_PERK,skill)
  check([from],to,960,4)
  if(skill===F.PERK_EXCHANGE){
    draw([from],0)
    at(g,view,to,0)
    draw([from],.48)
    assert.ok(apart(contact(g,view),contact(g,view,4))>17)
    frame('exchange',[from],.48,[from,to],152,-.17)
    draw([from],.96)
    at(g,view,from,0)
  }
}
console.log('Strides: ordinary, climb, turn, planted boots, reactions, pirate, exchange, passage,',samples,'samples, peak',peak,images,'frames')

// Exercise the packed Enter and speed handlers, checking their mesh
// against the same instant requested directly from the view.
function fresh(){
  store.clear()
  const p=loadLegacy()
  p.click('training')
  return p
}
function order(p,id){p.pick(id);p.key('Enter')}
let committed
for(const rate of [1,2,4]){
  const p=fresh(),game=p.game
  for(let n=1;n<rate;n*=2)p.click('autoSpeed')
  assert.equal(p.$('autoSpeed').textContent,'×'+rate)
  order(p,44)
  if(committed)assert.deepEqual(p.snapshot(),committed)
  committed=p.snapshot()
  for(let i=0;i<=32/rate;i++){
    p.advance(1)
    if(i%4)continue
    const sent=mesh(game,p.lastDrawn())
    const expected=game.draw(...p.view(),i*.1,-1,0,0,0,i*.1*rate,4,54,55,56,43)
    assert.ok(sent.equals(mesh(game,expected)),'rate '+rate+', sample '+i)
  }
  at(game,p.view(),44)
  assert.deepEqual(p.snapshot(),committed)
}

// Finishing a turn or committing the second actor's move must neither
// cancel the first walk nor send the next actor to its destination early.
const p=fresh()
order(p,55)
p.key('Space')
order(p,54)
assert.equal(p.read(F.ACTIVE),1)
assert.equal(p.game.readGame(F.UNIT,1,F.CELL),54)
const queued=p.snapshot()
p.advance(1)
at(p.game,p.view(),54,0)
at(p.game,p.view(),53,1)
p.advance(5)
at(p.game,p.view(),53,1)
p.advance(5)
at(p.game,p.view(),55,0)
at(p.game,p.view(),53,1)
p.advance(10)
at(p.game,p.view(),54,1)
assert.deepEqual(p.snapshot(),queued)
for(const rate of [1,2,4]){
  const q=fresh(),game=q.game
  for(let n=1;n<rate;n*=2)q.click('autoSpeed')
  q.key('Space')
  q.key('Space')
  for(let i=0;game.readGame(F.LOG,0,F.EVENT)!==F.MOVED;i++){
    assert.ok(i<20)
    q.advance(1)
  }
  const state=q.snapshot()
  at(game,q.view(),62,12)
  q.advance(8/rate)
  assert.deepEqual(q.snapshot(),state)
  assert.equal(game.actionInfo(F.AIM_CELL),-1)
  q.advance(8/rate)
  assert.equal(game.actionInfo(F.AIM_CELL),-1)
  q.advance(1)
  at(game,q.view(),73,12)
  assert.equal(game.actionInfo(F.AIM_CELL),67)
  assert.deepEqual(q.snapshot(),state)
}

// At ×4 a long camera move can outlast the walk. The actor must still
// be standing at the departure hex when the camera arrives. A keyboard
// pan interrupts the glide immediately, and picking uses the live view.
for(const manual of [true,false]){
  const q=fresh(),game=q.game
  q.pick(55)
  q.key('KeyY')
  q.key('KeyY')
  assert.equal(q.$('autoSpeed').textContent,'×4')
  for(let i=0;i<20;i++)q.key('ArrowRight')
  const away=q.view()
  q.key('Enter')
  const state=q.snapshot()
  assert.deepEqual(q.view(),away)
  q.advance(3)
  assert.ok(q.view()[2]<away[2]&&q.view()[2]>-4)
  at(game,q.view(),54)
  const [x,y]=[F.X,F.Y].map(axis=>game.projectHex(55,axis,...q.view()))
  assert.equal(game.pickObject(x,y,...q.view()),55)
  if(manual)q.key('ArrowRight')
  else {
    q.advance(2)
    at(game,q.view(),54)
  }
  const held=q.view()
  q.advance(4)
  at(game,q.view(),55)
  assert.deepEqual(q.view(),held)
  assert.deepEqual(q.snapshot(),state)
}
console.log('Packed UI: player and automatic ×1, ×2, ×4, saves, queued orders, full pirate walk, pan and manual takeover OK')
