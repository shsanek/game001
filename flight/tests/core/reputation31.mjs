import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
let g=current,loads=0,stale=0,malformed=0
const rep=(key,id=0)=>g.readGame(F.REPUTATION,id,key)
const score=id=>rep(F.REP_SCORE,id)
const all=fn=>Array.from({length:F.FCT_COUNT},(_,i)=>fn(i))
const job=(key,id=-1)=>g.readGame(F.JOB,id,key)
const story=(key,id=-1)=>g.readGame(F.STORY,id,key)
const faction=(id,key=F.FACTION_JOB)=>g.readGame(F.FACTION,id,key)
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const band=(i,k)=>g.readGame(F.FLEET,i,k),pending=()=>band(-1,F.FLEET_PENDING)
const trade=(i,k,kind=-1)=>g.readGame(F.TRADE,i+16*(kind+1),k)
const cargo=(id,key)=>g.readGame(F.CARGO,id,key)
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args+' in '+read(F.WORLD_SEED))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const deny=(...args)=>{
  const raw=save()
  assert.equal(g.act(...args),0,'expected refusal '+args)
  assert.deepEqual(save(),raw)
  stale++
}
function readSave(d){
  new Uint8Array(g.memory.buffer,g.savePtr(),d.length).set(d)
  return g.restoreCampaign(d.length,F.GALAXY)
}
function reload(d=save(),port=read(F.PORT_OPEN)){
  g=current
  g.start(73,F.ORBIT)
  assert.equal(readSave(d),d[4],'restore v'+d[4])
  assert.deepEqual(save(),d)
  if(port)send(F.PORT,1)
  ++loads
}
function tick(n=1800){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,n)
}
function jump(id){
  if(read(F.PORT_OPEN))send(F.PORT)
  send(F.TRANSFER,id)
  for(let n=0;n<40&&read(F.DESTINATION)>=0;n++)tick(3600)
  assert.equal(read(F.SYSTEM_ID),id)
}
function sail(id){
  if(read(F.PORT_OPEN))send(F.PORT)
  if(read(F.DOCKED)!==id)send(F.SELECT,id)
  for(let n=0;n<100;n++){
    if(pending()>=0){
      if(read(F.GROUND_PLANET)<0)return false
      send(F.AVOID)
    }
    if(!ship(F.UNDERWAY))break
    tick()
  }
  assert.equal(read(F.DOCKED),id)
  send(F.PORT,1)
  return true
}
function start(seed,system=0,port=0,origin=F.START_FOUNDERS){
  assert.ok(g.startCampaign(seed,origin))
  if(system)jump(system)
  assert.ok(sail(port))
}
function buy(kind){
  const n=read(F.DOCKED)
  const price=trade(n,F.BUY_PRICE,kind),lots=trade(n,F.STOCK,kind)
  send(F.BUY_CARGO,64+kind,price,lots)
  return price
}
function meet(i){
  const point=[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>Math.round(1000*band(i,k)))
  send(F.COURSE,...point)
  for(let n=0;n<50&&pending()<0;n++)tick(1200)
  return pending()===i
}
const finish=(action,id=job(F.JOB_ID))=>send(F.JOB_ORDER,action,id)
const offer=kind=>job(F.JOB_ID,kind)
const accept=kind=>finish(F.JOB_ACCEPT,offer(kind))
const quote=(key,kind=-1)=>all(id=>rep(key,(kind+1)*F.FCT_COUNT+id))
const sale=(i=0)=>send(F.SELL_CARGO,i,cargo(i,F.SERIAL))
const neutral=all(()=>0)
const office=F.FCT_SUPPLY
function camp(){
  send(F.PORT);send(F.CAMP)
  while(read(F.CAMP_TICKS)>0)tick(3600)
  send(F.PORT,1)
}
start(42)
const blank=save(),patrol=offer(F.JOB_HUNT)
assert.ok(patrol>0)
assert.deepEqual(all(score),neutral)
assert.equal(rep(F.REP_SCORE,-1),-1)
assert.equal(rep(F.REP_REASON,F.FCT_COUNT),-1)
assert.equal(job(F.JOB_RELATIONS),50)
assert.equal(faction(F.JOB_DELIVERY),office)
assert.equal(faction(F.JOB_HUNT),office)
assert.equal(quote(F.REP_FINISH,F.JOB_DELIVERY)[office],10)
assert.equal(quote(F.REP_CANCEL,F.JOB_DELIVERY)[office],-20)
assert.deepEqual(save(),blank)
const offerPrice=trade(4,F.BUY_PRICE,trade(4,F.PRODUCES))
const other=trade(2,F.BUY_PRICE,trade(2,F.PRODUCES))
accept(F.JOB_DELIVERY)
reload()
assert.deepEqual(all(score),neutral)
const signature=job(F.JOB_ID)
assert.equal(quote(F.REP_CANCEL)[office],-20)
finish(F.JOB_CANCEL)
deny(F.JOB_ORDER,F.JOB_CANCEL,signature)
assert.equal(job(F.JOB_RELATIONS),40)
assert.equal(score(office),-20)
assert.equal(rep(F.REP_DAY,office),read(F.WORLD_DAY))
assert.equal(rep(F.REP_REASON,office),F.REP_CANCELED)
assert.equal(rep(F.REP_ACCESS,F.JOB_ARCHIVE),0)
assert.equal(offer(F.JOB_ARCHIVE),-1)
deny(F.JOB_ORDER,F.JOB_ACCEPT,patrol)
assert.equal(offer(F.JOB_HUNT),-1)
assert.equal(offer(F.JOB_SHUTTLE),-1)
assert.equal(trade(2,F.BUY_PRICE,trade(2,F.PRODUCES)),other)
const surcharge=trade(4,F.BUY_PRICE,trade(4,F.PRODUCES))
assert.ok(surcharge>offerPrice)
const cost=buy(F.PHYTOGEL)
assert.ok(cargo(0,F.SELL_PRICE)<cost)
assert.equal(rep(F.REP_SHIPMENT,0),0)
sale()
assert.equal(score(office),-20)
reload()
camp();camp()
assert.equal(offer(F.JOB_HUNT),-1)
assert.ok(offer(F.JOB_SHUTTLE)>0)
play(g,F,F.STORY_WARDS)
assert.equal(score(office),-10)
assert.equal(rep(F.REP_ACCESS,F.JOB_ARCHIVE),1)
assert.ok(offer(F.JOB_HUNT)>0)
assert.equal(trade(4,F.BUY_PRICE,trade(4,F.PRODUCES)),offerPrice)
reload()
console.log('Real cancellation, closure, same-port resale, recovery via work. Remote store',offerPrice,surcharge,offerPrice)

