import {signedJob31,starts31} from '../view/demand31.mjs'
import {surfaceLeg30} from '../view/landing30.mjs'
// The Wasm embedded in the packed game. Optionally supply an earlier
// game.wasm to exercise migration of a signed contract and legacy combat.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadPage} from './packed.mjs'

const page=loadPage(),{F}=page
let game=page.game,reloads=0
const read=k=>game.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE)
const unit=(i,k)=>game.readGame(F.UNIT,i,k),cell=i=>unit(i,F.CELL)
const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
const offer=k=>job(k,F.JOB_SHUTTLE),data=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const act=(...args)=>assert.equal(game.act(...args),1,'command '+args)
const refused=(...args)=>assert.equal(game.act(...args),0,'refused '+args)
function restore(bytes){
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
  return game.restoreCampaign(bytes.length,F.GALAXY)
}
function reload(bytes=data()){
  game=page.game
  game.start(321,F.ORBIT)
  assert.equal(restore(bytes),bytes[4])
  assert.deepEqual(data(),bytes)
  reloads++
}
function invalid(tail,value){
  const before=data(),bytes=Buffer.from(before)
  bytes.writeUInt32LE(value,bytes.length-tail)
  let sum=2166136261
  for(const byte of bytes.subarray(0,-4))sum=Math.imul(sum^byte,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  assert.equal(restore(bytes),0)
  assert.deepEqual(data(),before)
}
function dock(seed,origin=F.START_FOUNDERS,port=0){
  assert.ok(game.startCampaign(seed,origin))
  act(F.SELECT,port)
  for(let n=0;n<40&&game.readGame(F.SHIP,0,F.UNDERWAY);n++){
    if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)return false
    if(game.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT)
    act(F.ADVANCE,3600)
  }
  assert.equal(read(F.DOCKED),port)
  act(F.PORT,1)
}
function sign(archive=false){
  if(archive)return signedJob31(game,F,F.JOB_SHUTTLE)
  const id=offer(F.JOB_ID),price=offer(F.JOB_TOTAL),before=read(F.CREDITS)
  assert.ok(id>0&&price>0)
  refused(F.JOB_ORDER,F.JOB_LAND,id)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(read(F.CREDITS),before+job(F.JOB_ADVANCE))
  assert.equal(job(F.JOB_TOTAL),price)
  assert.equal(job(F.JOB_ACTION),job(F.JOB_DISTRICT)>=0?F.JOB_NONE:F.JOB_LAND)
  for(const cmd of [F.JOB_CLAIM,F.JOB_COLLECT,F.JOB_DONATE])refused(F.JOB_ORDER,cmd,id)
  return id
}
function launch(id){
  surfaceLeg30(game,F)
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.OUTCOME),0)
  assert.equal(data()[4],job(F.JOB_DISTRICT)<0?53:60)
  assert.equal(job(F.DATA_CELL),-1)
  assert.equal(job(F.SHUTTLE_INSIDE),(1<<read(F.CREW_COUNT))-1)
}
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
function until(predicate){
  for(let n=0;n<350&&!read(F.OUTCOME)&&!predicate();n++)step()
  assert.ok(predicate(),'unreached state after '+read(F.REVISION)+' commands')
}
const turn=(actor,round)=>until(()=>active()===actor&&read(F.ROUND)===round)
const move=to=>{
  const who=active()
  assert.ok(game.previewPath(who,to))
  act(F.MOVE,who,to)
  assert.equal(cell(who),to)
}
const action=cmd=>{
  assert.equal(job(F.SHUTTLE_ACTION),cmd)
  act(F.JOB_ORDER,cmd,job(F.JOB_ID))
  refused(F.JOB_ORDER,cmd,job(F.JOB_ID))
}

// Imported signed contract and in-progress terminal raid keep their exact
// bytes from the previous release, without a new wrapper or new actions.
if(process.argv[2]){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  for(const kind of [F.JOB_ARCHIVE,F.JOB_DOWNLOAD]){
    game=old
    dock(13)
    const id=job(F.JOB_ID,kind)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id)
    if(kind===F.JOB_DOWNLOAD)act(F.JOB_ORDER,F.JOB_LAND,id)
    const due=job(F.JOB_DUE)
    reload()
    assert.equal(job(F.JOB_ID),id)
    assert.equal(job(F.JOB_DUE),due)
    assert.equal(job(F.SHUTTLE_CRATE),-1)
    refused(F.JOB_ORDER,F.JOB_PICKUP,id)
  }
}

