import {signedJob31,starts31} from '../view/demand31.mjs'
import {surfaceLeg30} from '../view/landing30.mjs'
// The same standalone Wasm as in WebKit. Optional arguments point at
// earlier releases' game.wasm files. No forced victories or edits to play.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadPage} from './packed.mjs'
const page=loadPage(),{F}=page
let game=page.game,reloads=0
const read=k=>game.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE)
const unit=(i,k)=>game.readGame(F.UNIT,i,k),cell=i=>unit(i,F.CELL)
const tile=(i,k)=>game.readGame(F.TILE,i,k)
const person=(i,k)=>game.readGame(F.PERSON,i,k)
const market=k=>game.readGame(F.MARKET,F.TOOL_PACK,k)
const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
const offer=k=>job(k,F.JOB_SHIFT)
const data=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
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
  if(archive)return signedJob31(game,F,F.JOB_SHIFT)
  const id=offer(F.JOB_ID),price=offer(F.JOB_TOTAL),before=read(F.CREDITS)
  assert.ok(id>0&&price>0)
  refused(F.JOB_ORDER,F.JOB_LAND,id)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(read(F.CREDITS),before+job(F.JOB_ADVANCE))
  assert.equal(job(F.JOB_TOTAL),price)
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  for(const c of [F.JOB_CLAIM,F.JOB_SHIFT_HIRE,F.JOB_SHIFT_POWER])refused(F.JOB_ORDER,c,id)
  return id
}
function launch(id){
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.SITE),F.ASTEROID)
  assert.equal(read(F.OUTCOME),F.ONGOING)
  assert.equal(job(F.SHIFT_STAGE),0)
  assert.equal(job(F.SHIFT_ACTION),F.JOB_NONE)
  assert.equal(job(F.SHIFT_WORKERS),job(F.SHIFT_LOWER))
  assert.equal(tile(job(F.SHIFT_LOWER),F.STOREY),0)
  assert.equal(tile(job(F.SHIFT_UPPER),F.STOREY),1)
  assert.equal(game.hexDistance(job(F.SHIFT_LOWER),job(F.SHIFT_UPPER)),0)
  const foot=i=>game.hexAt(tile(i,F.Q),tile(i,F.R))
  const top=job(F.SHIFT_UPPER),last=read(F.TILES)-1
  assert.equal(foot(top),job(F.SHIFT_LOWER))
  assert.equal(foot(last)+1,job(F.SHIFT_EXIT))
  for(const id of [foot(top)-1,foot(top),foot(last),job(F.SHIFT_EXIT)]){
    assert.equal(tile(id,F.COVER),F.OPEN)
    assert.equal(tile(id,F.OCCUPANT),-1)
    assert.equal(tile(id,F.DEPLOYMENT),-1)
  }
  assert.equal(job(F.DATA_CELL),-1)
  assert.equal(job(F.SHUTTLE_CRATE),-1)
  assert.equal(data()[4],56)
}
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
function until(predicate){
  for(let n=0;n<350&&!read(F.OUTCOME)&&!predicate();n++)step()
  assert.ok(predicate(),'unreached state after '+read(F.REVISION)+' commands')
}
const turn=(actor,round)=>until(()=>active()===actor&&read(F.ROUND)===round)
function move(to,next){
  const who=active()
  assert.ok(game.previewPath(who,to))
  if(next)assert.equal(game.routeInfo(0,F.PATH_NEXT_ACTION),next)
  act(F.MOVE,who,to)
  assert.equal(cell(who),to)
}
function action(cmd,id){
  assert.equal(job(F.SHIFT_ACTION),cmd)
  assert.equal(read(F.REMAINING_ACTION),cmd)
  refused(F.JOB_ORDER,cmd,id+1)
  act(F.JOB_ORDER,cmd,id)
  refused(F.JOB_ORDER,cmd,id)
  reload()
}