// A delivered deficit shipment reopens the other contracts. A second
// unit of that same commodity earns cash only. The dock trust is stable.
start(77)
buy(F.PHYTOGEL);buy(F.PHYTOGEL)
assert.ok(sail(2))
camp()
const issuer=faction(F.JOB_ARCHIVE)
assert.equal(issuer,F.FCT_YARDS)
const download=offer(F.JOB_DOWNLOAD)
assert.ok(download>0)
accept(F.JOB_ARCHIVE);finish(F.JOB_CANCEL)
reload()
assert.equal(score(issuer),-20)
assert.equal(offer(F.JOB_DOWNLOAD),-1)
deny(F.JOB_ORDER,F.JOB_ACCEPT,download)
const trust=job(F.JOB_RELATIONS)
assert.equal(rep(F.REP_SHIPMENT,0),6)
deny(F.SELL_CARGO,1,cargo(0,F.SERIAL))
sale()
assert.equal(score(issuer),-14)
assert.equal(job(F.JOB_RELATIONS),trust)
assert.equal(rep(F.REP_SHIPMENT,0),0)
sale()
assert.equal(score(issuer),-14)
assert.equal(offer(F.JOB_DOWNLOAD),download)
accept(F.JOB_DOWNLOAD)
reload()
console.log('Restock',score(issuer),'port',trust,'same offer reopened',download)

