import {dock31} from './dock31.mjs'
// The packaged game in a fresh Wasm instance for each run. UI handlers open
// the claim. Direct orders also try stale, remote and repeated submissions.
import {runInNewContext} from 'node:vm'
import {readFileSync as file} from 'node:fs'
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'
let loads=0,denied=0
const nodes=el=>[el,...el.children.flatMap(nodes)]
for(const [origin,hull,sale,branch] of [
  ['Founders','Веспер','',0],['Founders','Веспер','',1],
  ['Founders','Веспер','before',0],['Founders','Веспер','during',1],
  ['Couriers','Стриж','',0],['Settlers','Аргос','',1]
]){
  const storage=new Map()
  const {game:g,F,$,click,paint,snapshot,read}=loadPage(1280,800,true,'',true,()=>17,storage)
  const id=F.STORY_DEBT,get=k=>g.readGame(F.STORY,id,k),job=(k,n=-1)=>g.readGame(F.JOB,n,k)
  const ship=k=>g.readGame(F.SHIP,0,k),own=()=>g.readGame(F.HULL,-1,F.HULL_ID)
  const act=(...args)=>assert.equal(g.act(...args),1,'order '+args)
  const blocked=(...args)=>{
    const data=snapshot()
    assert.equal(g.act(...args),0,'expected refusal '+args)
    assert.deepEqual(snapshot(),data)
    denied++
  }
  function restore(data,expected=data[4]){
    new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
    assert.equal(g.restoreCampaign(data.length,F.GALAXY),expected,'load '+get(F.STORY_PHASE))
  }
  function load(data=snapshot()){
    g.start(73,F.ORBIT)
    restore(data)
    assert.deepEqual(snapshot(),data)
    if(read(F.DOCKED)>=0)act(F.PORT,1)
    loads++
  }
  function corrupt(repaid){
    const data=snapshot(),bad=Buffer.from(data)
    // The v57 salvage envelope wraps v61, which preserves the position
    // of the repayment relative to the pilot training records.
    assert.equal(data[4],57)
    assert.equal(data.readInt32LE(data.length-44),61)
    const offset=bad.length-40-4*(3+28*(4+F.FLIGHT_PROGRAMS))
    assert.equal(bad.readInt32LE(offset),0)
    bad.writeInt32LE(repaid,offset)
    const checksum=bad.subarray(0,-4).reduce((h,c)=>Math.imul(h^c,16777619)>>>0,2166136261)
    bad.writeUInt32LE(checksum,bad.length-4)
    restore(bad,0)
    assert.deepEqual(snapshot(),data)
  }
  function fly(uid,reload=true){
    if(read(F.PORT_OPEN))act(F.PORT,0)
    const start=read(F.WORLD_TICKS)
    assert.equal(read(F.CAN_DEPART),1)
    act(F.SELECT,uid&255)
    assert.ok(ship(F.UNDERWAY))
    if(reload)load()
    for(let n=0;n<100&&ship(F.UNDERWAY);n++){
      if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
        dock31(g,F)
        assert.ok(g.voyageAuto())
        assert.equal(read(F.OUTCOME),F.VICTORY)
        act(F.RETURN_CREW)
        continue
      }
      assert.equal(g.readGame(F.FLEET,-1,F.FLEET_PENDING),-1)
      if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
      act(F.ADVANCE,1800)
    }
    assert.ok(read(F.WORLD_TICKS)>start)
    assert.equal(read(F.DOCKED),uid&255)
    act(F.PORT,1)
  }
  const route=()=>{
    assert.equal(job(F.JOB_GOAL),get(F.STORY_GOAL))
    assert.equal(get(F.STORY_HERE),0)
    fly(job(F.JOB_GOAL))
    assert.equal(get(F.STORY_HERE),1)
    assert.equal(job(F.JOB_ACTION),F.JOB_STORY)
    load()
  }
  const step=(p,a,next)=>{
    act(F.STORY_ORDER,id,p,a)
    assert.equal(get(F.STORY_PHASE),next)
    blocked(F.STORY_ORDER,id,p,a)
    load()
  }
  const buy=()=>{
    act(F.BUY_HULL,F.SWIFT,0)
    assert.equal(own(),F.SWIFT)
    blocked(F.BUY_HULL,F.SWIFT,0)
  }
  click('titleNew');click('origin'+origin);click('startWorld')
  fly(0,false)
  const initial=own()
  if(sale==='before')buy()
  assert.equal(get(F.STORY_OFFERED),0)
  play(g,F,F.STORY_DEBT)
  if(sale==='before'){
    // A closed follow-up cannot re-open when the deed changes hands.
    play(g,F,F.STORY_CONVOY)
    act(F.STORY_ORDER,F.STORY_CONVOY,F.STORY_NEW,F.STORY_GIVE_UP)
    assert.equal(snapshot()[4],57)
    load()
  }
  const earned=read(F.REWARDS)
  assert.equal(get(F.STORY_OFFERED),1)
  paint();click('dock');click('portOrders')
  const rows=name=>nodes($('portJobs')).filter(e=>e.className===name)
  const card=rows('jobChoice').find(item=>item.getAttribute('data-story')===id&&item.innerHTML.includes('спор о продаже «'+hull+'»'))
  assert.ok(card)
  const cash=read(F.CREDITS),offer=snapshot()
  card.onclick()
  assert.ok(rows('jobBody')[0].innerHTML.includes('„'+hull+'“'))
  assert.equal(rows('jobBody')[0].innerHTML.includes('на верфь'),sale==='before')
  assert.deepEqual(snapshot(),offer)
  rows('jobMain')[0].onclick()
  assert.equal(get(F.STORY_PHASE),F.STORY_SCAN)
  assert.equal(get(F.DEBT_ARCHIVE),get(F.STORY_GOAL))
  assert.equal(new Set([get(F.STORY_ISSUER),get(F.DEBT_ARCHIVE),get(F.STORY_FORK_SITE)]).size,3)
  assert.equal(read(F.CREDITS),cash)
  assert.equal(snapshot()[4],57)
  load()
  blocked(F.STORY_ORDER,id,F.STORY_NEW,F.STORY_START)
  blocked(F.STORY_ORDER,id,F.STORY_SCAN,F.STORY_CONTINUE)
  blocked(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
  blocked(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID,F.JOB_DELIVERY))
  if(sale==='during')buy()
  route()
  blocked(F.STORY_ORDER,id,F.STORY_SCAN,F.STORY_CHOOSE_A)
  blocked(F.STORY_ORDER,id,F.STORY_SCAN,F.STORY_CONTINUE)
  assert.equal(get(F.STORY_STAGE),F.STORY_STAGE_PAPERS)
  assert.equal(get(F.DEBT_DEADLINE),sale?5:6)
  act(F.STORY_ORDER,id,F.STORY_SCAN,F.STORY_LAND)
  if(origin==='Couriers'){
    for(const to of [554,437,473]){
      for(let n=0;n<40&&read(F.ACTIVE)!==0;n++)act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
      act(F.MOVE,0,to)
      act(F.JOB_ORDER,to===473?F.JOB_LIFTOFF:F.JOB_PICKUP,get(F.STORY_SOURCE))
      if(to===437)act(F.JOB_ORDER,F.JOB_CALL,get(F.STORY_SOURCE))
      if(to!==473)act(F.END_TURN,0)
    }
  }else assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  act(F.RETURN_CREW)
  assert.equal(get(F.DEBT_PROOF),2)
  assert.equal(get(F.STORY_PHASE),F.STORY_FORK)
  assert.equal(read(F.REWARDS),earned)
  load()
  assert.equal(get(F.STORY_GOAL),get(F.STORY_FORK_SITE))
  blocked(F.STORY_ORDER,id,F.STORY_FORK,F.STORY_CHOOSE_B)
  route()
  blocked(F.STORY_ORDER,id,F.STORY_FORK,F.STORY_CHOOSE_C)
  const chosen=branch?F.STORY_RIGHT:F.STORY_LEFT
  step(F.STORY_FORK,branch?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A,chosen)
  assert.equal(get(F.STORY_GOAL),get(F.STORY_ISSUER))
  blocked(F.STORY_ORDER,id,chosen,F.STORY_CONTINUE)
  const decision=snapshot()
  step(chosen,F.STORY_GIVE_UP,F.STORY_CANCELLED)
  assert.equal(read(F.REWARDS),earned)
  assert.equal(get(F.DEBT_BALANCE),0)
  assert.equal(job(F.JOB_SETTLEMENT,F.JOB_DELIVERY),0)
  blocked(F.STORY_ORDER,id,F.STORY_NEW,F.STORY_START)
  load(decision)
  route()
  assert.equal(read(F.REWARDS),earned)
  assert.equal(get(F.DEBT_BALANCE),0)
  const promised=get(branch?F.STORY_PAY_B:F.STORY_PAY_A)
  step(chosen,F.STORY_CONTINUE,branch?F.STORY_END_B:F.STORY_END_A)
  if(sale==='before')assert.equal(g.readGame(F.STORY,F.STORY_CONVOY,F.STORY_PHASE),F.STORY_CANCELLED)
  assert.equal(own(),sale?F.SWIFT:initial)
  assert.equal(read(F.REWARDS),earned+promised)
  assert.equal(get(F.DEBT_BALANCE),branch?240:0)
  assert.equal(get(F.STORY_ACTIVE),-1)
  corrupt(-1);corrupt(branch?241:1)
  if(origin!=='Founders'||sale)continue

  // Cancelling an ordinary trip can only return its advance. The agreement
  // with the clerk is untouched until a genuine claim at the destination.
  function shipment(){
    for(let n=0;n<20&&(job(F.JOB_ID,F.JOB_DELIVERY)<1);n++){
      const day=read(F.WORLD_DAY)
      act(F.PORT,0)
      while(read(F.WORLD_DAY)===day){if(ship(F.PAUSED))act(F.PAUSE_FLIGHT);act(F.ADVANCE,1000)}
      act(F.PORT,1)
    }
    assert.ok(job(F.JOB_ID,F.JOB_DELIVERY)>0)
  }
  const ending=snapshot()
  shipment()
  const first=job(F.JOB_ID,F.JOB_DELIVERY)
  act(F.JOB_ORDER,F.JOB_ACCEPT,first)
  act(F.JOB_ORDER,F.JOB_CANCEL,first)
  load()
  assert.equal(get(F.DEBT_BALANCE),branch?240:0)
  assert.equal(read(F.REWARDS),earned+promised)
  load(ending)
  // A cheap local courier run earns just 59 at delivery. The port bonus
  // does not extend to its neighbouring towns. The clerk takes at most
  // half, rounded down, and the second story uses its own receipt.
  act(F.PORT,0)
  act(F.DESCEND)
  fly(1)
  const localOrder=job(F.JOB_ID,F.JOB_DELIVERY)
  act(F.JOB_ORDER,F.JOB_ACCEPT,localOrder)
  assert.equal(job(F.JOB_SETTLEMENT),branch?-29:0)
  assert.equal(job(F.JOB_DUE),branch?30:59)
  assert.equal(job(F.JOB_GOAL)&255,2)
  fly(2)
  act(F.JOB_ORDER,F.JOB_CLAIM,localOrder)
  load()
  assert.equal(get(F.DEBT_BALANCE),branch?211:0)
  act(F.STORY_ORDER,F.STORY_SALT,F.STORY_NEW,F.STORY_START)
  load()
  assert.equal(get(F.STORY_ACTIVE),F.STORY_SALT)
  assert.equal(get(F.DEBT_BALANCE),branch?211:0)
  load(ending)
  let settled=0
  for(let leg=0;leg<4;leg++){
    shipment()
    const quote=k=>job(k,F.JOB_DELIVERY),order=quote(F.JOB_ID)
    const delta=quote(F.JOB_SETTLEMENT),advance=quote(F.JOB_ADVANCE),due=quote(F.JOB_DUE)
    const balance=get(F.DEBT_BALANCE),income=read(F.REWARDS)
    assert.equal(quote(F.JOB_TOTAL),advance+due)
    assert.equal(delta,branch?(leg<3?-80:0):leg%2?0:60)
    act(F.JOB_ORDER,F.JOB_ACCEPT,order)
    blocked(F.JOB_ORDER,F.JOB_CLAIM,order)
    load()
    assert.equal(job(F.JOB_SETTLEMENT),delta)
    assert.equal(read(F.REWARDS),income+advance)
    assert.equal(get(F.DEBT_BALANCE),balance)
    fly(job(F.JOB_GOAL))
    assert.equal(job(F.JOB_DUE),due)
    assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
    act(F.JOB_ORDER,F.JOB_CLAIM,order)
    blocked(F.JOB_ORDER,F.JOB_CLAIM,order)
    load()
    assert.equal(read(F.REWARDS),income+advance+due)
    assert.equal(job(F.JOB_EVENT_CREDITS,0),due)
    assert.equal(get(F.STORY_RESALE),0)
    assert.equal(get(F.DEBT_BALANCE),balance+Math.min(0,delta))
    settled+=delta
  }
  assert.equal(settled,branch?-240:120)
  assert.equal(get(F.DEBT_BALANCE),0)
}
console.log('Debt25 · three origins, yard trade before/during, both endings, 10 deliveries, '+loads+' reloads, '+denied+' rejected orders')