for(const path of process.argv.slice(2)){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
  for(const kind of [F.JOB_ARCHIVE,F.JOB_DOWNLOAD,F.JOB_SHUTTLE]){
    game=old
    dock(3)
    const id=job(F.JOB_ID,kind)
    if(id<0)continue
    act(F.JOB_ORDER,F.JOB_ACCEPT,id)
    if(kind!==F.JOB_ARCHIVE)act(F.JOB_ORDER,F.JOB_LAND,id)
    const due=job(F.JOB_DUE)
    reload()
    assert.equal(job(F.JOB_ID),id)
    assert.equal(job(F.JOB_DUE),due)
    assert.equal(job(F.SHIFT_STAGE),-1)
    refused(F.JOB_ORDER,F.JOB_SHIFT_POWER,id)
  }
  console.log('Resumed previous orders from',path)
}

// Negotiating and rejecting the shift preserves every other slot.
dock(1,F.START_FOUNDERS,2)
assert.equal(offer(F.JOB_ID),-1)
dock(4)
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

// A full manual run. A selected cell or camera cut alone cannot operate
// either switch. Turning back leaves the group at the handoff point.
dock(1)
const before=read(F.CREDITS),order=sign(true),price=job(F.JOB_TOTAL),town=job(F.JOB_CLIENT)
reload()
act(F.PORT,1)
launch(order)
reload()
const lower=job(F.SHIFT_LOWER),upper=job(F.SHIFT_UPPER),exit=job(F.SHIFT_EXIT)
invalid(20,1)
invalid(16,123)
invalid(12,1)
invalid(8,99)
turn(2,1)
act(F.SELECT,lower)
refused(F.JOB_ORDER,F.JOB_SHIFT_POWER,order)
move(lower,F.JOB_SHIFT_POWER)
game.setCameraFloor(1)
refused(F.JOB_ORDER,F.JOB_SHIFT_LIFT,order)
action(F.JOB_SHIFT_POWER,order)
assert.equal(job(F.SHIFT_STAGE),1)
assert.equal(tile(upper,F.OTHER_FLOOR),lower)
act(F.SELECT,upper)
refused(F.JOB_ORDER,F.JOB_SHIFT_LIFT,order)
turn(0,1)
move(upper,F.JOB_SHIFT_LIFT)
assert.equal(cell(2),lower)
action(F.JOB_SHIFT_LIFT,order)
assert.equal(job(F.SHIFT_WORKERS),upper)
invalid(16,0)
invalid(20,3)
refused(F.JOB_ORDER,F.JOB_SHIFT_EXIT,order)
turn(0,2)
move(upper+4)
assert.equal(job(F.SHIFT_WORKERS),upper+4)
reload()
const escort=data()
turn(0,3)
move(upper+3)
assert.equal(job(F.SHIFT_WORKERS),upper+4)
refused(F.JOB_ORDER,F.JOB_SHIFT_EXIT,order)
reload(escort)
turn(0,3)
move(exit,F.JOB_SHIFT_EXIT)
assert.equal(job(F.SHIFT_WORKERS),exit)
action(F.JOB_SHIFT_EXIT,order)
assert.equal(read(F.OUTCOME),F.VICTORY)
for(let i=12;i<15;i++)assert.ok(unit(i,F.HP)>0&&!unit(i,F.EVACUATED))
act(F.RETURN_CREW)
refused(F.RETURN_CREW)
assert.equal(job(F.JOB_EVENT,0),F.JOB_RESCUED)
const saved=data()
let standard
for(const hire of [true,false]){
  reload(saved)
  act(F.PORT,1)
  const count=read(F.ROSTER_COUNT),pay=read(F.DAILY_PAY),rate=job(F.SHIFT_WAGE)
  assert.equal(job(F.SHIFT_CAN_HIRE),1)
  act(F.JOB_ORDER,hire?F.JOB_SHIFT_HIRE:F.JOB_CLAIM,order)
  refused(F.JOB_ORDER,F.JOB_CLAIM,order)
  refused(F.JOB_ORDER,F.JOB_SHIFT_HIRE,order)
  assert.equal(read(F.CREDITS),before+price)
  assert.equal(read(F.ROSTER_COUNT),count+Number(hire))
  assert.equal(job(F.SHIFT_TOWN),town)
  assert.equal(job(F.SHIFT_WORKSHOP),Number(!hire))
  assert.equal(market(F.STOCK),hire?6:9)
  assert.equal(offer(F.JOB_ID),-1)
  if(hire){
    standard=market(F.BUY_PRICE)
    const id=job(F.SHIFT_MASTER)
    assert.equal(id,person(count,F.PERSON_ID))
    assert.equal(read(F.DAILY_PAY),pay+rate)
    assert.equal(person(count,F.RANK),2)
    assert.equal(person(count,F.BACKGROUND),F.CONVOY)
    act(F.REORDER,count,0)
    reload()
    assert.equal(person(0,F.PERSON_ID),id)
    invalid(24,0)
  }else{
    assert.equal(job(F.SHIFT_MASTER),-1)
    assert.equal(market(F.BUY_PRICE),Math.floor(standard*.75))
    const cash=read(F.CREDITS),kits=read(F.REPAIR_KITS),unitCost=market(F.BUY_PRICE)
    act(F.BUY_CARGO,F.TOOL_PACK)
    assert.equal(market(F.STOCK),8)
    assert.equal(read(F.REPAIR_KITS),kits+20)
    assert.equal(read(F.CREDITS),cash-unitCost)
    reload()
    invalid(28,0)
    act(F.CAMP)
    act(F.ADVANCE,3600)
    act(F.ADVANCE,2700)
    act(F.PORT,1)
    assert.equal(market(F.STOCK),9)
    assert.equal(offer(F.JOB_ID),-1)
    reload()
  }
  // Another local mission can wrap either long-term consequence.
  act(F.PORT,1)
  const next=signedJob31(game,F,F.JOB_SHUTTLE)
  surfaceLeg30(game,F)
  act(F.JOB_ORDER,F.JOB_LAND,next)
  reload()
  assert.ok(job(F.SHUTTLE_CRATE)>=0)
  assert.equal(job(F.SHIFT_STAGE),-1)
}
console.log('Different floors, escort, extraction under fire, hire, workshop, purchase and restock')