// Giving the archive away affects two actual organisations and leaves
// the two local accounts to the port code.
start(30)
const away=job(F.JOB_TARGET,F.JOB_ARCHIVE)
const owner=faction(away,F.FACTION_PORT),origin=faction(F.JOB_ARCHIVE)
assert.notEqual(owner,origin)
const predicted=quote(F.REP_DONATE,F.JOB_ARCHIVE)
assert.equal(predicted[origin],-32)
assert.equal(predicted[owner],12)
accept(F.JOB_ARCHIVE)
jump(away>>16)
assert.ok(sail(away&255))
reload()
assert.deepEqual(quote(F.REP_DONATE),predicted)
finish(F.JOB_DONATE)
assert.deepEqual(all(score),predicted)
assert.equal(job(F.JOB_RELATIONS),65)
reload()
console.log('Archive',predicted)

// The relief shipment and an independent commercial contribution each
// require a genuinely needed product, no dialogue or fabricated reward.
start(1,3,8)
assert.equal(job(F.JOB_RELIEF,F.JOB_DELIVERY),1)
const relief=quote(F.REP_FINISH,F.JOB_DELIVERY)
const merchant=faction(F.JOB_DELIVERY)
const recipient=faction(job(F.JOB_TARGET,F.JOB_DELIVERY),F.FACTION_PORT)
assert.equal(relief[merchant],16)
assert.equal(relief[recipient],8)
const paid=buy(F.THERMOCLOTH)
const total=job(F.JOB_TOTAL,F.JOB_DELIVERY),amount=read(F.REWARDS)
accept(F.JOB_DELIVERY)
assert.ok(sail(1))
const signed=job(F.JOB_ID)
finish(F.JOB_CLAIM)
assert.equal(read(F.REWARDS),amount+total)
assert.deepEqual(all(score),relief)
deny(F.JOB_ORDER,F.JOB_CLAIM,signed)
assert.equal(rep(F.REP_SHIPMENT,0),8)
const bid=cargo(0,F.SELL_PRICE)
sale()
assert.equal(score(recipient),16)
assert.equal(trade(1,F.DEMAND,F.THERMOCLOTH),2)
assert.equal(read(F.REWARDS),amount+total)
reload()
console.log('Relief delivery',relief,'separate bill',paid,bid)

// All three outcomes in the same aid call, without editing the cargo,
// movement, staffing or amount of treatment.
for(const pick of [0,1,2]){
  start(22);play(g,F,F.STORY_WARDS)
  const id=F.STORY_WARDS
  const scene=key=>story(key,id)
  const act=action=>send(F.STORY_ORDER,id,scene(F.STORY_PHASE),action)
  const before=all(score)
  const village=faction(scene(F.STORY_FORK_SITE),F.FACTION_PORT)
  assert.notEqual(village,office)
  const expected=all(i=>rep(F.REP_STORY_A+pick,id*F.FCT_COUNT+i))
  assert.equal(expected[office],[12,8,18][pick])
  assert.equal(expected[village],[-12,10,10][pick])
  const outing=stage=>{
    assert.equal(scene(F.STORY_STAGE),stage)
    act(F.STORY_LAND)
    reload()
    assert.ok(g.voyageAuto())
    assert.equal(read(F.OUTCOME),F.VICTORY)
    send(F.RETURN_CREW)
    send(F.PORT,1)
    assert.equal(scene(F.STORY_STAGE),F.STORY_NO_STAGE)
    assert.ok(scene(F.STORY_SUPPLY_COUNT)>0)
    assert.deepEqual(all(score),before)
  }
  act(F.STORY_START)
  send(F.PORT);send(F.DESCEND)
  assert.ok(sail(1))
  outing(F.STORY_STAGE_BEDS)
  act([F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C][pick])
  assert.deepEqual(all(score),before)
  assert.ok(sail(0))
  send(F.PORT);send(F.ASCEND)
  if(pick===2){
    assert.ok(sail(scene(F.STORY_BRANCH_C)&255));outing(F.STORY_STAGE_RESERVE)
  }
  assert.ok(sail(0));act(F.STORY_CONTINUE)
  assert.deepEqual(all(score),before.map((n,i)=>n+expected[i]))
  assert.equal(rep(F.REP_TRADE,office),pick===1?0:10)
  deny(F.STORY_ORDER,id,scene(F.STORY_PHASE),F.STORY_CONTINUE)
  reload()
  console.log('Clinic outcome',pick,expected)
}

