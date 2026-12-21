import {signedJob31} from '../view/demand31.mjs'
import {surfaceLeg30} from '../view/landing30.mjs'
// Browser Wasm only. Optional arguments are the previous campaign and
// the pre-pressure build, to exercise both generations of real saves.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
let g=current,loads=0,refused=0,imports=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const story=(k,i=F.STORY_ECHO)=>g.readGame(F.STORY,i,k)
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
  assert.equal(readSave(d),d[4],'restore v'+d[4])
  if(same)assert.deepEqual(data(),d)
  if(port)send(F.PORT,1)
  ++loads
}
function damage(index,value){
  const valid=data(),d=Buffer.from(valid)
  assert.equal(d[4],61)
  const training=(4+F.FLIGHT_PROGRAMS)*28
  const p=d.length-4*(1+training+38+3*F.STORY_COUNT-index)
  d.writeInt32LE(value,p)
  const hash=d.subarray(0,-4).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261)
  d.writeUInt32LE(hash,d.length-4)
  assert.equal(readSave(d),0)
  assert.deepEqual(data(),valid)
}
function tick(ticks=1800){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,ticks)
}
function dock(seed=5,origin=F.START_FOUNDERS){
  assert.ok(g.startCampaign(seed,origin))
  send(F.SELECT,0)
  for(let i=0;i<40&&ship(F.UNDERWAY);i++)tick()
  send(F.PORT,1)
}
const ids=Array.from({length:F.STORY_COUNT},(_,i)=>i)
const offered=()=>ids.filter(id=>story(F.STORY_OFFERED,id)===1)
const order=(id,act)=>send(F.STORY_ORDER,id,story(F.STORY_PHASE,id),act)
for(const id of ids){
  dock([11,13,88,4,7,17][id])
  assert.deepEqual(offered(),[])
  for(const other of ids)deny(F.STORY_ORDER,other,F.STORY_NEW,F.STORY_START)
  const signature=play(g,F,id)
  assert.equal(story(F.STORY_SOURCE,id),signature)
  assert.equal(story(F.STORY_DAY,id),read(F.WORLD_DAY))
  assert.deepEqual(offered(),[id])
  reload()
  deny(F.JOB_ORDER,F.JOB_CLAIM,signature)
  const paid=read(F.REWARDS)
  order(id,F.STORY_GIVE_UP)
  assert.deepEqual(offered(),[])
  assert.equal(story(F.STORY_PHASE,id),F.STORY_CANCELLED)
  assert.equal(read(F.REWARDS),paid)
  reload()
  deny(F.STORY_ORDER,id,F.STORY_NEW,F.STORY_START)
}
// A loaded signed contract cannot become a discovery on a cancelled
// settlement. Even the completed field objective is insufficient.
dock()
const first=signedJob31(g,F,F.JOB_DOWNLOAD)
surfaceLeg30(g,F)
send(F.JOB_ORDER,F.JOB_LAND,first)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
send(F.RETURN_CREW)
surfaceLeg30(g,F,true)
send(F.PORT,1)
assert.equal(story(F.STORY_TRACE,-1),F.STORY_ECHO)
assert.deepEqual(offered(),[])
const before=data()
send(F.JOB_ORDER,F.JOB_CANCEL,first)
reload()
assert.deepEqual(offered(),[])
reload(before,true)
send(F.JOB_ORDER,F.JOB_CLAIM,first)
reload()
const offer=data()
damage(6,0)
damage(7,read(F.WORLD_DAY)+1)
damage(8,3)
// Remove the original receipt from the rolling event log. No subsequent
// copy can replace the first issuer or the first commission number.
// Today's dispatch offers the second studio order on day four in world 1.
dock(1)
const original=play(g,F,F.STORY_ECHO)
for(let day=0;day<3;day++){
  for(const kind of [0,1,2,4,5,6]){
    const id=job(F.JOB_ID,kind)
    if(id<=0)continue
    for(let i=0;i<2&&job(F.JOB_ID,kind)===id;i++)send(F.JOB_ORDER,F.JOB_MORE,id)
    if(job(F.JOB_ID,kind)===id)send(F.JOB_ORDER,F.JOB_DECLINE,id)
  }
  send(F.PORT,0)
  const date=read(F.WORLD_DAY)
  while(read(F.WORLD_DAY)===date)tick(500)
  send(F.PORT,1)
}
assert.equal(job(F.JOB_EVENTS),12)
assert.ok(Array.from({length:12},(_,i)=>job(F.JOB_EVENT_ID,i)).every(x=>x!==original))
reload()
assert.deepEqual(offered(),[F.STORY_ECHO])
const repeat=play(g,F,F.STORY_ECHO)
assert.notEqual(repeat,original)
assert.equal(story(F.STORY_SOURCE),original)
assert.deepEqual(offered(),[F.STORY_ECHO])
reload()
reload(offer,true)
order(F.STORY_ECHO,F.STORY_START)
send(F.PORT,0)
send(F.COURSE,Math.round(job(F.JOB_X)*1000),Math.round(job(F.JOB_Z)*1000))
for(let i=0;i<80&&story(F.STORY_PHASE)===F.STORY_SCAN;++i)tick()
assert.equal(story(F.STORY_STAGE),F.STORY_STAGE_ECHO)
deny(F.STORY_ORDER,F.STORY_ECHO,F.STORY_FORK,F.STORY_LAND)
send(F.SELECT,6)
for(let i=0;i<80&&read(F.DOCKED)!==6;++i)tick()
send(F.PORT,1)
reload()
for(const action of [F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CONTINUE])
  deny(F.STORY_ORDER,F.STORY_ECHO,F.STORY_FORK,action)
