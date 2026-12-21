import {signedJob31,starts31} from '../view/demand31.mjs'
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
const offer=k=>job(k,F.JOB_SALVAGE),data=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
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
  if(archive)return signedJob31(game,F,F.JOB_SALVAGE)
  const id=offer(F.JOB_ID),price=offer(F.JOB_TOTAL),before=read(F.CREDITS)
  assert.ok(id>0&&price>0)
  refused(F.JOB_ORDER,F.JOB_LAND,id)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(read(F.CREDITS),before+job(F.JOB_ADVANCE))
  assert.equal(job(F.JOB_TOTAL),price)
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  for(const cmd of [F.JOB_CLAIM,F.JOB_COLLECT,F.JOB_DONATE])refused(F.JOB_ORDER,cmd,id)
  return id
}
function launch(id){
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.OUTCOME),0)
  assert.equal(data()[4],57)
  assert.equal(job(F.DATA_CELL),-1)
  assert.equal(job(F.SHUTTLE_CRATE),-1)
}
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
const st=k=>[0,1,2].map(i=>job(k,i)),cells=()=>st(F.SALVAGE_CELL),carriers=()=>st(F.SALVAGE_CARRIER)
const hull=(k,i=-1)=>game.readGame(F.HULL,i,k)
function until(test){
  for(let n=0;n<200&&!read(F.OUTCOME)&&!test();n++)step()
  assert.ok(test(),'unreachable after '+read(F.REVISION)+' orders')
}
const turn=(i,r)=>until(()=>active()===i&&read(F.ROUND)===r)
const move=dest=>{
  const id=active()
  assert.ok(game.previewPath(id,dest),'go to '+dest)
  act(F.MOVE,id,dest)
  assert.equal(cell(id),dest)
}
function issue(a){
  const id=job(F.JOB_ID)
  if(a===F.JOB_SPLIT)assert.equal(job(F.SALVAGE_SPLIT),1)
  else assert.equal(job(F.SALVAGE_ACTION),a)
  refused(F.JOB_ORDER,a,id+1)
  act(F.JOB_ORDER,a,id)
  refused(F.JOB_ORDER,a,id)
  reload()
}
function fly(){
  if(!read(F.OUTCOME))issue(F.JOB_DEPART)
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(game.readGame(F.LOG,0,F.EVENT),F.SALVAGE_LEFT)
  const hold=job(F.SALVAGE_HOLD)
  assert.ok(hold)
  act(F.RETURN_CREW)
  refused(F.RETURN_CREW)
  assert.equal(job(F.JOB_EVENT,0),F.JOB_SALVAGED)
  assert.equal(job(F.SALVAGE_HOLD),hold)
  reload()
  act(F.PORT,1)
  refused(F.JOB_ORDER,F.JOB_LAND,job(F.JOB_ID))
  refused(F.JOB_ORDER,F.JOB_CLAIM,job(F.JOB_ID))
}
function redeem(i,install){
  const id=job(F.JOB_ID),credits=read(F.CREDITS),outlay=read(F.OUTLAY),rewards=read(F.REWARDS),sales=read(F.SALES)
  const action=install?F.JOB_SCRAP_FIT:F.JOB_SCRAP_SELL
  refused(F.JOB_ORDER,action,id+1,i)
  refused(F.JOB_ORDER,action,id,3)
  act(F.JOB_ORDER,action,id,i)
  assert.equal(read(F.OUTLAY),outlay)
  assert.equal(read(F.REWARDS),rewards)
  const cash=install?0:job(F.SALVAGE_PRICE,i)
  assert.equal(read(F.CREDITS),credits+cash)
  assert.equal(read(F.SALES),sales+cash)
  if(install)assert.equal(hull(F.MODULE_INSTALLED,i===2?F.QUARTERS:F.INFIRMARY),1)
  reload()
  act(F.PORT,1)
  for(const cmd of [F.JOB_SCRAP_SELL,F.JOB_SCRAP_FIT])refused(F.JOB_ORDER,cmd,id,i)
}
function claim(id){
  const before=read(F.CREDITS),due=job(F.JOB_DUE)
  act(F.JOB_ORDER,F.JOB_CLAIM,id)
  assert.equal(read(F.CREDITS),before+due)
  assert.equal(offer(F.JOB_ID),-1)
  refused(F.JOB_ORDER,F.JOB_CLAIM,id)
  refused(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,0)
  reload()
}
function tomorrow(){
  const day=read(F.WORLD_DAY)
  if(game.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT,0)
  for(let n=0;n<20&&read(F.WORLD_DAY)===day;n++)act(F.ADVANCE,3600)
  assert.equal(read(F.WORLD_DAY),day+1)
  act(F.PORT,1)
  const id=sign(true)
  launch(id)
  reload()
  until(()=>!read(F.AUTOMATIC))
  return id
}

