// Browser Wasm only. Initial port contracts are earned normally. After
// copying the studio master, play every branch one tactical turn at a time.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
let g=current,id,loads=0,refused=0,invalid=0,migrated=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=k=>g.readGame(F.JOB,-1,k),get=k=>g.readGame(F.STORY,id,k)
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function deny(...args){
  const before=data()
  assert.equal(g.act(...args),0,'expected refusal '+args)
  assert.deepEqual(data(),before)
  refused++
}
function readSave(d){
  new Uint8Array(g.memory.buffer,g.savePtr(),d.length).set(d)
  return g.restoreCampaign(d.length,F.GALAXY)
}
function reload(d=data(),port=read(F.PORT_OPEN)){
  g=current
  g.start(73,F.ORBIT)
  assert.equal(readSave(d),d[4],'restore v'+d[4])
  assert.deepEqual(data(),d)
  if(port)send(F.PORT,1)
  loads++
}
function corrupt(n){
  const before=data(),d=Buffer.from(before)
  const trailer=d[4]===57?40:0
  assert.equal(trailer?d.readInt32LE(d.length-44):d[4],61)
  const result=d.length-trailer-4*(1+(4+F.FLIGHT_PROGRAMS)*28+38+3*F.STORY_COUNT-3*id-2)
  assert.equal(d.readInt32LE(result),get(F.STORY_RESULT))
  d.writeInt32LE(n,result)
  const hash=d.subarray(0,-4).reduce((h,b)=>Math.imul(h^b,16777619)>>>0,2166136261)
  d.writeUInt32LE(hash,d.length-4)
  assert.equal(readSave(d),0)
  assert.deepEqual(data(),before)
  invalid++
}
function tick(){
  if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){send(F.AVOID);return}
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,1800)
}
function fly(n){
  if(read(F.PORT_OPEN))send(F.PORT,0)
  if(read(F.DOCKED)!==n)send(F.SELECT,n)
  for(let i=0;i<80&&ship(F.UNDERWAY);i++)tick()
  assert.equal(read(F.DOCKED),n)
  send(F.PORT,1)
}
const order=a=>send(F.STORY_ORDER,id,get(F.STORY_PHASE),a)
const action=a=>send(F.JOB_ORDER,a,get(F.STORY_SOURCE))
const reject=a=>deny(F.STORY_ORDER,id,get(F.STORY_PHASE),a)
function sign(story,sold=false){
  id=story
  assert.ok(g.startCampaign(id===F.STORY_ECHO?88:17,F.START_FOUNDERS))
  fly(0)
  if(sold)send(F.BUY_HULL,F.SWIFT,0)
  const token=play(g,F,id)
  assert.equal(get(F.STORY_SOURCE),token)
  order(F.STORY_START)
  if(id===F.STORY_DEBT){fly(get(F.DEBT_ARCHIVE)&255);return}
  send(F.PORT,0)
  send(F.COURSE,Math.round(job(F.JOB_X)*1000),Math.round(job(F.JOB_Z)*1000))
  for(let i=0;i<80&&get(F.STORY_PHASE)===F.STORY_SCAN;++i)tick()
  fly(6)
  order(F.STORY_LAND)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  send(F.RETURN_CREW)
  send(F.PORT,1)
}
function tower(){
  const uid=get(F.STORY_GOAL)
  assert.equal(uid>>8&255,F.TOWN)
  fly((uid&255)>>2)
  send(F.PORT,0);send(F.DESCEND);fly(1)
  assert.equal(get(F.STORY_HERE),1)
}
function buyer(){
  const uid=get(F.STORY_GOAL)
  assert.equal(uid,get(F.STORY_BRANCH_B))
  assert.notEqual(read(F.SYSTEM_ID),uid>>16)
  if(read(F.PORT_OPEN))send(F.PORT,0)
  send(F.TRANSFER,uid>>16)
  for(let i=0;i<100&&read(F.DESTINATION)>=0;++i)tick()
  fly(uid&255)
}
function until(cond){
  for(let i=0;i<200&&!cond()&&!read(F.OUTCOME);i++)
    send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
  assert.ok(cond())
}
function move(round,cell){
  until(()=>read(F.ROUND)===round&&read(F.ACTIVE)===0)
  send(F.MOVE,0,cell)
  assert.equal(g.readGame(F.UNIT,0,F.CELL),cell)
}
function close(outcome,earned){
  until(()=>read(F.OUTCOME))
  assert.equal(read(F.OUTCOME),outcome)
  reload()
  send(F.RETURN_CREW);reload()
  assert.equal(read(F.REWARDS),earned)
  assert.equal(get(F.STORY_STAGE),F.STORY_NO_STAGE)
  if(outcome!==F.VICTORY){
    assert.equal(get(F.STORY_ACTIVE),-1)
    assert.equal(get(F.STORY_PHASE),F.STORY_LOST)
    assert.equal(get(F.STORY_PAY),0)
  }
}
function pay(amount){
  const before=read(F.CREDITS),earned=read(F.REWARDS)
  const p=get(F.STORY_PHASE)
  order(F.STORY_CONTINUE)
  assert.equal(read(F.CREDITS),before+amount)
  assert.equal(read(F.REWARDS),earned+amount)
  deny(F.STORY_ORDER,id,p,F.STORY_CONTINUE)
  reload()
  assert.equal(get(F.STORY_ACTIVE),-1)
}
sign(F.STORY_ECHO)
const fork=data(),earned=read(F.REWARDS)
assert.equal(get(F.STORY_RESULT),32)
corrupt(33)
order(F.STORY_CHOOSE_A)
reject(F.STORY_LAND)
tower()
reject(F.STORY_CONTINUE)
order(F.STORY_LAND);reload()
assert.equal(get(F.STORY_STAGE),F.STORY_STAGE_AIR)
assert.equal(job(F.DATA_CELL),399)
move(1,280);move(2,399)
deny(F.JOB_ORDER,F.JOB_CONNECT,get(F.STORY_SOURCE)+1)
action(F.JOB_CONNECT)
const linked=data(),renown=job(F.JOB_RENOWN)
for(let n=0;n<3;n++){
  reload(linked,false)
  until(()=>job(F.DATA_PROGRESS)===n&&!read(F.AUTOMATIC))
  assert.equal(get(F.STORY_AIR_PERCENT),Math.floor(100*n/3))
  send(F.RETREAT,read(F.ACTIVE));reload()
  close(F.RETREATED,earned)
  assert.equal(get(F.STORY_AIR_PERCENT),Math.floor(100*n/3))
  assert.equal(get(F.STORY_RENOWN),4*n)
  assert.equal(job(F.JOB_RENOWN),renown-15+4*n)
  send(F.PORT,1);reject(F.STORY_LAND);reject(F.STORY_CONTINUE)
}
reload(linked,false)
move(3,359)
until(()=>read(F.ROUND)===4)
assert.equal(job(F.DATA_PROGRESS),1)
assert.equal(job(F.DATA_HOLDER),-1)
close(F.DEFEAT,earned)
assert.equal(get(F.STORY_AIR_PERCENT),33)
assert.equal(read(F.ROSTER_COUNT),0)
reload(linked,false)
close(F.VICTORY,earned)
assert.equal(get(F.STORY_AIR_PERCENT),100)
send(F.PORT,1);reject(F.STORY_LAND);pay(620)
corrupt(34)
reload(fork,true)
order(F.STORY_CHOOSE_B);reload()
assert.equal(get(F.STORY_STAGE),F.STORY_STAGE_TAPE)
assert.equal(get(F.STORY_GOAL),get(F.STORY_FORK_SITE))
reject(F.STORY_CONTINUE)
order(F.STORY_LAND);reload()
deny(F.JOB_ORDER,F.JOB_PICKUP,get(F.STORY_SOURCE))
move(1,514);move(2,555)
action(F.JOB_PICKUP);reload()
assert.equal(job(F.SHUTTLE_CARRIER),0)
const carried=data()
send(F.RETREAT,0)
close(F.RETREATED,earned)
assert.equal(get(F.STORY_RESULT),-7)
reload(carried,false)
action(F.JOB_CALL)
deny(F.JOB_ORDER,F.JOB_LIFTOFF,get(F.STORY_SOURCE))
move(3,512)
action(F.JOB_LIFTOFF)
close(F.VICTORY,earned)
assert.equal(get(F.STORY_RESULT),34)
buyer();pay(940)
corrupt(33)