start(1)
play(g,F,F.STORY_CONVOY)
assert.equal(score(F.FCT_RAIDERS),-10)
assert.equal(rep(F.REP_PURSUIT),0)
reload()
jump(1);assert.ok(sail(0))
play(g,F,F.STORY_CONVOY)
assert.equal(score(F.FCT_RAIDERS),-20)
assert.equal(rep(F.REP_PURSUIT),12)
reload()

assert.ok(g.startCampaign(2,0))
assert.ok(meet(13))
const radio=save()
send(F.IRT_CLASH)
assert.equal(score(F.FCT_CHOIR),-24)
assert.equal(rep(F.REP_PASSAGE),-1)
deny(F.IRT_CLASH)
reload()
reload(radio,false)
send(F.IRT_REPLY,1)
assert.equal(score(F.FCT_CHOIR),12)
send(F.PURSUE,13);tick()
send(F.IRT_REPLY,1)
assert.equal(score(F.FCT_CHOIR),12)
reload()
const peace=save()
assert.equal(peace[4],70)
assert.equal(peace.readUInt32LE(peace.length-104),46)
for(const [word,n] of [[0,101],[1,F.REP_RAID],[2,11],[3,read(F.WORLD_DAY)+1]]){
  const corrupt=Buffer.from(peace)
  corrupt.writeInt32LE(n,corrupt.length-100+16*F.FCT_CHOIR+4*word)
  const hash=corrupt.subarray(0,-4).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261)
  corrupt.writeUInt32LE(hash,corrupt.length-4)
  assert.equal(readSave(corrupt),0)
  assert.deepEqual(save(),peace)
  malformed++
}
jump(1)
assert.ok(meet(13))
send(F.IRT_REPLY,1)
assert.equal(rep(F.REP_PASSAGE),1)
assert.equal(score(F.FCT_CHOIR),24)
reload()
jump(2)
assert.equal(meet(13),false)
assert.equal(pending(),-1)
assert.equal(band(13,F.FLEET_STATE),F.PATROLLING)
assert.equal(band(13,F.FLEET_PASS),0)
assert.equal(band(13,F.FLEET_VISITS),0)
send(F.PURSUE,13)
for(let i=0;i<30&&pending()<0;i++)tick()
assert.equal(pending(),13)
send(F.IRT_REPLY,1)
assert.equal(score(F.FCT_CHOIR),36)
reload()
console.log('Two lost pirate ships, failed negotiation, repeated hail and visits to three scout crews')

// Optional unmodified previous browser build. Old unsigned history stays
// neutral. Accept its original terms, and apply the first new decision.
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    g=old;start(42,0,0,origin)
    accept(F.JOB_DELIVERY)
    const keys=[F.JOB_ID,F.JOB_CLIENT,F.JOB_TARGET,F.JOB_DUE,F.JOB_TOTAL]
    const terms=keys.map(k=>job(k))
    reload()
    assert.deepEqual(keys.map(k=>job(k)),terms)
    assert.deepEqual(all(score),neutral)
    finish(F.JOB_CANCEL)
    assert.equal(score(office),-20)
    reload()
  }
}
console.log({loads,stale,malformed})