// Defeating the only raider leaves the real objective outstanding.
dock(4,F.START_SETTLERS)
launch(sign(true))
assert.equal(job(F.JOB_SIZE),1)
for(let n=0;n<150&&unit(12,F.HP)>0;n++){
  if(read(F.AUTOMATIC)||cell(12)<0||!game.act(F.ATTACK,active(),cell(12)))step()
}
assert.equal(unit(12,F.HP),0)
assert.equal(read(F.OUTCOME),F.ONGOING)
refused(F.RETURN_CREW)
reload()
assert.equal(game.voyageAuto(),1)
assert.equal(read(F.OUTCOME),F.VICTORY)
reload()

reload(escort)
turn(0,3)
act(F.RETREAT,active())
assert.equal(job(F.SHIFT_ACTION),F.JOB_NONE)
reload()
until(()=>read(F.OUTCOME)!==F.ONGOING)
assert.notEqual(read(F.OUTCOME),F.VICTORY)
act(F.RETURN_CREW)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
assert.equal(job(F.SHIFT_TOWN),-1)
reload()

const maps=new Set()
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  let won=0,underFire=0
  const trials=Number(process.env.SHIFT_WORLDS||50)
  for(const seed of starts31(game,F,F.JOB_SHIFT,n=>dock(n,origin),trials)){
    launch(sign())
    maps.add([read(F.LOCATION),job(F.SHIFT_LOWER),job(F.SHIFT_EXIT)].join('/'))
    reload()
    assert.equal(game.voyageAuto(),1,'autobattle '+[origin,seed])
    const result=read(F.OUTCOME)
    assert.ok(result)
    if(result===F.VICTORY){
      won++
      assert.equal(job(F.SHIFT_WORKERS),job(F.SHIFT_EXIT))
      assert.equal(game.readGame(F.LOG,0,F.EVENT),F.SHIFT_SAVED)
      if([12,13,14].some(i=>unit(i,F.HP)>0&&!unit(i,F.EVACUATED)))underFire++
    }
    reload()
    act(F.RETURN_CREW)
    reload()
    assert.equal(job(F.JOB_EVENT,0),result===F.VICTORY?F.JOB_RESCUED:F.JOB_FAILED)
  }
  console.log('Origin',origin,'won',won,'under fire',underFire,'lost',trials-won)
}
console.log('Shift26:',maps.size,'layouts;',reloads,'reloads')
