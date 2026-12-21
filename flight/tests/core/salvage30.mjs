import {signedJob31,starts31} from '../view/demand31.mjs'
// Browser Wasm only. Pass older game.wasm files to replay signed wrecks,
// unfinished turns after the final kill, and already redeemed receipts.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0,refusals=0
const read=k=>g.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE),outcome=()=>read(F.OUTCOME)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k),parts=k=>[0,1,2].map(i=>job(k,i))
const cells=()=>parts(F.SALVAGE_CELL),prices=()=>parts(F.SALVAGE_PRICE),hold=(i=0)=>job(F.SALVAGE_HOLD,i)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),pilot=(i,k)=>g.readGame(F.PERSON,i,k)
const tile=(p,k)=>g.readGame(F.TILE,p,k),log=k=>g.readGame(F.LOG,0,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(...args)=>assert.equal(g.act(...args),1,'order '+args+' at revision '+read(F.REVISION))
const order=(action,i=0)=>act(F.JOB_ORDER,action,job(F.JOB_ID),i)
function deny(...args){
  const before=snapshot()
  assert.equal(g.act(...args),0,'unexpected acceptance '+args)
  assert.deepEqual(snapshot(),before)
  ++refusals
}
function reload(bytes=snapshot(),migrating=false){
  g=current
  g.start(47,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  if(!migrating)assert.deepEqual(snapshot(),bytes)
  ++loads
}
function dock(seed){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  act(F.SELECT,0)
  for(let n=0;n<20&&g.readGame(F.SHIP,0,F.UNDERWAY);n++)act(F.ADVANCE,3600)
  act(F.PORT,1)
}
function sign(){
  const id=job(F.JOB_ID,F.JOB_SALVAGE),before=read(F.CREDITS)
  assert.ok(id>0)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(read(F.CREDITS),before+job(F.JOB_ADVANCE))
  return id
}
function land(seed){
  dock(seed)
  const id=g===current?signedJob31(g,F,F.JOB_SALVAGE):sign()
  order(F.JOB_LAND)
  return id
}
function until(test){
  for(let n=0;n<160&&!test()&&!outcome();n++)act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
  assert.ok(test(),'unreachable after '+read(F.REVISION))
}
const turn=(round,i)=>until(()=>read(F.ROUND)===round&&active()===i)
const move=(r,i,to)=>{turn(r,i);act(F.MOVE,i,to);assert.equal(unit(i,F.CELL),to)}
const fire=(r,i,p,n=1)=>{turn(r,i);while(n--)act(F.ATTACK,i,p)}
function checkSweep(){
  assert.equal(outcome(),F.VICTORY)
  assert.equal(active(),-1)
  assert.equal(job(F.SALVAGE_SWEEP),1)
  assert.equal(job(F.SALVAGE_ACTION),F.JOB_NONE)
  assert.equal(hold(),7)
  assert.equal(hold(1),0)
  assert.deepEqual(cells(),[-1,-1,-1])
  assert.deepEqual(parts(F.SALVAGE_CARRIER),[-1,-1,-1])
  assert.deepEqual([0,1,2].map(i=>pilot(i,F.VICTORIES)),[1,1,1])
}
function settle(fit=false,legacy=false){
  checkSweep()
  reload()
  checkSweep()
  const id=job(F.JOB_ID),due=job(F.JOB_DUE),value=prices()
  assert.equal(value.reduce((a,b)=>a+b),legacy?1180:1580)
  for(const cmd of [F.JOB_STRIP,F.JOB_STOW,F.JOB_DEPART,F.JOB_SCRAP_SELL])deny(F.JOB_ORDER,cmd,id)
  act(F.RETURN_CREW)
  deny(F.RETURN_CREW)
  assert.equal(job(F.JOB_EVENT,0),F.JOB_SALVAGED)
  assert.equal(hold(),7)
  assert.equal(hold(1),0)
  assert.deepEqual(prices(),value)
  const before=read(F.CREDITS),sales=read(F.SALES),rewards=read(F.REWARDS),seats=read(F.ROSTER_LIMIT)
  let money=0,mask=7
  for(const i of [1,0,2]){
    reload()
    act(F.PORT,1)
    deny(F.JOB_ORDER,F.JOB_CLAIM,id)
    if(fit&&i===0)deny(F.JOB_ORDER,F.JOB_SCRAP_FIT,id,0) // pump already installed
    const install=fit&&i!==0
    order(install?F.JOB_SCRAP_FIT:F.JOB_SCRAP_SELL,i)
    if(install)assert.equal(g.readGame(F.HULL,i===2?F.QUARTERS:F.INFIRMARY,F.MODULE_INSTALLED),1)
    else money+=value[i]
    mask&=~(1<<i)
    assert.equal(hold(),mask)
    assert.equal(read(F.CREDITS),before+money)
    assert.equal(read(F.SALES),sales+money)
    reload()
    act(F.PORT,1)
    for(const cmd of [F.JOB_SCRAP_SELL,F.JOB_SCRAP_FIT])deny(F.JOB_ORDER,cmd,id,i)
  }
  assert.equal(read(F.ROSTER_LIMIT),seats+(fit?4:0))
  order(F.JOB_CLAIM)
  assert.equal(read(F.REWARDS),rewards+due)
  assert.equal(read(F.CREDITS),before+money+due)
  assert.equal(job(F.JOB_ID),-1)
  reload()
  act(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  deny(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,1)
  if(!legacy)assert.equal(g.readGame(F.STORY,F.STORY_DEBT,F.STORY_SOURCE),id)
}
// Same crew and shots, changing what is on the floor, carried or stowed.
// Enemy pump in the rival launch. The shooter never returns to our hatch.
function fight46(med='floor'){
  land(46)
  if(med!=='floor'){move(1,0,709);order(F.JOB_STRIP)}
  fire(2,2,516,2)
  if(med==='stow'){move(2,0,628);order(F.JOB_STOW)}
  if(med==='carry')move(2,0,669) // back around the screen, still carrying
  fire(3,2,516,2)
  fire(4,2,516,2)
  const carry=med==='carry'
  turn(carry?8:6,1)
  assert.equal(hold(1),2)
  assert.equal(hold(),med==='stow'?1:0)
  assert.equal(job(F.SALVAGE_CARRIER,0),carry?0:-1)
  assert.equal(outcome(),F.ONGOING)
  const before=snapshot()
  act(F.ATTACK,1,carry?588:550)
  assert.equal(log(F.EVENT),F.ATTACKED)
  return before
}
for(const state of ['floor','carry','stow']){
  fight46(state)
  settle(state==='stow')
}
// Kill the last carrier. Two other parts have already gone aboard the
// rival launch. There is no separate move, pickup, stow or departure.
land(34)
move(1,2,592);move(1,1,591);move(1,0,631)
move(2,2,596);move(2,1,595);move(2,0,635)
fire(7,2,672,2);fire(7,1,672);fire(8,2,443,2);fire(9,2,559)
assert.equal(hold(1),6)
assert.equal(job(F.SALVAGE_CARRIER,0),12)
reload()
act(F.ATTACK,2,559)
settle()
// Even when the active participant is the last carrier himself, a
// fatal reaction ends the mission in that AUTO_STEP, before another turn.
land(80)
move(1,2,553);move(1,1,591);move(1,0,631)
move(2,2,557);move(2,1,595);move(2,0,474)
fire(6,2,560);move(6,1,599);fire(6,0,512,2)
move(7,1,442);fire(7,0,512,2)
until(()=>active()===12)
assert.equal(job(F.SALVAGE_CARRIER,2),12)
reload()
act(F.AUTO_STEP,12)
assert.equal(log(F.EVENT),F.INTERRUPTED)
assert.equal(log(F.ACTOR),12)
settle()
// The last legal round still belongs to the player. A kill then must
// win before an automatic advance can turn the result into expiry.
land(126)
move(1,2,553);move(1,1,591);move(1,0,631)
move(2,2,557);move(2,1,595);move(2,0,474)
fire(6,2,482,2);fire(7,2,480,2);fire(9,1,518)
for(const r of [10,11,12])fire(r,1,558)
assert.equal(read(F.ROUND),12)
assert.equal(job(F.SALVAGE_EXPIRED),0)
settle()
// A carrier killed before the deck is clear drops the part where hit.
land(0)
move(1,1,668);move(1,2,709);move(1,0,708)
move(2,1,672);move(2,2,713);move(2,0,750)
fire(6,1,711)
assert.equal(outcome(),F.ONGOING)
assert.equal(job(F.SALVAGE_DROPPED,0),1)
reload()
move(6,1,711)
assert.equal(job(F.SALVAGE_PART),0)
order(F.JOB_STRIP)
assert.equal(job(F.SALVAGE_CARRIER,0),1)
assert.equal(job(F.SALVAGE_DROPPED,0),0)
reload()
// The drum stuns without killing. A nearby fighter can intercept the
// cargo immediately. An empty hand, sight and actual contact are required.
land(1)
move(1,2,554);move(1,0,514);move(2,2,558);move(2,0,557)
turn(6,2)
assert.equal(job(F.SALVAGE_CARRIER,0),13)
deny(F.JOB_ORDER,F.JOB_STRIP,job(F.JOB_ID))
const hp=unit(13,F.HP)
act(F.ATTACK,2,480)
assert.equal(unit(13,F.HP),hp)
assert.equal(unit(13,F.STUN_TURNS),1)
assert.equal(outcome(),F.ONGOING)
reload()
assert.equal(job(F.SALVAGE_INTERCEPT),1)
assert.equal(job(F.SALVAGE_PART),0)
order(F.JOB_STRIP)
assert.equal(job(F.SALVAGE_CARRIER,0),2)
assert.equal(job(F.SALVAGE_INTERCEPT),0)
deny(F.JOB_ORDER,F.JOB_STRIP,job(F.JOB_ID))
reload()
// The last rival is still alive after a drum blast. Stunning him
// neither wins the ship nor postpones its deadline.
land(40)
move(1,1,668);move(1,2,669);move(1,0,708)
move(2,1,748);move(2,2,673);move(2,0,711)
fire(6,2,561,2);fire(11,1,711)
assert.equal(unit(12,F.HP),0)
assert.equal(tile(751,F.PROP_KIND),F.PULSE_DRUM)
fire(11,2,751)
assert.equal(unit(13,F.STUN_TURNS),1)
assert.ok(unit(13,F.HP)>0)
reload()
assert.equal(outcome(),F.ONGOING)
assert.equal(job(F.SALVAGE_SWEEP),0)
until(outcome)
assert.equal(outcome(),F.RETREATED)
assert.equal(job(F.SALVAGE_EXPIRED),1)
reload();act(F.RETURN_CREW)
assert.equal(hold(),0)
// The opening melee attack during talks must survive validation as
// contact, despite no movement reactions before the strike.
dock(40)
act(F.BUY_CARGO,F.SUPPLY_COUNT+F.MOD_CORE)
act(F.FIT_CARGO,0,F.MODULE,g.readGame(F.CARGO,0,F.SERIAL))
signedJob31(g,F,F.JOB_SALVAGE,F.START_FOUNDERS,true);order(F.JOB_LAND)
move(1,0,668);turn(11,0)
act(F.ATTACK_SKILL,0,669,F.CORE_LOCK)
reload()
assert.equal(job(F.SALVAGE_INTERCEPT),1)
order(F.JOB_STRIP)
reload()
// The other side is still at work. A shortcut and a free action at
// zero AP can win the race for the expensive pump, at the price of a feud.
land(25)
assert.equal(job(F.SALVAGE_PRIORITY),1)
assert.equal(prices()[1],650)
move(1,0,512);act(F.USE_PIPE,0,558);move(1,0,597)
assert.equal(unit(0,F.AP),0)
assert.equal(read(F.REMAINING_ACTION),F.JOB_STRIP)
order(F.JOB_STRIP)
assert.equal(job(F.SALVAGE_PACT),-2)
reload()
act(F.RETREAT,0)
until(outcome)
assert.notEqual(outcome(),F.VICTORY)
assert.equal(job(F.SALVAGE_SWEEP),0)
act(F.RETURN_CREW)
assert.equal(hold(),0)
reload()
land(3)
fire(1,2,360)
until(outcome)
assert.equal(outcome(),F.DEFEAT)
assert.equal(job(F.SALVAGE_SWEEP),0)
reload();act(F.RETURN_CREW)
assert.equal(hold(),0)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
reload()
// Peaceful pact and an early flight without a pact. The pump remains
// with its owner in both cases. The premium is tied to this commission.
for(const pact of [true,false]){
  const id=land(1)
  assert.equal(job(F.SALVAGE_PRIORITY),0)
  assert.equal(job(F.SALVAGE_RACE),4)
  if(pact)order(F.JOB_SPLIT)
  move(1,2,514);order(F.JOB_STRIP)
  move(2,2,512);order(F.JOB_STOW)
  assert.equal(hold(1),2)
  assert.equal(read(F.ATTEMPTS),0)
  order(F.JOB_DEPART)
  assert.equal(outcome(),F.VICTORY)
  assert.equal(job(F.SALVAGE_SWEEP),0)
  assert.equal(hold(),1)
  reload();act(F.RETURN_CREW)
  assert.equal(job(F.SALVAGE_RELATION),+pact)
  act(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,1)
  const before=read(F.CREDITS)
  order(F.JOB_SCRAP_SELL,0)
  assert.equal(read(F.CREDITS),before+590)
  order(F.JOB_CLAIM)
  reload()
}
// Compare sockets relative to the engine-room post, so rotating or
// translating the whole hull alone cannot satisfy the variation check.
const variants=[new Set(),new Set(),new Set()],counts=[0,0,0],zones=[F.BAY_SICKBAY,F.BAY_DRIVE,F.BAY_CORE]
let chased=0
for(const seed of starts31(g,F,F.JOB_SALVAGE,dock,60)){
  const priority=job(F.SALVAGE_PRIORITY,F.JOB_SALVAGE),race=job(F.SALVAGE_RACE,F.JOB_SALVAGE)
  assert.ok(priority>=0&&priority<3&&race>=3&&race<=5)
  counts[priority]++
  sign();order(F.JOB_LAND)
  assert.equal(job(F.SALVAGE_PRIORITY),priority)
  assert.equal(job(F.SALVAGE_RACE),race)
  assert.deepEqual(prices(),[190,250,740].map((x,i)=>x+(priority===i?400:0)))
  const targets=cells(),width=read(F.COLUMNS)
  assert.equal(new Set(targets).size,3)
  for(const [i,p] of targets.entries()){
    assert.equal(tile(p,F.DISTRICT_ZONE),zones[i])
    assert.equal(tile(p,F.COVER),F.OPEN)
    assert.equal(tile(p,F.PIPE_END),-1)
    assert.equal(tile(p,F.PROP_KIND),F.PROP_NONE)
    variants[i].add([p%width,Math.abs(Math.floor(p/width)-Math.floor(job(F.SALVAGE_PAD)/width))].join(','))
  }
  reload()
  until(()=>read(F.ROUND)===race)
  assert.equal(job(F.SALVAGE_CARRIER,priority),-1)
  assert.equal(job(F.SALVAGE_CELL,priority),targets[priority])
  until(()=>read(F.ROUND)===10||job(F.SALVAGE_CELL,priority)<0||job(F.SALVAGE_CARRIER,priority)>=12)
  if(read(F.ROUND)<10)chased++
  assert.equal(read(F.ATTEMPTS),0)
  reload()
}
assert.ok(counts.every(n=>n>8)&&variants.every(v=>v.size>=5)&&chased>=50)
console.log({counts,positions:variants.map(v=>v.size),chased})
for(const file of process.argv.slice(2)){
  const old=instance(file)
  g=old
  dock(1);const id=sign()
  const signed=snapshot()
  order(F.JOB_LAND);const initial=snapshot()
  order(F.JOB_SPLIT);move(1,2,514);order(F.JOB_STRIP)
  const carrying=snapshot()
  move(2,2,512);order(F.JOB_STOW);order(F.JOB_DEPART)
  const flew=snapshot()
  act(F.RETURN_CREW);act(F.PORT,1)
  order(F.JOB_SCRAP_SELL,0)
  const redeemed=snapshot()
  reload(signed)
  assert.equal(job(F.SALVAGE_PRIORITY),-1)
  act(F.PORT,1);order(F.JOB_LAND)
  assert.deepEqual(snapshot(),initial)
  reload(carrying)
  assert.equal(job(F.SALVAGE_CARRIER,0),2)
  reload(flew)
  assert.equal(hold(),1)
  assert.equal(job(F.SALVAGE_SWEEP),0)
  reload(redeemed)
  act(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,0)
  order(F.JOB_CLAIM)
  reload()
  // Passing a coworker changes the cost of reaching the rival hatch.
  // Keep the original pad and accept the old journal of a pump stowed there.
  g=old
  land(28)
  const deck=snapshot()
  assert.equal(job(F.SALVAGE_PAD,1),639)
  assert.equal(g.voyageAuto(),1)
  assert.equal(outcome(),F.VICTORY)
  assert.equal(hold(1),2)
  const complete=snapshot()
  reload(deck)
  assert.equal(job(F.SALVAGE_PAD,1),639)
  reload(complete)
  assert.equal(job(F.SALVAGE_PAD,1),639)
  assert.equal(outcome(),F.VICTORY)
  assert.equal(hold(1),2)
  assert.equal(hold(),1)
  // Older saves recorded zero adjacent attackers on the first direct
  // melee attack during talks. Import the original attack, not a reroll.
  g=old
  land(1)
  move(1,0,554);move(2,0,518);fire(3,0,517)
  const hp=unit(13,F.HP)
  reload(snapshot(),true)
  assert.equal(unit(13,F.HP),hp)
  assert.equal(log(F.EVENT),F.ATTACKED)
  reload()
  g=old
  const before=fight46()
  assert.equal(outcome(),F.ONGOING)
  assert.equal(hold(1),2)
  const stranded=snapshot()
  act(F.PLAN_ORDER,active(),F.MOVE,0)
  const planned=snapshot()
  reload(before)
  act(F.ATTACK,1,550)
  checkSweep()
  const result=snapshot()
  for(const bytes of [stranded,planned]){
    reload(bytes,true)
    assert.deepEqual(snapshot(),result)
    settle(false,true)
  }
  console.log('Imported signed order, live carrier, flight, receipt, final hit and unfinished old battle from',file)
}
console.log('Salvage30: manual victories, interception, extraction, defeat, retreat, payment, fittings, no duplicate awards',{loads,refusals})
