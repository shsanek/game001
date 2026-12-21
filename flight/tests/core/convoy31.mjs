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
function toGoal(){
  if(read(F.PORT_OPEN))send(F.PORT)
  const uid=story(F.STORY_GOAL),n=uid&255,town=(uid>>8&255)===F.TOWN
  const sail=n=>{
    if(read(F.DOCKED)!==n)send(F.SELECT,n)
    for(let i=0;i<100&&(read(F.DOCKED)!==n||fleet(F.FLEET_PENDING)>=0);i++)advance()
    assert.equal(read(F.DOCKED),n)
  }
  if(read(F.GROUND_PLANET)<0)sail(town?n>>2:n)
  if(town&&read(F.GROUND_PLANET)<0)send(F.DESCEND)
  if(read(F.GROUND_PLANET)>=0)sail(town?n%4:0)
  send(F.PORT,1)
  assert.equal(story(F.STORY_HERE),1)
}
function intercept(){
  send(F.PORT)
  const group=story(F.STORY_GOAL)&255
  for(let i=0;i<140;i++){
    if(fleet(F.FLEET_PENDING)===group){dock31(g,F);return}
    if(fleet(F.FLEET_PENDING)<0){
      if(fleet(F.FLEET_VISIBLE,group)){
        if(fleet(F.FLEET_TRACK)!==group)send(F.PURSUE,group)
      }else if(!ship(F.UNDERWAY))send(F.COURSE,...[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000)))
    }
    advance()
  }
  throw Error('unreachable')
}
function start(seed,i,branch,origin){
  id=i
  step='start'
  dock(seed,origin)
  play(g,F,i)
  order(F.STORY_START)
  deny(F.STORY_ORDER,id,F.STORY_FORK,F.STORY_LAND)
  reload()
  toGoal()
  order(branch?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A)
  step='branch'
  deny(F.STORY_ORDER,id,story(F.STORY_PHASE),F.STORY_LAND)
  reload()
  if(!id&&branch)intercept()
  else{
    toGoal()
    if(id===F.STORY_SHAFT&&!branch){
      deny(F.STORY_ORDER,id,F.STORY_LEFT,F.STORY_LAND)
      order(F.STORY_AUDIO_1+story(F.STORY_AUDIO))
      deny(F.STORY_ORDER,id,F.STORY_LEFT,F.STORY_AUDIO_1+story(F.STORY_AUDIO))
    }
    deny(F.STORY_ORDER,id,story(F.STORY_PHASE),F.STORY_CONTINUE)
    deny(F.JOB_ORDER,F.JOB_LAND,story(F.STORY_SOURCE))
    step='branch arrived'
    reload()
    order(F.STORY_LAND)
  }
  step='landed'
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(story(F.STORY_STAGE),!i?(branch?F.STORY_STAGE_FILTERS:F.STORY_STAGE_CRASH):
    branch?F.STORY_STAGE_PROOF:F.STORY_STAGE_MINE)
  deny(F.RETURN_CREW)
  deny(F.STORY_ORDER,id,story(F.STORY_PHASE),F.STORY_LAND)
  reload()
}
const phase=()=>story(F.STORY_PHASE),load=()=>story(F.STORY_RESCUE_LOAD)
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
  assert.equal(job(a>=F.JOB_SHIFT_POWER?F.SHIFT_ACTION:F.SHUTTLE_ACTION),a)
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
function win(n,amount){
  const before=read(F.REWARDS),second=phase()===F.STORY_RIGHT
  const group=!id&&second?story(F.STORY_GOAL)&255:-1
  if(!read(F.OUTCOME))assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(load(),n)
  step='report'
  reload()
  send(F.RETURN_CREW)
  step='return'
  reload()
  deny(F.RETURN_CREW)
  if(group>=0){
    assert.equal(fleet(F.FLEET_CONTRACT,group),0)
    assert.equal(fleet(F.FLEET_RESULT,group),F.VICTORY)
  }
  assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
  assert.equal(load(),n)
  assert.equal(story(F.STORY_PAY),amount)
  assert.equal(read(F.REWARDS),before)
  assert.equal(phase(),!id?(second?F.STORY_HOME_B:F.STORY_HOME_A):(second?F.STORY_RIGHT:F.STORY_LEFT))
  toGoal()
  deny(F.STORY_ORDER,id,phase(),F.STORY_LAND)
  order(F.STORY_CONTINUE)
  assert.equal(phase(),second?F.STORY_END_B:F.STORY_END_A)
  assert.equal(story(F.STORY_ACTIVE),-1)
  assert.equal(story(F.STORY_OFFERED),0)
  assert.equal(story(F.STORY_PAY),amount)
  assert.equal(read(F.REWARDS),before+amount)
  if(group>=0)assert.equal(fleet(F.FLEET_CONTRACT,group),-1)
  step='paid'
  reload()
  deny(F.STORY_ORDER,id,phase(),F.STORY_CONTINUE)
  damage(77)
  console.log('Settled',id,second?'B':'A','saved',n,'payment',amount)
}
function loss(outcome){
  const before=read(F.REWARDS),second=phase()===F.STORY_RIGHT
  const group=!id&&second?story(F.STORY_GOAL)&255:-1
  assert.equal(read(F.OUTCOME),outcome)
  reload()
  send(F.RETURN_CREW)
  assert.equal(phase(),F.STORY_LOST)
  assert.equal(story(F.STORY_ACTIVE),-1)
  assert.equal(read(F.REWARDS),before)
  assert.equal(story(F.STORY_RESULT),second?-2:-1)
  assert.equal(story(F.STORY_PAY),0)
  if(group>=0)assert.equal(fleet(F.FLEET_CONTRACT,group),-1)
  reload()
  deny(F.STORY_ORDER,id,phase(),F.STORY_CONTINUE)
}
const convoy=F.STORY_CONVOY,mine=F.STORY_SHAFT
start(11,convoy,0)
const crash=data()
damage(49)
win(3,180)
assert.equal(story(F.STORY_RENOWN),8)
reload(crash,false)
until(2,1);walk(826)
until(1,1);walk(825)
until(0,1);walk(787)
until(2,2);walk(868)
assert.equal(load(),3)
until(1,2);walk(827)
assert.equal(load(),6)
until(0,2);walk(828)
assert.equal(load(),9)
action(F.JOB_PICKUP)
damage(31)
action(F.JOB_CALL)
assert.equal(job(F.SHUTTLE_CALLED),2)
deny(F.JOB_ORDER,F.JOB_LIFTOFF,story(F.STORY_SOURCE))
const opened=data()
win(9,540)
assert.equal(story(F.STORY_RENOWN),24)
reload(opened,false)
send(F.RETREAT,unit())
reload()
assert.ok(g.voyageAuto())
loss(F.RETREATED)
start(11,convoy,1)
assert.equal(read(F.SITE),F.DECK)
assert.notEqual(read(F.DECK_MODEL),F.DECK_STATION)
const boarded=data()
until(2,1);walk(554)
until(2,2);walk(job(F.SHUTTLE_CRATE))
action(F.JOB_PICKUP)
action(F.JOB_CALL)
assert.equal(load(),5)
win(4,712)
reload(boarded,false)
until(2,1)
send(F.RETREAT,unit())
assert.ok(g.voyageAuto())
loss(F.RETREATED)
start(13,convoy,1)
win(5,890)
start(12,mine,0)
const below=data(),workshop=job(F.SHIFT_WORKSHOP)
assert.equal(load(),4)
until(2,1);walk(job(F.SHIFT_LOWER))
assert.equal(load(),6)
action(F.JOB_SHIFT_POWER)
until(0,1);walk(job(F.SHIFT_UPPER))
action(F.JOB_SHIFT_LIFT)
until(0,2);walk(job(F.SHIFT_UPPER)+4)
assert.equal(job(F.SHIFT_WORKERS),job(F.SHIFT_UPPER)+4)
until(0,3);walk(job(F.SHIFT_EXIT))
action(F.JOB_SHIFT_EXIT)
win(6,470)
assert.equal(job(F.SHIFT_WORKSHOP),workshop)
reload(below,false)
for(let i=0;i<600&&!read(F.OUTCOME);i++)next()
loss(F.DEFEAT)
assert.equal(read(F.ROSTER_COUNT),0)
start(4,mine,0)
win(4,313)
start(4,mine,1)
assert.equal(job(F.JOB_DURATION),8)
const proof=data()
win(1,330)
for(const [state,limit] of [[proof,8],[boarded,12],[crash,12]]){
  reload(state,false)
  id=story(F.STORY_ACTIVE)
  for(let i=0;i<300&&!read(F.OUTCOME);i++)next()
  assert.equal(read(F.ROUND),limit+1)
  assert.equal(job(F.SHUTTLE_EXPIRED),1)
  loss(F.RETREATED)
}
// A lead from an earlier Wasm was already accepted with its old terms.
// Continue the same branch and collect exactly that original amount.
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const [seed,i,branch] of [[11,convoy,0],[11,convoy,1],[4,mine,0],[4,mine,1]]){
    g=old
    id=i
    dock(seed)
    play(g,F,i)
    order(F.STORY_START)
    toGoal()
    order(branch?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A)
    assert.equal(story(F.STORY_RESULT),0)
    if(i===convoy&&branch)intercept()
    else toGoal()
    step='legacy'
    reload()
    assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
    const paid=read(F.REWARDS),sum=story(F.STORY_PAY)
    if(i===convoy){
      if(branch){
        assert.equal(job(F.SHUTTLE_CRATE),-1)
        assert.ok(g.voyageAuto())
        assert.equal(read(F.OUTCOME),F.VICTORY)
        send(F.RETURN_CREW)
      }else order(F.STORY_CONTINUE)
      toGoal()
    }
    order(i===mine&&!branch?F.STORY_AUDIO_1+story(F.STORY_AUDIO):F.STORY_CONTINUE)
    assert.equal(read(F.REWARDS),paid+sum)
    reload()
    console.log('Old signature retained',i,branch,sum)
  }
}
console.log('Convoy31 Wasm snapshots',loads,'atomic refusals',refused)