for(const sold of [false,true]){
  sign(F.STORY_DEBT,sold)
  const income=read(F.REWARDS),shipId=g.readGame(F.HULL,-1,F.HULL_ID)
  assert.equal(get(F.STORY_STAGE),F.STORY_STAGE_PAPERS)
  assert.equal(get(F.DEBT_DEADLINE),sold?5:6)
  corrupt(41)
  reject(F.STORY_CONTINUE)
  order(F.STORY_LAND);reload()
  move(1,554);action(F.JOB_PICKUP);reload()
  assert.equal(job(F.SHUTTLE_CARRIER),-1)
  assert.equal(job(F.SHUTTLE_CRATE),437)
  assert.equal(get(F.DEBT_PROOF),0)
  deny(F.JOB_ORDER,F.JOB_CALL,get(F.STORY_SOURCE))
  move(2,437)
  deny(F.JOB_ORDER,F.JOB_PICKUP,get(F.STORY_SOURCE)+1)
  action(F.JOB_PICKUP);action(F.JOB_CALL);reload()
  const fileTaken=data()
  send(F.RETREAT,0);close(F.RETREATED,income)
  assert.equal(get(F.DEBT_BALANCE),0)
  reload(fileTaken,false)
  until(()=>read(F.OUTCOME))
  assert.equal(job(F.SHUTTLE_EXPIRED),1)
  close(F.RETREATED,income)
  assert.equal(get(F.STORY_RESULT),-8)
  for(const round of [5,6,7]){
    reload(fileTaken,false)
    move(3,473)
    until(()=>read(F.ROUND)===round&&!read(F.AUTOMATIC))
    action(F.JOB_LIFTOFF);close(F.VICTORY,income)
    const full=round<=get(F.DEBT_DEADLINE)
    assert.equal(get(F.DEBT_PROOF),full?2:1)
    assert.equal(get(F.STORY_PHASE),F.STORY_FORK)
    fly(get(F.STORY_FORK_SITE)&255)
    if(!full)reject(F.STORY_CHOOSE_A)
    order(full?F.STORY_CHOOSE_A:F.STORY_CHOOSE_B)
    fly(get(F.STORY_GOAL)&255)
    pay(full?80:320)
    assert.equal(get(F.DEBT_BALANCE),full?0:240)
    assert.equal(g.readGame(F.HULL,-1,F.HULL_ID),shipId)
    assert.equal(g.readGame(F.YARD,-1,F.YARD_SERIAL),+sold)
    if(full)corrupt(43)
  }
}
// Optional previous Wasm has studio missions and v61 leads. An earlier
// signature still allows the sale, broadcast and desk-only archive search.
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const sale of [false,true]){
    g=old;sign(F.STORY_ECHO)
    assert.equal(get(F.STORY_RESULT),3)
    reload()
    order(sale?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A)
    assert.equal(get(F.STORY_STAGE),F.STORY_NO_STAGE)
    if(sale)buyer()
    else tower()
    pay(sale?940:620)
    migrated++
  }
  g=old;sign(F.STORY_DEBT,true);reload()
  assert.equal(get(F.STORY_STAGE),F.STORY_NO_STAGE)
  order(F.STORY_CONTINUE);fly(get(F.STORY_GOAL)&255)
  order(F.STORY_CHOOSE_B);fly(get(F.STORY_GOAL)&255);pay(320)
  assert.equal(get(F.DEBT_BALANCE),240)
  assert.equal(g.readGame(F.HULL,-1,F.HULL_ID),F.SWIFT)
  migrated++
}
console.log({loads,refused,invalid,migrated})
