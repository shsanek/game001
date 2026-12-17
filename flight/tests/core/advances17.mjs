import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key), job=(id,key)=>g.readGame(F.JOB,id,key), ship=key=>g.readGame(F.SHIP,0,key)
const step=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
const load=data=>{
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.ok(save().equals(data),'binary round-trip v'+data[4])
}
const reload=()=>{
  const port=read(F.PORT_OPEN)
  load(save())
  if(port)step(F.PORT,1)
}
function first(id,seed=42) {
  assert.equal(g.startCampaign(seed,id),1)
  step(F.SELECT,0)
  while(ship(F.UNDERWAY))step(F.ADVANCE,3600)
  assert.equal(read(F.DOCKED),0)
  step(F.PORT,1)
}
function camp(){
  step(F.PORT,0)
  step(F.CAMP)
  while(read(F.CAMP_TICKS)>0)step(F.ADVANCE,3600)
  step(F.PORT,1)
}
const order=(action,id=job(-1,F.JOB_ID))=>step(F.JOB_ORDER,action,id)
const ledger=()=>assert.equal(read(F.CREDITS),read(F.INITIAL_FUNDS)+read(F.REWARDS)+read(F.SALES)
  -read(F.OUTLAY)-read(F.HIRING)-read(F.PAYROLL))

// Staying in port, cancelling all three contracts and camping used to
// finance a transport even after paying the crew every day.
for(let id=0;id<3;++id){
  first(id)
  for(let day=1;day<=6;day++){
    if(read(F.PROVISIONS)<read(F.FOOD_RATE)) step(F.BUY_CARGO,F.FOOD_PACK)
    for(let k=0;k<3;++k){
      const money=read(F.CREDITS),num=job(k,F.JOB_ID)
      // Twelve settlers draw the two-person patrol. Its bounty reflects
      // both opponents, even at the lowest danger rating.
      const advance=day===1&&k===0?(id===F.START_SETTLERS?147:110):0
      assert.equal(job(k,F.JOB_ADVANCE),advance)
      if(!advance)assert.equal(g.act(F.JOB_ORDER,F.JOB_EARLY,num,0),0)
      order(F.JOB_ACCEPT,num)
      assert.equal(job(-1,F.JOB_REFUND),advance)
      assert.equal(read(F.CREDITS),money+advance)
      order(F.JOB_CANCEL)
      assert.equal(job(0,F.JOB_EVENT),F.JOB_CANCELED)
      assert.equal(job(0,F.JOB_EVENT_CREDITS),advance)
      assert.equal(read(F.CREDITS),money)
      assert.equal(read(F.REWARDS),0)
      assert.equal(g.act(F.JOB_ORDER,F.JOB_CANCEL,num,0),0)
      ledger()
      reload()
    }
    if(day<6)camp()
  }
  if(id===F.START_FOUNDERS)assert.equal(read(F.CREDITS),530)
}

// Spending most of an advance cannot lock the player into a contract.
// After cancellation deliveries remain possible and pay in full.
first(F.START_FOUNDERS)
order(F.JOB_ACCEPT,job(F.JOB_ARCHIVE,F.JOB_ID))
assert.equal(job(-1,F.JOB_ADVANCE),255)
for(let i=3;i>0;--i)step(F.BUY_CARGO,64,304,i)
reload()
assert.equal(job(-1,F.JOB_REFUND),98)
order(F.JOB_CANCEL)
assert.equal(read(F.REWARDS),157)
assert.equal(read(F.CREDITS),0)
assert.equal(read(F.UNPAID),0)
ledger()
reload()
assert.equal(job(F.JOB_DELIVERY,F.JOB_ADVANCE),0)
order(F.JOB_MORE,job(F.JOB_DELIVERY,F.JOB_ID))
order(F.JOB_ACCEPT,job(F.JOB_DELIVERY,F.JOB_ID))
const total=job(-1,F.JOB_TOTAL)
assert.equal(job(-1,F.JOB_ADVANCE),0)
assert.equal(job(-1,F.JOB_DUE),total)
step(F.PORT,0)
step(F.SELECT,job(-1,F.JOB_TARGET)&255)
while(ship(F.UNDERWAY)){
  if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
  step(F.ADVANCE,3600)
}
step(F.PORT,1)
assert.ok(read(F.UNPAID)>0)
order(F.JOB_CLAIM)
assert.equal(read(F.REWARDS),157+total)
assert.equal(read(F.UNPAID),0)
ledger()
reload()

// Returning from a failed intercept preserves the original advance
// but does not restore eligibility for another one.
first(F.START_FOUNDERS)
const target=job(F.JOB_HUNT,F.JOB_TARGET)&255
order(F.JOB_ACCEPT,job(F.JOB_HUNT,F.JOB_ID))
step(F.PORT,0)
step(F.COURSE,Math.round(job(-1,F.JOB_X)*1000),Math.round(job(-1,F.JOB_Z)*1000))
const fleet=(id,key)=>g.readGame(F.FLEET,id,key)
for(let n=0;n<40&&fleet(-1,F.FLEET_PENDING)<0;n++){
  if(fleet(target,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==target)step(F.PURSUE,target)
  if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
  step(F.ADVANCE,3600)
}
assert.equal(fleet(-1,F.FLEET_PENDING),target)
step(F.INTERCEPT)
step(F.RETREAT,read(F.ACTIVE))
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.RETREATED)
step(F.RETURN_CREW)
assert.equal(job(-1,F.JOB_RENOWN),-90)
assert.equal(job(0,F.JOB_EVENT),F.JOB_FAILED)
assert.equal(read(F.REWARDS),110)
step(F.SELECT,0)
for(let n=0;n<40&&ship(F.UNDERWAY);n++){
  if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
  step(F.ADVANCE,3600)
}
step(F.PORT,1)
assert.equal(job(F.JOB_ARCHIVE,F.JOB_ADVANCE),0)
ledger()
reload()
console.log('Advances17: 54 cancellations, partial refund, zero cash, delivery, retreat and reload')