const earned=read(F.REWARDS)
order(F.STORY_ECHO,F.STORY_LAND)
reload()
assert.equal(job(F.JOB_ID),-1)
assert.equal(job(F.DATA_CELL),635)
assert.equal(job(F.JOB_DURATION),3)
const step=()=>send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
for(const cell of [592,591,515,594,633,558,-1,-1,635]){
  if(cell>=0)send(F.MOVE,read(F.ACTIVE),cell)
  if(cell!==635)step()
}
deny(F.JOB_ORDER,F.JOB_CONNECT,first+1)
send(F.JOB_ORDER,F.JOB_CONNECT,first)
deny(F.JOB_ORDER,F.JOB_CONNECT,first)
reload()
const linked=data()
for(let n=0;n<3;n++){
  reload(linked,false)
  for(let i=0;i<50&&(job(F.DATA_PROGRESS)<n||read(F.AUTOMATIC));++i)step()
  assert.equal(job(F.DATA_PROGRESS),n)
  send(F.RETREAT,read(F.ACTIVE));reload()
  for(let i=0;i<50&&!read(F.OUTCOME);i++)step()
  assert.equal(read(F.OUTCOME),F.RETREATED)
  reload()
  send(F.RETURN_CREW);reload()
  assert.equal(story(F.STORY_PHASE),F.STORY_LOST)
  assert.equal(story(F.STORY_RESULT),-1-n)
  assert.equal(read(F.REWARDS),earned)
  assert.ok(read(F.ROSTER_COUNT)>0)
  send(F.PORT,1)
  deny(F.STORY_ORDER,F.STORY_ECHO,F.STORY_FORK,F.STORY_CHOOSE_A)
}
// Leave the post and expose the team to the two incoming patrols.
reload(linked,false)
for(const cell of [675,632,711,561,631,712,558,630,671,675,633,708,640,711,589,
                    637,630,518,592,403,711,477,708,512,707,551,666,591,589,711]){
  while(read(F.AUTOMATIC)&&!read(F.OUTCOME))step()
  send(F.MOVE,read(F.ACTIVE),cell)
  if(!read(F.OUTCOME))step()
}
for(let i=0;i<20&&!read(F.OUTCOME);++i)step()
assert.equal(read(F.OUTCOME),F.DEFEAT)
reload()
send(F.RETURN_CREW);reload()
assert.equal(read(F.ROSTER_COUNT),0)
assert.equal(story(F.STORY_PHASE),F.STORY_LOST)
assert.equal(story(F.STORY_ACTIVE),-1)
assert.equal(read(F.REWARDS),earned)
reload(linked,false)
for(let i=0;i<60&&!read(F.OUTCOME);i++)step()
assert.equal(read(F.OUTCOME),F.VICTORY)
reload()
send(F.RETURN_CREW);reload()
assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
assert.equal(story(F.STORY_RESULT),32)
assert.equal(read(F.REWARDS),earned)
send(F.PORT,1)
deny(F.STORY_ORDER,F.STORY_ECHO,F.STORY_FORK,F.STORY_LAND)
order(F.STORY_ECHO,F.STORY_CHOOSE_A)
reload()
assert.equal(story(F.STORY_PHASE),F.STORY_LEFT)
for(const [index,path] of process.argv.slice(2).entries()){
  const old=instance(path)
  for(const id of ids.slice(0,index===0?6:4)){
    g=old
    dock(42)
    order(id,F.STORY_START)
    const phase=story(F.STORY_PHASE,id)
    reload(data(),true,!index)
    assert.equal(story(F.STORY_ACTIVE),id)
    assert.equal(story(F.STORY_PHASE,id),phase)
    assert.equal(story(F.STORY_SOURCE,id),0)
    assert.equal(story(F.STORY_STAGE,id),F.STORY_NO_STAGE)
    order(id,F.STORY_GIVE_UP)
    reload()
    assert.equal(story(F.STORY_PHASE,id),F.STORY_CANCELLED)
    imports++
  }
  g=old
  dock(index?42:138)
  reload(data(),true,!index)
  assert.deepEqual(offered(),[])
  play(g,F,F.STORY_DEBT,F.JOB_ARCHIVE)
  reload()
  assert.deepEqual(offered(),[F.STORY_DEBT])
  if(index)continue
  // A v54 loan was already issued. A new customer must not reopen that
  // decision, pay twice, or lose the existing debt and its instalments.
  g=old
  dock(17)
  const debt=F.STORY_DEBT
  order(debt,F.STORY_START)
  for(const action of [F.STORY_CONTINUE,F.STORY_CHOOSE_B,F.STORY_CONTINUE]){
    send(F.PORT,0)
    send(F.SELECT,job(F.JOB_GOAL)&255)
    for(let i=0;i<80&&ship(F.UNDERWAY);i++)tick()
    send(F.PORT,1)
    order(debt,action)
  }
  assert.equal(data()[4],54)
  reload()
  assert.equal(story(F.DEBT_BALANCE,debt),240)
  assert.equal(read(F.REWARDS),320)
  for(let n=0;n<12&&job(F.JOB_ID,F.JOB_DELIVERY)<1;n++){
    send(F.PORT,0)
    const day=read(F.WORLD_DAY)
    while(read(F.WORLD_DAY)===day)tick(500)
    send(F.PORT,1)
    assert.equal(story(F.DEBT_BALANCE,debt),240)
  }
  assert.ok(job(F.JOB_ID,F.JOB_DELIVERY)>0)
  const source=job(F.JOB_ID,F.JOB_DELIVERY)
  const installment=job(F.JOB_SETTLEMENT,F.JOB_DELIVERY)
  assert.ok(installment<0)
  play(g,F,F.STORY_SALT)
  assert.equal(story(F.STORY_SOURCE,F.STORY_SALT),source)
  reload()
  assert.equal(story(F.STORY_PHASE,debt),F.STORY_END_B)
  assert.equal(story(F.DEBT_BALANCE,debt),240+installment)
  assert.deepEqual(offered(),[F.STORY_SALT])
  imports++
}
console.log({branches:ids.length,loads,refused,imports,withdrawals:3,defeats:1})
