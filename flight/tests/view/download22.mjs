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
const offer=k=>job(k,F.JOB_DOWNLOAD),data=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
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
  if(archive)return signedJob31(game,F,F.JOB_DOWNLOAD)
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
  assert.equal(read(F.DISTRICT_LAYOUT),19)
  assert.equal(read(F.INFILTRATION),0)
  assert.equal(read(F.OUTCOME),F.ONGOING)
  assert.equal(data()[4],job(F.JOB_DISTRICT)<0?47:60)
  const posts=[F.DATA_CELL,F.DATA_GATE_A,F.DATA_GATE_B].map(k=>job(k))
  assert.equal(new Set(posts).size,3)
  for(const id of posts){
    assert.ok(id>=0&&id<read(F.TILES))
    if(game.readGame(F.TILE,id,F.EXPLORED)){
      assert.equal(game.readGame(F.TILE,id,F.COVER),F.OPEN)
      if(id!==posts[0]&&game.readGame(F.TILE,id,F.DISTRICT_PART)!==F.LOT_GATE){
        const w=read(F.COLUMNS)
        assert.ok(id<w||id>=read(F.TILES)-w||id%w===0||id%w===w-1)
      }
    }
  }
  for(let i=12;i<read(F.UNITS);i++)assert.equal(unit(i,F.HP),0)
  refused(F.JOB_ORDER,F.JOB_CONNECT,id)
}
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
function until(test){
  for(let i=0;i<130&&!read(F.OUTCOME)&&!test();i++)step()
  assert.ok(test(),'unreached state after '+read(F.REVISION)+' commands')
}
function approach(route){
  for(const dest of route){
    act(F.MOVE,active(),dest)
    if(dest!==job(F.DATA_CELL))step()
  }
  assert.equal(job(F.DATA_HOLDER),active())
  assert.equal(read(F.REMAINING_COMMAND),F.JOB_ORDER)
  assert.equal(job(F.DATA_PROGRESS),0)
  assert.equal(job(F.DATA_WAVE),0)
}
function connect(id){
  act(F.JOB_ORDER,F.JOB_CONNECT,id)
  refused(F.JOB_ORDER,F.JOB_CONNECT,id)
  assert.equal(job(F.DATA_WAVE),1)
  assert.equal(job(F.DATA_PROGRESS),0)
  assert.equal(job(F.DATA_ETA),job(F.JOB_INTERVAL))
}
function win(){
  until(()=>read(F.OUTCOME)===F.VICTORY)
  assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
  reload()
  assert.equal(read(F.OUTCOME),F.VICTORY)
}

if(process.argv[2]){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  game=old
  dock(13)
  const delivery=job(F.JOB_ID,F.JOB_DELIVERY)
  act(F.JOB_ORDER,F.JOB_ACCEPT,delivery)
  const agreed=job(F.JOB_DUE)
  reload()
  assert.equal(job(F.JOB_DUE),agreed)
  assert.equal(job(F.JOB_ID),delivery)
  game=old
  dock(25,F.START_SETTLERS)
  const hunted=job(F.JOB_ID,F.JOB_HUNT)
  const route=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k,F.JOB_HUNT)*1000))
  act(F.JOB_ORDER,F.JOB_ACCEPT,hunted)
  act(F.PORT)
  act(F.COURSE,...route)
  for(let i=0;i<20&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
    if(game.readGame(F.FLEET,1,F.FLEET_VISIBLE)===1&&game.readGame(F.FLEET,-1,F.FLEET_TRACK)!==1)act(F.PURSUE,1)
    if(game.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT)
    act(F.ADVANCE,3600)
  }
  act(F.INTERCEPT)
  reload()
  assert.equal(job(F.JOB_ID),hunted)
  assert.equal(job(F.DATA_CELL),-1)
}

// Independent negotiation and daily availability.
dock(10)
const patrol=job(F.JOB_ID,F.JOB_HUNT),raid=offer(F.JOB_ID)
act(F.JOB_ORDER,F.JOB_MORE,raid)
assert.equal(offer(F.JOB_TALKS),1)
assert.equal(job(F.JOB_TALKS,F.JOB_HUNT),0)
act(F.JOB_ORDER,F.JOB_DECLINE,patrol)
reload()
act(F.PORT,1)
assert.equal(offer(F.JOB_TALKS),1)
assert.equal(job(F.JOB_ID,F.JOB_HUNT),-1)
act(F.JOB_ORDER,F.JOB_DECLINE,raid)
reload()
act(F.PORT,1)
assert.equal(offer(F.JOB_ID),-1)