if(process.argv[2]){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  for(const kind of [F.JOB_ARCHIVE,F.JOB_DOWNLOAD,F.JOB_SHUTTLE]){
    game=old
    dock(3)
    const id=job(F.JOB_ID,kind)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id)
    if(kind!==F.JOB_ARCHIVE)act(F.JOB_ORDER,F.JOB_LAND,id)
    const due=job(F.JOB_DUE)
    reload()
    assert.equal(job(F.JOB_ID),id)
    assert.equal(job(F.JOB_DUE),due)
    assert.equal(job(F.SALVAGE_PAD),-1)
    assert.equal(job(F.SALVAGE_RELATION),0)
    refused(F.JOB_ORDER,F.JOB_SPLIT,id)
  }
}

// A neutral encounter. The agreement is binding, but the rival still has
// to move the pump to its own shuttle. Watch both live carriers on reload.
dock(1)
let id=sign(true)
launch(id)
assert.deepEqual(cells(),[514,674,599])
invalid(40,5) // trust
invalid(36,65) // no manifest before a successful launch
invalid(32,1) // no agreement in the journal
invalid(28,9999)
invalid(24,0)
refused(F.JOB_ORDER,F.JOB_STOW,id)
refused(F.JOB_ORDER,F.JOB_DEPART,id)
issue(F.JOB_SPLIT)
assert.equal(job(F.SALVAGE_PACT),1)
move(514)
assert.equal(read(F.REMAINING_ACTION),F.JOB_STRIP)
issue(F.JOB_STRIP)
assert.equal(carriers()[0],2)
refused(F.JOB_ORDER,F.JOB_STOW,id)
const carrying=data()
invalid(24,1)
until(()=>game.readGame(F.LOG,0,F.EVENT)===F.SALVAGE_TAKEN&&active()===12)
assert.equal(carriers()[1],12) // visible over the loading screen
assert.equal(cells()[1],674)
assert.equal(cell(12),674)
reload()
assert.equal(job(F.SALVAGE_HOLD,1),0)
step()
assert.equal(carriers()[1],-2) // the walk takes the worker out of sight
assert.equal(cells()[1],-3)
assert.equal(cell(12),-1)
reload()
step()
assert.equal(job(F.SALVAGE_HOLD,1),2)
turn(2,2)
move(512)
issue(F.JOB_STOW)
assert.equal(job(F.SALVAGE_HOLD),1)
fly()
assert.equal(job(F.SALVAGE_RELATION),1)
refused(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,1)
redeem(0,true)
invalid(36,1|8|64|(2<<9)) // cannot also sell a part used on board
claim(id)

// The same artel keeps its word. This time the deep unit can be carried
// out without a fight. Both free fittings work after reloading the hull.
id=tomorrow()
issue(F.JOB_SPLIT)
assert.equal(job(F.SALVAGE_PACT),2)
turn(0,1);move(514)
turn(0,2);move(518)
turn(0,3);move(521)
issue(F.JOB_STRIP)
assert.equal(carriers()[2],0)
move(520)
turn(0,4);move(516)
turn(0,5);move(512)
issue(F.JOB_STOW)
assert.equal(read(F.ATTEMPTS),0)
fly()
const seats=read(F.ROSTER_LIMIT)
redeem(2,true)
assert.equal(read(F.ROSTER_LIMIT),seats+4)
assert.equal(hull(F.HULL_SPENT),0)
claim(id)
assert.equal(hull(F.MODULE_INSTALLED,F.QUARTERS),1)
assert.equal(hull(F.MODULE_INSTALLED,F.INFIRMARY),1)

