// One real target in every comparison. The only synthetic inputs are
// explicit condition fixtures in otherwise valid, bought rig records.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0
const get=(type,i,k)=>g.readGame(type,i,k),read=k=>get(F.GAME,0,k),ship=k=>get(F.SHIP,0,k)
const band=(id,k)=>get(F.FLEET,id,k),pending=()=>band(-1,F.FLEET_PENDING)
const info=k=>get(F.ENCOUNTER,0,k),job=(k,i=-1)=>get(F.JOB,i,k)
const state=()=>info(F.EN_RESULT)
const act=(...a)=>assert.equal(g.act(...a),1,'command '+a+' at '+read(F.WORLD_SEED))
const order=(code,a=0,b=0)=>assert.equal(g.navalOrder(code,a,b),1,'order '+code)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function restore(data=save(),exact=true){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4],'restore '+data[4])
  if(exact)assert.ok(save().equals(data),'changed bytes v'+data[4])
  ++loads
}
function blocked(...cmd){
  const before=save()
  assert.equal(g.act(...cmd),0,'blocked '+cmd)
  assert.deepEqual(save(),before)
}
function tick(n=3600){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,n)
}
function home(){
  act(F.SELECT,0)
  for(let n=0;n<40&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(F.DOCKED),0)
  act(F.PORT,1)
}
const cloak=F.PW_CLOAK
const field=(key,i=cloak)=>get(F.CLOAK,i,key)
const rig=(i,key)=>get(F.RIG,i,key),part=key=>rig(cloak,F.RIG_POWER+key)
const chance=()=>field(F.CLOAK_CHANCE)
function fit(choice,i=cloak){
  const id=i+F.PW_SLOTS*choice
  const bill=rig(id,F.RIG_PRICE),token=rig(id,F.RIG_TOKEN)
  const expected=field(F.CLOAK_CHANCE,id),balance=rig(id,F.RIG_BALANCE)
  assert.equal(rig(id,F.RIG_BLOCK),F.RIG_READY)
  act(F.RIG_ORDER,id,bill,token)
  assert.equal(read(F.CREDITS),balance)
  assert.equal(chance(),expected)
  blocked(F.RIG_ORDER,id,bill,token)
}
function wear(slot,hp){
  const b=save(),offset=b.length-4*(F.PW_SLOTS+1-slot)
  assert.equal(b[4],67)
  const bits=b.readUInt32LE(offset)
  b.writeUInt32LE((bits&63)|(hp*1000<<6),offset)
  let sum=2166136261
  for(const x of b.subarray(0,-4))sum=Math.imul(sum^x,16777619)>>>0
  b.writeUInt32LE(sum,b.length-4)
  restore(b)
  act(F.PORT,1)
}
function start(seed=11){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  home()
  const id=job(F.JOB_ID,F.JOB_HUNT)
  assert.equal(job(F.JOB_TARGET,F.JOB_HUNT)&255,0)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
}
const distance=()=>Math.hypot(ship(F.SHIP_X)-band(0,F.FLEET_X),ship(F.SHIP_Z)-band(0,F.FLEET_Z))
function follow(chase=true){
  act(F.PORT)
  act(F.COURSE,...[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1e3)))
  for(let i=0;i<60&&band(0,F.FLEET_VISIBLE)!==1;i++)tick()
  assert.equal(pending(),-1)
  assert.equal(band(0,F.FLEET_STATE),F.PATROLLING)
  if(chase)act(F.PURSUE,0)
}
function catchUp(){
  for(let i=0;i<40&&pending()<0;i++)tick()
  assert.equal(pending(),0)
  assert.equal(info(F.EN_OBJECTIVE),1)
  assert.equal(band(-1,F.FLEET_SITE),F.DECK)
}
function duel(defence){
  assert.equal(state(),F.NAV_LIVE)
  assert.equal(get(F.HULL,-1,F.HULL_DEFENDING),+defence)
  assert.equal(g.readNaval(0,0,F.NAV_PAUSED),1)
  assert.equal(g.readPower(0,cloak,F.PW_CLASS),part(F.PW_CLASS))
  assert.equal(g.readPower(0,cloak,F.PW_CONDITION),part(F.PW_CONDITION))
  blocked(F.INTERCEPT);blocked(F.OPEN_NAVAL);blocked(F.ARRANGE_ROLES)
  restore()
  assert.equal(state(),F.NAV_LIVE)
  blocked(F.INTERCEPT)
}
function open(){
  assert.equal(state(),F.NAV_IDLE)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.ROUND),1)
  assert.equal(read(F.SITE),F.DECK)
  assert.equal(read(F.DECK_MODEL),F.DECK_SWIFT)
  assert.equal(read(F.INFILTRATION),0)
  assert.equal(job(F.JOB_RETURNING),0)
  blocked(F.INTERCEPT);blocked(F.OPEN_NAVAL)
  restore()
}
let stock
const comparisons=[]
for(const [label,setup] of [
  ['standard',()=>{}],
  ['upgraded',()=>fit(F.RIG_III)],
  ['downgraded',()=>fit(F.RIG_I)],
  ['wear',()=>{fit(F.RIG_SWAP,F.PW_GUN_BOW);wear(cloak,75)}],
  ['weak grid',()=>{fit(F.RIG_SWAP,F.PW_GUN_BOW);wear(F.PW_BATTERY,0)}],
  ['broken',()=>{fit(F.RIG_SWAP,F.PW_GUN_BOW);wear(cloak,0)}],
  ['unpowered',()=>{fit(F.RIG_SWAP,F.PW_GUN_BOW);wear(F.PW_REACTOR,0)}],
  ['removed',()=>fit(F.RIG_REMOVE)]
]){
  start();setup()
  const percent=chance()
  follow()
  const radius=band(0,F.FLEET_DETECTION)
  assert.ok(Math.abs(radius-5.16*field(F.CLOAK_SIGNATURE))<1e-8)
  const before=distance()
  tick(40)
  assert.equal(pending(),-1)
  assert.equal(band(-1,F.FLEET_TRACK),0)
  assert.ok(distance()<before&&distance()>radius)
  assert.equal(state(),F.NAV_IDLE)
  blocked(F.INTERCEPT)
  const mid=save()
  catchUp()
  const meeting=save()
  restore(mid)
  assert.equal(band(-1,F.FLEET_TRACK),0)
  catchUp()
  assert.deepEqual(save(),meeting)
  if(label==='standard')stock=meeting
  if(label==='upgraded'||label==='standard'){
    assert.equal(state(),F.NAV_IDLE)
    assert.equal(info(F.EN_CAN_FIGHT),1)
    assert.equal(band(0,F.FLEET_STATE),F.PATROLLING)
    assert.ok(distance()<=1.45&&distance()>radius)
    restore()
    act(F.INTERCEPT)
    open()
  }else{
    assert.ok(distance()>1.45&&Math.abs(distance()-radius)<.02)
    assert.equal(band(0,F.FLEET_STATE),F.HUNTING)
    duel(true)
  }
  comparisons.push({label,percent,radius:+radius.toFixed(4),distance:+distance().toFixed(4)})
}
const [normal,better,lower,worn,grid,...lost]=comparisons
assert.ok(better.percent>normal.percent&&better.radius<normal.radius)
for(const row of [lower,worn,grid])assert.ok(row.percent>0&&row.percent<normal.percent&&row.radius>normal.radius)
for(const row of lost)assert.ok(!row.percent&&row.radius===5.16)
console.table(comparisons)
restore(stock)
act(F.OPEN_NAVAL)
duel(false)
restore(stock)
act(F.ARRANGE_ROLES)
act(F.INTERCEPT)
open()
const reward=read(F.REWARDS),id=job(F.JOB_ID)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
act(F.RETURN_CREW)
assert.equal(job(F.JOB_RETURNING),1)
assert.equal(read(F.REWARDS),reward)
home()
const due=job(F.JOB_DUE)
act(F.JOB_ORDER,F.JOB_CLAIM,id)
assert.equal(read(F.REWARDS),reward+due)
blocked(F.JOB_ORDER,F.JOB_CLAIM,id)
start(5);follow();catchUp()
const failed=save()
act(F.INTERCEPT)
duel(false)
restore(failed)
act(F.ARRANGE_ROLES)
restore()
act(F.INTERCEPT)
duel(false)
start(4);follow(false);catchUp();duel(true)
order(F.NAV_BOOST,cloak)
order(F.NAV_PRIORITY,cloak)
order(F.NAV_CLOAK,1)
order(F.NAV_ESCAPE)
order(F.NAV_PAUSE)
for(let i=0;i<180&&state()===F.NAV_LIVE;i++)assert.ok(g.navalStep(1000))
act(F.END_NAVAL,F.NAV_ESCAPED)
assert.equal(part(F.PW_CONDITION),97)
assert.ok(chance()<normal.percent)
home()
fit(F.RIG_REPAIR)
assert.equal(chance(),normal.percent)
const credits=read(F.CREDITS)
fit(F.RIG_REMOVE)
assert.equal(read(F.CREDITS),credits+240)
assert.equal(part(F.PW_CLASS),0)
assert.equal(part(F.PW_REPAIR),0)
assert.equal(rig(cloak+F.PW_SLOTS*F.RIG_REPAIR,F.RIG_BLOCK),F.RIG_SAME)
restore()
act(F.PORT,1)
fit(F.RIG_II)
assert.equal(read(F.CREDITS),credits-360)
assert.equal(chance(),normal.percent)
restore()
// A real v66 slot saved before the three power sliders were introduced.
// Keep it working even when the developer's historical builds are absent.
const fixed66=gunzipSync(file('tests/core/fixed66.bin.gz'))
restore(fixed66,false)
assert.equal(save()[4],68)
assert.equal(read(F.WORLD_SEED),4)
assert.equal(g.readNaval(0,0,F.NAV_SECONDS),.32)
assert.equal(g.readPower(0,0,F.PW_PRIORITY),F.PW_SHIELD)
assert.equal(g.readPower(0,F.PW_DRIVE,F.PW_DISTRIBUTION),-1)
duel(true)
order(F.NAV_DISTRIBUTE,F.PW_DRIVE,35)
assert.equal(g.readPower(0,F.PW_DRIVE,F.PW_DISTRIBUTION),35)
order(F.NAV_PAUSE)
assert.equal(g.navalStep(3),1)
assert.equal(g.readNaval(0,0,F.NAV_SECONDS),.34) // 17 ms of the old tick survived
restore()
if(process.argv[2]){
  const old=instance(process.argv[2])
  g=old
  start(4);follow(false);catchUp()
  const incoming=save()
  assert.equal(state(),F.NAV_IDLE)
  act(F.OPEN_NAVAL)
  const trajectory=()=>[0,1].flatMap(side=>[F.NAV_X,F.NAV_Z,F.NAV_VX,F.NAV_VZ,
    F.NAV_HEADING,F.NAV_YAW,F.NAV_SPEED,F.NAV_HULL,F.NAV_SECONDS].map(k=>g.readNaval(side,0,k)))
  order(F.NAV_PRIORITY,F.PW_SHIELD)
  order(F.NAV_PAUSE)
  assert.equal(g.navalStep(337),1)
  order(F.NAV_PAUSE,1)
  const oldDuel=save(),before=trajectory()
  assert.deepEqual(oldDuel,fixed66)
  restore(incoming,false)
  duel(true)
  restore(oldDuel,false)
  assert.deepEqual(trajectory(),before)
  duel(true)
  g=old
  // New campaigns use local patrol routes. Compare the same legacy
  // pursuit with a restore before departure and another 40 ticks later.
  start();follow()
  const pursuit=save()
  tick(40)
  const inFlight=save()
  restore(pursuit)
  tick(40)
  assert.deepEqual(save(),inFlight)
  catchUp()
  const meeting=save()
  restore(inFlight)
  catchUp()
  assert.deepEqual(save(),meeting)
  assert.equal(state(),F.NAV_IDLE)
  assert.ok(distance()<=1.45&&distance()>normal.radius)
  g=old
  start();follow();catchUp()
  act(F.INTERCEPT)
  restore()
  open()
}
console.log('Campaign docking, reformation, one settlement and pursuit continuation OK, loads',loads)
