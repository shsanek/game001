// Browser Wasm only, independent voyages by the founders. Offers are
// measured only at real docks reached without an intervening encounter.
import {dispatchPort} from './dispatch28.mjs'
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k),job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const port=(i,k)=>g.readGame(F.TILE,i,k),story=(i,k)=>g.readGame(F.STORY,i,k)
const trade=(i,k,kind=-1)=>g.readGame(F.TRADE,i+16*(kind+1),k)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
let refused=0,loads=0
function deny(...args){
  const before=save()
  assert.equal(g.act(...args),0,'accepted '+args)
  assert.ok(before.equals(save()))
  refused++
}
function load(data=save()){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.ok(data.equals(save()))
  loads++
}
function tick(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
function jump(seed,system,origin=F.START_FOUNDERS){
  assert.ok(g.startCampaign(seed,origin))
  if(system){
    act(F.TRANSFER,system)
    for(let n=0;n<40&&read(F.DESTINATION)>=0;++n)tick()
  }
  assert.equal(read(F.SYSTEM_ID),system)
}
function visit(i){
  if(pending())return false
  act(F.SELECT,i)
  for(let n=0;n<35&&ship(F.UNDERWAY);n++){
    if(pending())return false
    tick()
  }
  if(pending())return false
  assert.equal(read(F.DOCKED),i)
  act(F.PORT,1)
  return true
}
const quote=(i=-1)=>[F.JOB_ID,F.JOB_RATING,F.JOB_SIZE,F.JOB_TOTAL,F.JOB_ADVANCE,F.JOB_DUE,F.JOB_BASE].map(k=>job(k,i))
const city=F.JOB_URBAN
const tally=()=>({visits:0,specials:[0,0,0,0,0],risks:[0,0,0],prices:[],guards:0,relief:0})
const byState=Array.from({length:4},tally)
const districts=Array(8).fill(0),roles=new Set()
let skipped=0,starts=0
for(let d=0;d<8;d++){
  assert.equal(g.readGame(F.GAME,d,F.URBAN_AVAILABLE),1)
  assert.ok(g.startUrban(1,d,0))
  assert.equal(read(F.URBAN_KIND),d)
}
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  let wins=0
  for(let seed=1;seed<=36;seed++){
    jump(seed,0,origin)
    assert.ok(visit(0))
    assert.equal(port(0,F.WAR_STATE),F.WAR_INTACT)
    assert.equal(job(F.JOB_RATING,city),1)
    assert.equal(job(F.JOB_DISTRICTS,city)&0x4e,0)
    for(const i of [F.JOB_HUNT,F.JOB_DELIVERY,F.JOB_ARCHIVE,F.JOB_DOWNLOAD,F.JOB_SHUTTLE,F.JOB_SHIFT,F.JOB_SALVAGE,city])
      assert.ok(job(F.JOB_ID,i)>0)
    for(const i of [F.STORY_DEBT,F.STORY_WARDS])assert.equal(story(i,F.STORY_OFFERED),1)
    const id=job(F.JOB_ID,city)
    deny(F.JOB_ORDER,F.JOB_ACCEPT,id,1)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id,0)
    act(F.JOB_ORDER,F.JOB_LAND,id)
    assert.ok(g.voyageAuto())
    if(read(F.OUTCOME)===F.VICTORY)wins++
    else{
      assert.equal(seed,11)
      assert.equal(origin,F.START_SETTLERS)
      assert.equal(read(F.OUTCOME),F.RETREATED)
    }
    load()
    starts++
  }
  assert.ok(wins)
  console.log('Home city',origin,wins,'wins / 36')
}
const worlds=36
for(let seed=1;seed<=worlds;seed++){
  let coverage=0,visitedDistricts=0
  for(let system=0;system<7;system++){
    jump(seed,system)
    const entry=save()
    for(let i=0;i<9;i++){
      if(i)load(entry)
      const state=port(i,F.WAR_STATE),mask=port(i,F.WAR_DISTRICTS),dock=!!port(i,F.STATION)
      coverage|=mask
      if(dock)assert.equal(mask,0)
      else{
        assert.ok(mask>0&&mask<=255)
        assert.equal(!!(mask&2),state>=F.WAR_RAVAGED)
        if(!state)assert.equal(mask&0x4e,0)
        if(state===F.WAR_DEVASTATED)assert.equal(mask&0xb1,0)
      }
      const relief=trade(i,F.RELIEF_PRODUCT)
      if(!state)assert.equal(relief,-1)
      else{
        assert.ok(relief>=0&&relief!==trade(i,F.PRODUCES)&&relief!==trade(i,F.NEEDS))
        assert.equal(trade(i,F.DEMAND,relief),3)
        assert.ok(trade(i,F.SELL_PRICE,relief)>0)
      }
      if(!visit(i)){skipped++;continue}
      visitedDistricts|=mask
      const record=byState[state]
      record.visits++
      const wards=story(F.STORY_WARDS,F.STORY_OFFERED)
      assert.equal(wards,Number(state<F.WAR_DEVASTATED))
      if(!wards)deny(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
      const offered=k=>job(F.JOB_ID,k)>0
      assert.ok(offered(F.JOB_DELIVERY)&&offered(F.JOB_ARCHIVE))
      assert.equal(offered(F.JOB_DOWNLOAD),dock||state<F.WAR_DEVASTATED)
      assert.equal(offered(F.JOB_SHUTTLE),dock||state<F.WAR_DEVASTATED)
      assert.equal(offered(F.JOB_SHIFT),!dock&&state<F.WAR_DEVASTATED)
      assert.equal(offered(city),!dock)
      const offers=[offered(F.JOB_SHUTTLE),offered(F.JOB_SHIFT),offered(F.JOB_SALVAGE),wards,story(F.STORY_DEBT,F.STORY_OFFERED)]
      offers.forEach((v,n)=>record.specials[n]+=Number(v))
      if(job(F.JOB_RELIEF,F.JOB_DELIVERY)){
        const dest=job(F.JOB_TARGET,F.JOB_DELIVERY)&255
        assert.equal(trade(dest,F.RELIEF_PRODUCT),job(F.JOB_PRODUCT,F.JOB_DELIVERY))
        assert.equal(job(F.JOB_PREMIUM,F.JOB_DELIVERY),1)
        record.relief++
      }
      for(let kind=0;kind<=city;kind++){
        if(!offered(kind))continue
        const get=k=>job(k,kind)
        assert.equal(get(F.JOB_TOTAL),get(F.JOB_ADVANCE)+get(F.JOB_DUE))
        assert.equal(get(F.JOB_TOTAL),Math.round(get(F.JOB_BASE)*get(F.JOB_DANGER_PAY)*get(F.JOB_FAME_PAY)*get(F.JOB_RATE)))
        if(kind!==F.JOB_DELIVERY)assert.equal(get(F.JOB_WAR_RATE),4*get(F.JOB_WAR_STATE))
      }
      if(dock)continue
      const [id,risk,count,total,,,base]=quote(city)
      assert.equal(job(F.JOB_DISTRICTS,city),mask)
      assert.ok(mask&(1<<job(F.JOB_DISTRICT,city)))
      assert.equal(base,Math.floor((305+90*count)*(100+state*4)/100))
      assert.equal(count,risk+1)
      record.guards+=count
      record.risks[risk-1]++
      record.prices.push(total)
      for(let kind=-1;kind<=8;kind++){
        if(kind<0||kind>7||!(mask&(1<<kind))){
          deny(F.JOB_ORDER,F.JOB_ACCEPT,id,kind)
          continue
        }
        districts[kind]++
        const role=job(F.JOB_DISTRICT_ROLE,kind)
        assert.equal(role,[1,5].includes(kind)?F.RAIDER_MINER:[2,6].includes(kind)?F.RAIDER_ELECTRICIAN:F.RAIDER_STEVEDORE)
        if(roles.has(role))continue
        roles.add(role)
        const before=save(),terms=quote(city)
        act(F.JOB_ORDER,F.JOB_ACCEPT,id,kind)
        assert.deepEqual(quote(),terms)
        load()
        act(F.PORT,1)
        assert.equal(job(F.JOB_DISTRICT_ROLE),role)
        act(F.JOB_ORDER,F.JOB_LAND,id)
        assert.equal(read(F.URBAN_KIND),kind)
        load()
        load(before)
        act(F.PORT,1)
      }
    }
  }
  assert.equal(coverage,255,'all eight districts in world '+seed)
  assert.equal(visitedDistricts,255,'all eight districts reachable in world '+seed)
}
const averages=byState.map(({prices,guards,...record},state)=>{
  const n=prices.length
  prices.sort((a,b)=>a-b)
  const mean=Math.round(prices.reduce((a,b)=>a+b)/n)
  console.log({state,...record,cities:n,guards:+(guards/n).toFixed(2),mean,range:[prices[0],prices[n>>1],prices[n-1]]})
  assert.ok(n>40&&record.risks.every(Boolean))
  return mean
})
assert.ok(averages[3]>averages[0])
assert.ok(byState.some(r=>r.relief>0))
assert.ok(byState.every(r=>r.visits&&r.specials[4]===r.visits))
assert.ok(districts.every(Boolean))
assert.equal(roles.size,3)
console.log({worlds,starts,districts,skipped,refused,loads})
// Buy a real lot, sign a relief delivery and visit the buyer. Check
// the signed premium, the independent market and the per-day counter.
jump(1,3)
assert.ok(visit(8))
const kind=F.THERMOCLOTH
assert.equal(job(F.JOB_RELIEF,F.JOB_DELIVERY),1)
assert.equal(job(F.JOB_TARGET,F.JOB_DELIVERY)&255,1)
const buy=trade(8,F.BUY_PRICE,kind),quantity=trade(8,F.STOCK,kind)
act(F.BUY_CARGO,64+kind,buy,quantity)
const terms=quote(F.JOB_DELIVERY)
act(F.JOB_ORDER,F.JOB_ACCEPT,terms[0])
load()
assert.ok(visit(1))
assert.deepEqual(quote(),terms)
act(F.JOB_ORDER,F.JOB_CLAIM,terms[0])
deny(F.JOB_ORDER,F.JOB_CLAIM,terms[0])
const price=g.readGame(F.CARGO,0,F.SELL_PRICE)
assert.ok(price>buy)
act(F.SELL_CARGO,0,g.readGame(F.CARGO,0,F.SERIAL))
load()
assert.equal(trade(1,F.DEMAND,kind),2)
console.log('Relief delivery 1/3/8 -> 1', {buy,price,reward:terms[3]})
// Optional previous browser bundle. No new order can be placed in the
// old district, but an order already paid for must remain playable.
const previous=process.argv.slice(2).find(arg=>arg!=='--battles')
if(previous){
  const old=instance(previous)
  for(const kind of [F.JOB_HUNT,F.JOB_ARCHIVE,F.JOB_DELIVERY,F.JOB_DOWNLOAD,F.JOB_SHUTTLE,F.JOB_SHIFT,F.JOB_SALVAGE,city]){
    g=old
    jump(1,2)
    assert.ok(visit(0))
    const id=job(F.JOB_ID,kind)
    if(kind===city&&id<0)continue
    act(F.JOB_ORDER,F.JOB_ACCEPT,id,0)
    const oldTerms=quote(),data=save()
    g=current
    load(data)
    assert.deepEqual(quote(),oldTerms)
    assert.equal(job(F.JOB_WAR_STATE),-1)
    act(F.PORT,1)
    if(kind>=F.JOB_DOWNLOAD){
      act(F.JOB_ORDER,F.JOB_LAND,id)
      load()
      assert.ok(g.voyageAuto())
      load()
      act(F.RETURN_CREW)
    }else act(F.JOB_ORDER,F.JOB_CANCEL,id)
  }
  // Pre-dispatch urban contracts can include ruins on a now-intact
  // planet. Honour the original location and rate after migrating.
  g=old
  jump(1,0)
  assert.ok(visit(0))
  const id=job(F.JOB_ID,city)
  if(id>0){
    act(F.JOB_ORDER,F.JOB_ACCEPT,id,1)
    const terms=quote(),data=save()
    g=current
    load(data)
    assert.equal(job(F.JOB_DISTRICT),1)
    assert.deepEqual(quote(),terms)
    act(F.PORT,1)
    act(F.JOB_ORDER,F.JOB_LAND,id)
    assert.equal(read(F.URBAN_KIND),1)
    load()
    assert.ok(g.voyageAuto())
    load()
  }
  g=current
  console.log('Signed jobs imported from',previous)
}

// Optional longer check. These are fresh crews, without recruitment or
// a single purchased upgrade. Defeat is possible, a stalled battle isn't.
if(process.argv.includes('--battles')){
  for(let district=0;district<8;district++){
    let wins=0,defeat=0,retreat=0,identified=0
    for(let seed=1;seed<=worlds;seed++){
      const route=dispatchPort(g,F,seed,district)
      const [id,risk,guards,total]=quote(city)
      const preview=job(F.JOB_DISTRICT_ROLE,district)
      act(F.JOB_ORDER,F.JOB_ACCEPT,id,district)
      act(F.JOB_ORDER,F.JOB_LAND,id)
      assert.equal(read(F.URBAN_KIND),district)
      load()
      assert.ok(g.voyageAuto(),'autopilot '+[seed,district])
      load()
      const role=g.readGame(F.UNIT,read(F.BATTLE_LIMIT)+guards-1,F.FOE_ROLE)
      if(role>=0){
        assert.equal(role,preview)
        identified++
      }
      if(read(F.OUTCOME)===F.DEFEAT){defeat++;continue}
      if(read(F.OUTCOME)===F.RETREATED){retreat++;continue}
      assert.equal(read(F.OUTCOME),F.VICTORY)
      act(F.RETURN_CREW)
      act(F.PORT,1)
      const before=read(F.CREDITS),due=job(F.JOB_DUE)
      act(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.CREDITS),before+due)
      load()
      if(!wins++)console.log('First win',{district,seed,...route,risk,guards,total})
    }
    assert.ok(wins&&identified)
    console.log({district,wins,defeat,retreat,identified})
  }
}