// Independent negotiations, rejections and the daily posting lock.
dock(7)
const posting=offer(F.JOB_ID)
act(F.JOB_ORDER,F.JOB_MORE,posting)
act(F.JOB_ORDER,F.JOB_DECLINE,job(F.JOB_ID,F.JOB_HUNT))
reload()
act(F.PORT,1)
assert.equal(offer(F.JOB_TALKS),1)
assert.equal(job(F.JOB_ID,F.JOB_HUNT),-1)
act(F.JOB_ORDER,F.JOB_DECLINE,posting)
reload()
act(F.PORT,1)
assert.equal(offer(F.JOB_ID),-1)
assert.equal(job(F.JOB_ID,F.JOB_HUNT),-1)

// A dropped case has no owner. Returning to the exact cell is necessary.
// Viewing a different portrait cannot transfer the crate to a bystander.
for(const recover of [false,true]){
  dock(3)
  const before=read(F.CREDITS),id=sign(true),price=job(F.JOB_TOTAL)
  reload()
  act(F.PORT,1)
  launch(id)
  reload()
  assert.equal(job(F.SHUTTLE_CRATE),667)
  for(const cmd of [F.JOB_LIFTOFF,F.JOB_CALL,F.JOB_PICKUP,F.JOB_CONNECT])refused(F.JOB_ORDER,cmd,id)
  invalid(16,123)
  invalid(12,1)
  invalid(8,1)
  turn(0,1)
  move(706)
  turn(0,2)
  move(667)
  act(F.SELECT_UNIT,1)
  refused(F.JOB_ORDER,F.JOB_PICKUP,id+1)
  assert.equal(read(F.REMAINING_ACTION),F.JOB_PICKUP)
  action(F.JOB_PICKUP)
  assert.equal(job(F.SHUTTLE_CARRIER),0)
  reload()
  action(F.JOB_CALL)
  reload()
  invalid(16,706)
  invalid(12,1)
  invalid(8,3)
  assert.equal(job(F.SHUTTLE_CALLED),2)
  assert.equal(job(F.SHUTTLE_READY),0)
  assert.equal(job(F.SHUTTLE_INSIDE),6)
  refused(F.JOB_ORDER,F.JOB_LIFTOFF,id)
  if(recover){
    turn(2,3)
    assert.equal(job(F.SHUTTLE_READY),1)
    refused(F.JOB_ORDER,F.JOB_LIFTOFF,id)
    turn(1,8)
    assert.equal(unit(0,F.HP),0)
    assert.equal(job(F.SHUTTLE_CARRIER),-1)
    assert.equal(job(F.SHUTTLE_CRATE),667)
    refused(F.JOB_ORDER,F.JOB_LIFTOFF,id)
    reload()
    move(706)
    turn(1,9)
    move(667)
    action(F.JOB_PICKUP)
    reload()
    assert.equal(job(F.SHUTTLE_CARRIER),1)
    assert.equal(job(F.SHUTTLE_CALLED),2)
    move(744)
  }else{
    move(744)
    assert.equal(job(F.SHUTTLE_CRATE),744)
    refused(F.JOB_ORDER,F.JOB_LIFTOFF,id)
    step()
  }
  assert.equal(job(F.SHUTTLE_PRESENT),recover?6:7)
  assert.equal(job(F.SHUTTLE_PRESENT),job(F.SHUTTLE_INSIDE))
  assert.equal(read(F.OUTCOME),F.ONGOING)
  reload()
  action(F.JOB_LIFTOFF)
  assert.ok(unit(12,F.HP)>0&&!unit(12,F.EVACUATED))
  assert.equal(read(F.OUTCOME),F.VICTORY)
  reload()
  act(F.RETURN_CREW)
  refused(F.RETURN_CREW)
  assert.equal(read(F.ROSTER_COUNT),recover?2:3)
  assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
  assert.equal(job(F.JOB_EVENT,0),F.JOB_EXTRACTED)
  reload()
  act(F.PORT,1)
  refused(F.JOB_ORDER,F.JOB_LAND,id)
  act(F.JOB_ORDER,F.JOB_CLAIM,id)
  refused(F.JOB_ORDER,F.JOB_CLAIM,id)
  assert.equal(read(F.CREDITS),before+price)
  assert.equal(job(F.JOB_EVENT,0),F.JOB_COMPLETED)
  assert.equal(offer(F.JOB_ID),-1)
  reload()
}

