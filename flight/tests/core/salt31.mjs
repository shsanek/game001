import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
const dock31=runInNewContext(file('tests/view/story-play29.js','utf8')+';dock31')
let g=current,loads=0,refused=0,id,step
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const fleet=(k,i=-1)=>g.readGame(F.FLEET,i,k)
const story=(k,i=id)=>g.readGame(F.STORY,i,k)
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const deny=(...args)=>{
  const raw=data()
  assert.equal(g.act(...args),0,'expected refusal '+args)
  assert.deepEqual(data(),raw)
  refused++
}
function readSave(d){
  new Uint8Array(g.memory.buffer,g.savePtr(),d.length).set(d)
  return g.restoreCampaign(d.length,F.GALAXY)
}
function reload(d=data(),port=read(F.PORT_OPEN),same=true){
  g=current
  g.start(73,F.ORBIT)
  assert.equal(readSave(d),d[4],'restore '+step+' v'+d[4])
  if(same)assert.deepEqual(data(),d)
  if(port)send(F.PORT,1)
  ++loads
}
function tick(ticks=1800){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,ticks)
}
function dock(seed,origin=F.START_FOUNDERS){
  assert.ok(g.startCampaign(seed,origin))
  send(F.SELECT,0)
  for(let i=0;i<40&&ship(F.UNDERWAY);i++)tick()
  send(F.PORT,1)
}
const order=act=>send(F.STORY_ORDER,id,story(F.STORY_PHASE),act)
function advance(){
  if(fleet(F.FLEET_PENDING)<0)return tick()
  if(read(F.GROUND_PLANET)>=0)return send(F.AVOID)
  dock31(g,F)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  send(F.RETURN_CREW)
}
function toGoal(uid=story(F.STORY_GOAL)){
  if(read(F.PORT_OPEN))send(F.PORT)
  const n=uid&255,town=(uid>>8&255)===F.TOWN
  const sail=n=>{
    if(read(F.DOCKED)!==n)send(F.SELECT,n)
    for(let i=0;i<100&&(read(F.DOCKED)!==n||fleet(F.FLEET_PENDING)>=0);i++)advance()
    assert.equal(read(F.DOCKED),n)
  }
  if(read(F.GROUND_PLANET)>=0&&read(F.GROUND_PLANET)!==(town?n>>2:n)){sail(0);send(F.ASCEND)}
  if(read(F.GROUND_PLANET)<0)sail(town?n>>2:n)
  if(town&&read(F.GROUND_PLANET)<0)send(F.DESCEND)
  if(read(F.GROUND_PLANET)>=0)sail(town?n%4:0)
  send(F.PORT,1)
  if(uid===story(F.STORY_GOAL))assert.equal(story(F.STORY_HERE),1)
}
const phase=()=>story(F.STORY_PHASE),load=()=>story(F.STORY_SUPPLY_COUNT)
const unit=()=>read(F.ACTIVE)
const next=()=>send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,unit())
function until(actor,round){
  for(let i=0;i<80&&(!read(F.OUTCOME))&&(read(F.ROUND)!==round||unit()!==actor);i++)next()
  assert.equal(unit(),actor)
  assert.equal(read(F.ROUND),round)
}
function walk(dest){
  const who=unit()
  send(F.MOVE,who,dest)
  assert.equal(g.readGame(F.UNIT,who,F.CELL),dest)
  reload()
}
function action(a){
  assert.equal(job(F.SHUTTLE_ACTION),a)
  const source=story(F.STORY_SOURCE)
  deny(F.JOB_ORDER,a,source+1)
  send(F.JOB_ORDER,a,source)
  deny(F.JOB_ORDER,a,source)
  reload()
}
function damage(result){
  // Locate the linked v61 record by the actual receipt and day. Outer
  // tactical and naval wrappers leave the three lead words together.
  const before=data(),bytes=Buffer.from(before)
  const seq=[F.STORY_SOURCE,F.STORY_DAY,F.STORY_RESULT].map(k=>story(k))
  const offsets=[]
  for(let p=8;p<bytes.length-12;p+=4)if(seq.every((v,i)=>bytes.readInt32LE(p+4*i)===v))offsets.push(p+8)
  assert.equal(offsets.length,1)
  bytes.writeInt32LE(result,offsets[0])
  bytes.writeUInt32LE(bytes.subarray(0,-4).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261),bytes.length-4)
  assert.equal(readSave(bytes),0,'Accepted corrupt load '+result)
  assert.deepEqual(data(),before)
  refused++
}
const salt=F.STORY_SALT,clinic=F.STORY_WARDS
const cargo=(i,k)=>g.readGame(F.CARGO,i,k)
const beds=()=>story(F.CLINIC_BEDS,clinic)
const start=(seed,i)=>{
  id=i
  step='opening '+seed
  dock(seed);play(g,F,id);order(F.STORY_START)
  deny(F.STORY_ORDER,id,phase(),F.STORY_LAND)
  toGoal()
  if(id===salt){
    if(g===current)deny(F.STORY_ORDER,id,phase(),F.STORY_LAND)
    const get=k=>g.readGame(F.MARKET,64+F.CRYOSALT,k)
    send(F.BUY_CARGO,64+F.CRYOSALT,get(F.BUY_PRICE),get(F.STOCK))
  }
}
function land(stage){
  step='landing '+stage
  assert.equal(story(F.STORY_STAGE),stage)
  assert.equal(story(F.STORY_SUPPLY_EXTRA),-1)
  for(const a of [F.STORY_CONTINUE,F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C])
    deny(F.STORY_ORDER,id,phase(),a)
  deny(F.JOB_ORDER,F.JOB_LAND,story(F.STORY_SOURCE))
  reload()
  order(F.STORY_LAND)
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.notEqual(story(F.STORY_SUPPLY_EXTRA),job(F.SHUTTLE_CRATE))
  assert.ok(story(F.STORY_SUPPLY_EXTRA)>0)
  deny(F.RETURN_CREW)
  deny(F.JOB_ORDER,F.JOB_PICKUP,story(F.STORY_SOURCE))
  reload()
}
function fly(n){
  assert.equal(load(),n)
  action(F.JOB_LIFTOFF)
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(job(F.SHUTTLE_PRESENT),job(F.SHUTTLE_INSIDE))
  arrive(n)
}
function arrive(n){
  const before=read(F.REWARDS)
  reload()
  send(F.RETURN_CREW)
  deny(F.RETURN_CREW)
  reload()
  assert.equal(load(),n)
  assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
  send(F.PORT,1)
  deny(F.STORY_ORDER,id,phase(),F.STORY_LAND)
  assert.equal(read(F.REWARDS),before)
}
function settle(choice,amount,places){
  if(choice>=0)order(choice?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A)
  const before=read(F.REWARDS)
  assert.equal(story(F.STORY_PAY),amount)
  reload()
  toGoal()
  const balance=read(F.CREDITS),sales=read(F.TRADE_SALES)
  const lot=story(F.STORY_SALT_LOT),sale=id===salt?story(F.STORY_RESALE):0
  if(id===salt){
    const value=g.readGame(F.TRADE,read(F.DOCKED)+16*(1+F.CRYOSALT),F.SELL_PRICE)
    assert.equal(sale,Math.floor(value*(load()||4)/4))
    assert.equal(cargo(lot,F.SELL_PRICE),sale)
    if(load()){
      assert.equal(cargo(lot,F.CAN_SELL),0)
      deny(F.SELL_CARGO,lot,cargo(lot,F.SERIAL))
    }
  }
  order(F.STORY_CONTINUE)
  assert.equal(story(F.STORY_ACTIVE),-1)
  assert.equal(read(F.REWARDS),before+amount)
  assert.equal(read(F.CREDITS),balance+amount+sale)
  assert.equal(read(F.TRADE_SALES),sales+sale)
  if(id===salt){
    assert.equal(read(F.TRADE_LOAD),0)
    assert.equal(story(F.STORY_RESALE),sale)
  }
  assert.equal(beds(),places)
  deny(F.STORY_ORDER,id,phase(),F.STORY_CONTINUE)
  reload()
  console.log('Settlement',id,choice,load(),'reward',amount,'sale',sale,'beds',beds())
}
function loss(outcome){
  const before=read(F.REWARDS)
  assert.equal(read(F.OUTCOME),outcome)
  reload()
  send(F.RETURN_CREW)
  assert.equal(phase(),F.STORY_LOST)
  assert.equal(story(F.STORY_ACTIVE),-1)
  assert.equal(read(F.REWARDS),before)
  assert.equal(story(F.STORY_PAY),0)
  reload()
  deny(F.STORY_ORDER,id,phase(),F.STORY_CONTINUE)
}
function retreat(){
  send(F.RETREAT,unit())
  reload()
  assert.ok(g.voyageAuto())
  loss(F.RETREATED)
}
function expire(){
  const limit=job(F.JOB_DURATION)
  for(let i=0;i<500&&!read(F.OUTCOME);i++)next()
  assert.equal(read(F.ROUND),limit+1)
  assert.equal(job(F.SHUTTLE_EXPIRED),1)
  loss(F.RETREATED)
}
function auto(n){
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  arrive(n)
}
start(13,salt)
land(F.STORY_STAGE_COLD)
damage(32)
const ice=data()
until(0,1);walk(908)
until(0,2);walk(949)
action(F.JOB_PICKUP);action(F.JOB_CALL)
assert.equal(load(),2)
const half=data()
walk(908);until(0,3);walk(905);fly(2)
const fork=data()
damage(105);damage(111)
settle(0,155,2)
reload(fork,true);settle(1,260,-1)
reload(fork,true)
order(F.STORY_GIVE_UP)
const lot=story(F.STORY_SALT_LOT),cash=read(F.CREDITS),discount=cargo(lot,F.SELL_PRICE)
assert.equal(cargo(lot,F.CAN_SELL),1)
assert.ok(discount>0&&discount<cargo(lot,F.PAID_PRICE)/2)
send(F.SELL_CARGO,lot,cargo(lot,F.SERIAL))
assert.equal(read(F.CREDITS),cash+discount)
reload()
reload(ice,false);until(2,1);walk(907);until(2,2);walk(949);action(F.JOB_PICKUP);action(F.JOB_CALL)
walk(948);until(2,3);walk(1023);action(F.JOB_PICKUP)
damage(31)
assert.equal(story(F.STORY_SUPPLY_EXTRA),-1)
until(2,4);walk(983)
const ready=data()
fly(4);settle(0,310,4)
reload(ready,false)
until(2,7);fly(3);settle(1,390,-1)
reload(ready,false)
until(2,9);assert.equal(load(),2);reload()
until(2,11);fly(1)
deny(F.STORY_ORDER,id,phase(),F.STORY_CHOOSE_B)
assert.equal(story(F.STORY_PAY_B),0)
settle(0,77,1)
reload(half,false);retreat()
assert.equal(load(),1)
reload(ice,false);expire()