// Sale and fitting are alternatives. A contested extraction has a
// different sequel. A day later the rivals attack from the first round.
dock(1)
id=sign(true)
launch(id)
turn(0,1);move(554)
turn(0,2);move(558)
turn(0,3);move(599)
refused(F.JOB_ORDER,F.JOB_SPLIT,id)
issue(F.JOB_STRIP)
assert.equal(job(F.SALVAGE_PACT),-2)
move(560)
turn(0,4);move(556)
turn(0,5);move(513)
turn(0,6);move(512)
issue(F.JOB_STOW)
fly()
assert.equal(job(F.SALVAGE_RELATION),-1)
assert.equal(job(F.SALVAGE_PRICE,2),740)
redeem(2,false)
assert.equal(hull(F.MODULE_INSTALLED,F.QUARTERS),0)
claim(id)
id=tomorrow()
assert.equal(job(F.SALVAGE_PACT),-1)
assert.equal(job(F.SALVAGE_SPLIT),0)
refused(F.JOB_ORDER,F.JOB_SPLIT,id)
until(()=>read(F.ATTEMPTS)>0)
reload()

// Panic or retreat drops the load. Refusing to leave on time never
// converts a component already in our hold into a campaign item.
reload(carrying)
act(F.RETREAT,active())
assert.equal(carriers()[0],-1)
reload()
until(()=>read(F.OUTCOME)!==0)
assert.notEqual(read(F.OUTCOME),F.VICTORY)
act(F.RETURN_CREW)
assert.equal(job(F.SALVAGE_HOLD),0)
reload(carrying)
turn(2,2);move(512)
issue(F.JOB_STOW)
until(()=>read(F.OUTCOME)!==0)
assert.equal(read(F.OUTCOME),F.RETREATED)
assert.equal(job(F.SALVAGE_EXPIRED),1)
reload()
id=job(F.JOB_ID)
act(F.RETURN_CREW)
reload()
act(F.PORT,1)
assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
assert.equal(job(F.SALVAGE_HOLD),0)
refused(F.JOB_ORDER,F.JOB_SCRAP_SELL,id,0)
refused(F.JOB_ORDER,F.JOB_CLAIM,id)

// Old sortie formats may be enclosed in the new campaign wrapper once
// the previous meeting created trust. Reverse the order of the contracts
// too, preserving the shift receipt inside the salvage envelope.
for(const shiftFirst of [true,false]){
  dock(1)
  if(shiftFirst){
    const shift=signedJob31(game,F,F.JOB_SHIFT)
    act(F.JOB_ORDER,F.JOB_LAND,shift)
    assert.ok(game.voyageAuto())
    assert.equal(read(F.OUTCOME),F.VICTORY)
    act(F.RETURN_CREW)
    act(F.PORT,1)
    act(F.JOB_ORDER,F.JOB_CLAIM,shift)
    reload()
    act(F.PORT,1)
  }
  id=sign(true)
  launch(id)
  reload()
  assert.ok(game.voyageAuto())
  fly()
  redeem(0,false)
  claim(id)
  act(F.PORT,1)
  const other=signedJob31(game,F,shiftFirst?F.JOB_SHUTTLE:F.JOB_SHIFT)
  act(F.JOB_ORDER,F.JOB_LAND,other)
  reload()
  assert.equal(data()[4],57)
  assert.equal(data().readUInt32LE(data().length-44),56)
}

for(const origin of [F.START_FOUNDERS,F.START_SETTLERS]){
  let success=0,stowed=0
  for(const seed of starts31(game,F,F.JOB_SALVAGE,n=>dock(n,origin),100)){
    if(seed===0)act(F.ARRANGE_ROLES)
    id=sign()
    launch(id)
    assert.ok(cells().every(i=>i>0)&&job(F.SALVAGE_PAD,1)>=0)
    assert.equal(new Set(cells()).size,3)
    reload()
    assert.ok(game.voyageAuto())
    if(job(F.SALVAGE_HOLD,1))stowed++
    if(read(F.OUTCOME)===F.VICTORY)success++
    reload()
    act(F.RETURN_CREW)
    reload()
    if(job(F.SALVAGE_HOLD)){
      act(F.PORT,1)
      redeem(0,seed%2===0)
      claim(id)
    }
  }
  assert.equal(success,100)
  assert.ok(stowed>40)
  console.log({origin,success,rivalStowed:stowed})
}
console.log('Salvage26: split, race, sale, fitting, trust, grudge, retreat, expiry, nested saves, 200 auto battles,',reloads,'reloads')