// An actual kill with the settlers' ranged weapons. Clearing the site
// does not grant the crate, the objective, an evac, or the remaining fee.
dock(52,F.START_SETTLERS)
const cleared=sign(true)
launch(cleared)
for(let i=0;i<200&&unit(12,F.HP)>0;i++){
  if(read(F.AUTOMATIC)||cell(12)<0||!game.act(F.ATTACK,active(),cell(12)))step()
}
assert.equal(unit(12,F.HP),0)
assert.equal(job(F.JOB_SIZE),1)
assert.equal(read(F.OUTCOME),F.ONGOING)
assert.equal(job(F.SHUTTLE_CALLED),0)
assert.equal(job(F.SHUTTLE_CARRIER),-1)
refused(F.RETURN_CREW)
reload()
until(()=>read(F.OUTCOME)===F.RETREATED)
assert.equal(job(F.SHUTTLE_EXPIRED),1)
reload()
act(F.RETURN_CREW)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
act(F.PORT,1)
refused(F.JOB_ORDER,F.JOB_CLAIM,cleared)
reload()

dock(3)
const abandoned=sign(true)
launch(abandoned)
turn(0,1)
move(706)
turn(0,2)
move(667)
action(F.JOB_PICKUP)
action(F.JOB_CALL)
act(F.RETREAT,active())
assert.equal(job(F.SHUTTLE_CARRIER),-1)
reload()
until(()=>read(F.OUTCOME)!==F.ONGOING)
assert.notEqual(read(F.OUTCOME),F.VICTORY)
act(F.RETURN_CREW)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
reload()

// A v61 story receipt under pinned ranks, an opened v52 door and a
// planned step remain readable inside the v53 warehouse envelope.
if(F.STORY_DEBT!==undefined){
  dock(4,F.START_SETTLERS)
  const origin=signedJob31(game,F,F.JOB_DOWNLOAD)
  surfaceLeg30(game,F)
  act(F.JOB_ORDER,F.JOB_LAND,origin)
  assert.ok(game.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  act(F.RETURN_CREW)
  surfaceLeg30(game,F,true)
  act(F.PORT,1)
  act(F.JOB_ORDER,F.JOB_CLAIM,origin)
  act(F.STORY_ORDER,F.STORY_ECHO,F.STORY_NEW,F.STORY_GIVE_UP)
  assert.equal(data()[4],61)
  act(F.ARRANGE_ROLES)
  launch(sign(true))
  reload()
  move(981)
  act(F.USE_PANEL,active(),982)
  act(F.PLAN_ORDER,active(),F.MOVE)
  assert.equal(data()[4],53)
  assert.equal(data().readUInt32LE(data().length-20),52)
  reload()
  assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
  assert.equal(game.readGame(F.STORY,F.STORY_ECHO,F.STORY_PHASE),F.STORY_CANCELLED)
  assert.ok(game.voyageAuto())
  reload()
  act(F.RETURN_CREW)
  reload()
}

// One compact and one full squad on both operational sites. No edited
// snapshots, synthetic moves, or injected victories.
for(const origin of [F.START_FOUNDERS,F.START_SETTLERS]){
  for(const port of [0,2]){
    const results=[0,0,0,0],risks=new Set()
    let alive=0
    for(const seed of starts31(game,F,F.JOB_SHUTTLE,n=>dock(n,origin,port),50)){
      if(!seed)act(F.ARRANGE_ROLES)
      launch(sign())
      assert.equal(read(F.SITE),port===2?F.DECK:F.SURFACE)
      assert.equal(job(F.SHUTTLE_ZONE,job(F.SHUTTLE_CRATE)),0)
      risks.add(job(F.JOB_RATING))
      reload()
      assert.equal(game.voyageAuto(),1,'autobattle '+[origin,port,seed])
      const result=read(F.OUTCOME)
      assert.ok(result)
      results[result]++
      if(result===F.VICTORY){
        assert.ok(job(F.SHUTTLE_READY)&&job(F.SHUTTLE_CARRIER)>=0)
        assert.equal(job(F.SHUTTLE_PRESENT),job(F.SHUTTLE_INSIDE))
        assert.equal(game.readGame(F.LOG,0,F.EVENT),F.SHUTTLE_LAUNCHED)
        if([12,13,14].some(i=>unit(i,F.HP)>0&&!unit(i,F.EVACUATED)))alive++
      }
      reload()
      act(F.RETURN_CREW)
      reload()
      assert.equal(job(F.JOB_EVENT,0),result===F.VICTORY?F.JOB_EXTRACTED:F.JOB_FAILED)
    }
    assert.equal(risks.size,3)
    assert.ok(alive)
    console.log('Origin',origin,'port',port,'won',results[F.VICTORY],'lost',results[F.DEFEAT],
      'expired',results[F.RETREATED],'with guards',alive)
  }
}
console.log('Shuttle25: route, replacement carrier, clearance, expiry, retreat, payment, 200 battles,',reloads,'reloads')