start(26,clinic)
land(F.STORY_STAGE_BEDS)
const village=data()
until(2,1);walk(672)
until(2,2);walk(712)
action(F.JOB_PICKUP);action(F.JOB_CALL)
const one=data()
until(2,3);walk(670);fly(1)
deny(F.STORY_ORDER,id,phase(),F.STORY_CHOOSE_B)
assert.equal(story(F.STORY_PAY_B),0)
const single=data()
settle(0,410,2)
reload(single,true)
order(F.STORY_CHOOSE_C)
assert.equal(beds(),2)
reload()
toGoal();land(F.STORY_STAGE_RESERVE)
const depot=data()
auto(2)
assert.equal(story(F.STORY_SUPPLY_VILLAGE),1)
settle(-1,640,4)
assert.equal(story(F.CLINIC_CHANGE),8)
reload(depot,false);expire()
toGoal(story(F.STORY_FORK_SITE))
assert.equal(beds(),2)
reload()
reload(one,false)
walk(671);action(F.JOB_PICKUP);damage(31)
until(2,3);walk(670);fly(2)
const both=data()
settle(1,480,2)
reload(both,true);settle(0,820,4)
reload(one,false);retreat()
reload(village,false);expire()

start(38,clinic)
land(F.STORY_STAGE_BEDS)
auto(2);order(F.STORY_CHOOSE_C);toGoal()
land(F.STORY_STAGE_RESERVE)
until(2,1);walk(554)
until(2,2);walk(555)
action(F.JOB_PICKUP);action(F.JOB_CALL)
const crate=data()
until(2,3);walk(512);fly(1)
assert.equal(story(F.STORY_SUPPLY_VILLAGE),2)
settle(-1,320,2)
reload(crate,false);retreat()
assert.equal(story(F.STORY_SUPPLY_VILLAGE),2)
toGoal(story(F.STORY_FORK_SITE))
assert.equal(beds(),4)
reload()
start(43,clinic)
land(F.STORY_STAGE_BEDS)
auto(2);order(F.STORY_CHOOSE_C);toGoal();land(F.STORY_STAGE_RESERVE)
assert.ok(g.voyageAuto())
loss(F.DEFEAT)

if(process.argv[2])for(const [i,choice] of [[salt,0],[salt,1],[clinic,0],[clinic,1],[clinic,2]]){
  g=instance(process.argv[2])
  start(i===salt?13:7,i)
  order([F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C][choice])
  assert.equal(story(F.STORY_RESULT),0)
  reload()
  assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
  if(choice===2){toGoal();order(F.STORY_CONTINUE)}
  settle(-1,(i===salt?[310,520]:[820,480,640])[choice],i===salt?-1:[4,2,4][choice])
}
console.log('Salt31 Wasm snapshots',loads,'atomic refusals',refused)