dock(13)
const before=read(F.CREDITS),id=sign(true),price=job(F.JOB_TOTAL)
reload()
act(F.PORT,1)
launch(id)
reload()
approach([907,906,790,871])
// Leave someone at the terminal for a whole round, without connecting.
step()
until(()=>active()===job(F.DATA_HOLDER))
assert.equal(job(F.DATA_PROGRESS),0)
assert.equal(job(F.DATA_ENTRANTS),0)
reload()
connect(id)
reload()
invalid(16,read(F.ROUND)+1)
invalid(12,1)
invalid(8,128)
assert.equal(job(F.DATA_ENTRANTS),2)
for(let i=0;i<2;i++)if(cell(12+i)>=0)assert.equal(cell(12+i),job(F.DATA_GATE_A+i))
until(()=>job(F.DATA_PROGRESS)===2&&!read(F.AUTOMATIC))
act(F.PLAN_ORDER,active(),F.MOVE)
reload()
assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
assert.equal(job(F.DATA_PROGRESS),2)
assert.equal(job(F.DATA_ETA),1)
assert.equal(job(F.DATA_WAVE),1)
assert.equal(job(F.DATA_HOLDER),2)
win()
assert.equal(job(F.DATA_WAVE),2)
assert.equal(job(F.DATA_ENTRANTS),4)
for(let i=12;i<16;++i)assert.ok(unit(i,F.HP)>0&&!unit(i,F.EVACUATED))
act(F.RETURN_CREW)
refused(F.RETURN_CREW)
assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
assert.equal(job(F.JOB_EVENT,0),F.JOB_COPIED)
reload()
act(F.PORT,1)
act(F.JOB_ORDER,F.JOB_CLAIM,id)
refused(F.JOB_ORDER,F.JOB_CLAIM,id)
assert.equal(offer(F.JOB_ID),-1)
assert.equal(read(F.CREDITS),before+price)
assert.equal(job(F.JOB_EVENT,0),F.JOB_COMPLETED)
reload()

// One entire round off the terminal. The guards keep coming, progress
// stays at one third, and reoccupation does not require another command.
dock(9)
const second=sign(true)
launch(second)
approach([124,123,85,165])
connect(second)
until(()=>job(F.DATA_PROGRESS)===1&&active()===2)
act(F.MOVE,2,166)
assert.equal(job(F.DATA_HOLDER),-1)
reload()
step()
until(()=>read(F.ROUND)===4&&active()===2)
assert.equal(job(F.DATA_WAVE),2)
assert.equal(job(F.DATA_PROGRESS),1)
assert.equal(job(F.DATA_HOLDER),-1)
reload()
act(F.MOVE,2,165)
assert.equal(job(F.DATA_HOLDER),2)
win()

dock(13)
const abandoned=sign(true)
launch(abandoned)
act(F.RETREAT,active())
until(()=>read(F.OUTCOME)===F.RETREATED)
reload()
act(F.RETURN_CREW)
assert.equal(job(F.JOB_ID),-1)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
act(F.PORT,1)
refused(F.JOB_ORDER,F.JOB_CLAIM,abandoned)
reload()

// Twelve real settlers. Cover both sites, all danger levels and a pinned
// formation. The simulation drives every combat order through act().
for(const port of [0,2]){
  const results=[0,0,0],risks=new Set(),intervals=new Set()
  for(const seed of starts31(game,F,F.JOB_DOWNLOAD,n=>dock(n,F.START_SETTLERS,port),50)){
    if(seed===0)act(F.ARRANGE_ROLES)
    launch(sign())
    assert.equal(read(F.CREW_COUNT),12)
    assert.equal(read(F.SITE),port===2?F.DECK:F.SURFACE)
    risks.add(job(F.JOB_RATING))
    intervals.add(job(F.JOB_INTERVAL))
    reload()
    assert.ok(game.voyageAuto(),'auto '+seed+' port '+port)
    const result=read(F.OUTCOME)
    assert.ok(result===F.VICTORY||result===F.DEFEAT)
    if(result===F.VICTORY)assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
    results[result]++
    reload()
    act(F.RETURN_CREW)
    reload()
    assert.equal(job(F.JOB_EVENT,0),result===F.VICTORY?F.JOB_COPIED:F.JOB_FAILED)
  }
  assert.equal(risks.size,3)
  assert.ok(results[F.VICTORY]>0)
  console.log('Port',port,'intervals',...intervals,'won',results[F.VICTORY],'lost',results[F.DEFEAT])
}
console.log('Download22: payment, pause, recovery, retreat, waves, 100 full-squad missions,',reloads,'reloads')
