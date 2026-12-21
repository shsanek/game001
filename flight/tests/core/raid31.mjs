// Browser Wasm. Supply the preceding game.wasm to migrate old signed
// hunts and a previously scanned sector. No debug commands or injected units.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0,stale=0,bad=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const band=(i,k)=>g.readGame(F.FLEET,i,k),pending=()=>band(-1,F.FLEET_PENDING)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k),bid=k=>job(k,F.JOB_HUNT)
const here=()=>[ship(F.SHIP_X),ship(F.SHIP_Z)],now=()=>read(F.WORLD_TICKS)
const target=i=>[band(i,F.FLEET_X),band(i,F.FLEET_Z)]
const waypoint=(i=-1)=>[F.JOB_X,F.JOB_Z].map(k=>job(k,i))
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args+' in '+read(F.WORLD_SEED))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function restore(data=save()){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(save(),data)
  ++loads
}
function tick(n=3600){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,n)
}
function orbit(port){
  send(F.SELECT,port)
  for(let n=0;n<40&&ship(F.UNDERWAY)&&pending()<0;n++)tick()
  if(pending()>=0)return false
  assert.equal(read(F.DOCKED),port)
  send(F.PORT,1)
  return true
}

const raid=k=>job(k,F.JOB_RAID),rep=(k,id)=>g.readGame(F.REPUTATION,id,k)
const order=(act,id)=>send(F.JOB_ORDER,act,id)
const deny=(act,id)=>{
  const before=save()
  assert.equal(g.act(F.JOB_ORDER,act,id),0)
  assert.deepEqual(save(),before)
  ++stale
}
function stamp(bytes){
  let sum=2166136261
  for(const n of bytes.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  return bytes
}
function altered(bytes){
  stamp(bytes)
  const before=save()
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),0)
  assert.deepEqual(save(),before)
  ++bad
}
function tamper(){
  const src=save(),key=Buffer.alloc(8)
  key.writeInt32LE(job(F.JOB_ID))
  key.writeInt32LE(job(F.JOB_TARGET),4)
  const at=src.indexOf(key)
  assert.ok(at>0)
  for(const [offset,mask] of [[4,1],[20,1],[20,4],[20,32],[20,512],[20,1024],[20,2048]]){
    const bytes=Buffer.from(src)
    bytes.writeUInt32LE(src.readUInt32LE(at+offset)^mask,at+offset)
    altered(bytes)
  }
}
function start(seed,port=0,origin=0){
  assert.ok(g.startCampaign(seed,origin))
  assert.ok(orbit(port))
}
const course=point=>send(F.COURSE,...point.map(x=>Math.round(x*1000)))
function fly(){
  for(let n=0;n<40&&ship(F.UNDERWAY)&&pending()<0;n++)tick()
}
function day(){
  send(F.PORT)
  send(F.CAMP)
  while(read(F.CAMP_TICKS)>0)send(F.ADVANCE,3600)
  send(F.PORT,1)
}
function recon(seed=3){
  start(seed)
  assert.ok(bid(F.JOB_ID)>0&&raid(F.JOB_ID)<0)
  assert.equal(band(0,F.FLEET_BASE),0)
  assert.equal(band(0,F.FLEET_DISABLED),-1)
  assert.equal(bid(F.JOB_SCOUT),bid(F.JOB_CLIENT))
  const p=[bid(F.JOB_SCOUT_X),bid(F.JOB_SCOUT_Z)],time=now()
  send(F.PORT)
  course(p)
  fly()
  assert.ok(now()>time&&job(F.JOB_ID)<0)
  assert.equal(band(0,F.FLEET_BASE),1)
  assert.equal(job(F.JOB_RAID_PORT)&255,0)
  restore()
  assert.ok(orbit(0))
  assert.equal(raid(F.JOB_NEED),F.NEED_RAID)
  assert.equal(raid(F.JOB_TARGET),band(0,F.FLEET_UID))
  assert.equal(bid(F.JOB_SCOUT),-1)
  return raid(F.JOB_ID)
}
function sign(){
  const before=save(),id=raid(F.JOB_ID),uid=raid(F.JOB_TARGET),i=uid&255
  const place=waypoint(F.JOB_RAID),guard=target(i),cash=read(F.CREDITS),pay=raid(F.JOB_TOTAL)
  assert.ok(id>0&&pay>0)
  assert.deepEqual(place,[band(i,F.FLEET_BASE_X),band(i,F.FLEET_BASE_Z)])
  assert.equal(band(i,F.FLEET_RESULT),F.ONGOING)
  assert.equal(band(i,F.FLEET_DISABLED),0)
  assert.deepEqual(before,save())
  deny(F.JOB_EARLY,id)
  order(F.JOB_ACCEPT,id)
  assert.equal(job(F.JOB_DUE),pay)
  assert.equal(read(F.CREDITS),cash)
  assert.deepEqual(waypoint(),place)
  assert.deepEqual(target(i),guard)
  assert.equal(band(i,F.FLEET_CONTRACT),-1)
  deny(F.JOB_ACCEPT,id)
  deny(F.JOB_LAND,id)
  deny(F.JOB_CLAIM,id)
  send(F.PORT)
  restore()
  return id
}
function land(id){
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  assert.ok(read(F.DOCKED)<0&&!ship(F.UNDERWAY)&&pending()<0)
  deny(F.JOB_LAND,id+1)
  restore()
  order(F.JOB_LAND,id)
  assert.equal(read(F.SITE),F.DECK)
  assert.equal(read(F.DECK_MODEL),F.DECK_STATION)
  assert.equal(job(F.DATA_ENTRANTS),job(F.JOB_SIZE)/job(F.JOB_WAVES))
  assert.ok(job(F.DATA_CELL)>=0&&job(F.DATA_GATE_A)!==job(F.DATA_GATE_B))
  deny(F.JOB_LAND,id)
  deny(F.JOB_CONNECT,id)
  restore()
}
const id=recon(),desk=save(),pay=raid(F.JOB_TOTAL)
const issuer=rep(F.REP_CLIENT,F.JOB_RAID)
order(F.JOB_DECLINE,id)
deny(F.JOB_ACCEPT,id)
restore()
send(F.PORT,1)
assert.ok(raid(F.JOB_ID)<0)
day()
assert.ok(raid(F.JOB_ID)>id)
deny(F.JOB_ACCEPT,id)
restore(desk)
send(F.PORT,1)
assert.equal(sign(),id)
send(F.PORT,1)
order(F.JOB_CANCEL,id)
day()
assert.equal(rep(F.REP_SCORE,issuer),-20)
assert.equal(rep(F.REP_ACCESS,F.JOB_RAID),0)
assert.equal(raid(F.JOB_ID),-1)
assert.equal(band(0,F.FLEET_DISABLED),0)
restore(desk)
send(F.PORT,1)
order(F.JOB_MORE,id)
assert.equal(raid(F.JOB_TALKS),1)
restore()
send(F.PORT,1)
assert.equal(raid(F.JOB_TALKS),1)
sign()
restore(desk)
send(F.PORT,1)
sign()
tamper()
const departure=save(),origin=here(),time=now(),fee=read(F.REWARDS),place=waypoint()
deny(F.JOB_LAND,id)
send(F.DESCEND)
deny(F.JOB_LAND,id)
send(F.ASCEND)
restore(departure)
course(place)
tick(875)
tick(875)
assert.ok(ship(F.UNDERWAY))
assert.notDeepEqual(here(),origin)
assert.deepEqual(waypoint(),place)
deny(F.JOB_LAND,id)
restore()
fly()
assert.deepEqual(waypoint(),place)
assert.notDeepEqual(target(0),place)
const elapsed=now()-time,site=here(),patrol=target(0),docked=save()
assert.ok(elapsed>100&&Math.hypot(site[0]-place[0],site[1]-place[1])<.001)
// Unsigned and signed flights: an identical path, time and patrol position.
restore(desk)
course(place)
fly()
assert.equal(now()-time,elapsed)
assert.deepEqual(here(),site)
assert.deepEqual(target(0),patrol)
deny(F.JOB_LAND,id)
restore(docked)
const risk=()=>[2,8].map(i=>g.readGame(F.FORECAST,i,F.ROUTE_RISK))
const before=risk()
land(id)
tamper()
const battle=save()
// Move the physical anchor and its latest course log together. This is a
// valid navigation snapshot a quarter unit away, but cannot host a battle.
function shifted(src){
  const bytes=Buffer.from(src),point=Buffer.alloc(16)
  site.forEach((v,i)=>point.writeDoubleLE(v,8*i))
  const at=bytes.indexOf(point),x=site[0]+.25
  assert.ok(at>=16&&bytes.indexOf(point,at+16)===at+32)
  const rev=bytes.readUInt32LE(at-12),last=at+56+20*(rev%32)
  assert.equal(bytes.readUInt32LE(last),rev)
  bytes.writeDoubleLE(x,at)
  bytes.writeDoubleLE(x,at+32)
  bytes.writeInt32LE(Math.round(x*1000),last+12)
  return stamp(bytes)
}
restore(shifted(docked))
assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
deny(F.JOB_LAND,id)
altered(shifted(battle))
restore(battle)
const actor=()=>read(F.ACTIVE),next=()=>send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor())
const cell=i=>g.readGame(F.UNIT,i,F.CELL)
const exit=()=>{
  restore()
  send(F.RETURN_CREW)
  assert.deepEqual(here(),site)
  assert.equal(now()-time,elapsed)
  assert.equal(read(F.REWARDS),fee)
  deny(F.JOB_CLAIM,id)
  restore()
}
function loss(outcome){
  assert.equal(read(F.OUTCOME),outcome)
  exit()
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
  assert.equal(band(0,F.FLEET_DISABLED),0)
  assert.equal(band(0,F.FLEET_RESULT),F.ONGOING)
  assert.deepEqual(target(0),patrol)
  assert.deepEqual(risk(),before)
}
send(F.RETREAT,actor())
assert.ok(g.voyageAuto())
loss(F.RETREATED)
restore(battle)
// Closing in on the armed sentry without firing leads to a genuine defeat.
const path=[[],[435,434,514],[477,438,437],[402,479,439]]
for(let n=0;n<350&&!read(F.OUTCOME);n++){
  const i=actor(),round=read(F.ROUND)
  if(!read(F.AUTOMATIC)){
    if(round<=3)send(F.MOVE,i,path[round][i])
    else if(cell(i)!==479){
      for(let d=0;d<6;d++)if(g.act(F.MOVE,i,g.neighbor(job(F.DATA_CELL),d)))break
    }
  }
  if(!read(F.OUTCOME))next()
}
loss(F.DEFEAT)
restore(battle)
// Shoot the guard, occupy the real relay, then bring the reserve through
// the marked hatch. A clear deck alone cannot satisfy this objective.
for(let n=0;n<100&&job(F.DATA_HOLDER)<0;n++){
  const i=actor(),round=read(F.ROUND)
  if(!read(F.AUTOMATIC)){
    if(round<=3)send(F.MOVE,i,path[round][i])
    else if(round===4&&i===0)send(F.MOVE,i,480)
    else if(round>=5&&cell(12)<0)send(F.MOVE,i,job(F.DATA_CELL))
    for(let k=0;k<4&&cell(12)>0&&g.act(F.ATTACK,i,cell(12));k++){}
  }
  if(job(F.DATA_HOLDER)<0)next()
}
assert.equal(actor(),job(F.DATA_HOLDER))
assert.equal(cell(12),-1)
assert.equal(read(F.OUTCOME),F.ONGOING)
deny(F.JOB_CONNECT,id+1)
order(F.JOB_CONNECT,id)
deny(F.JOB_CONNECT,id)
assert.equal(job(F.DATA_ENTRANTS),2)
assert.equal(job(F.DATA_WAVE),2)
assert.equal(job(F.DATA_NEXT_GATE),-1)
restore()
for(let n=0;n<32&&!job(F.DATA_PROGRESS);n++)next()
assert.equal(job(F.DATA_PROGRESS),1)
const half=save()
restore()
for(let n=0;n<16&&actor()!==job(F.DATA_HOLDER);n++)next()
assert.equal(actor(),job(F.DATA_HOLDER))
const round=read(F.ROUND)
for(let d=0;d<6;d++)if(g.act(F.MOVE,actor(),g.neighbor(job(F.DATA_CELL),d)))break
assert.equal(job(F.DATA_HOLDER),-1)
for(let n=0;n<32&&read(F.ROUND)===round;n++)next()
assert.equal(job(F.DATA_PROGRESS),1)
restore()
for(let n=0;n<16&&read(F.AUTOMATIC);n++)next()
send(F.RETREAT,actor())
assert.ok(g.voyageAuto())
loss(F.RETREATED)
restore(half)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
exit()
assert.equal(job(F.JOB_EVENT,0),F.JOB_DISABLED)
assert.equal(job(F.JOB_RETURNING),1)
assert.equal(rep(F.REP_SCORE,F.FCT_RAIDERS),-10)
assert.equal(band(0,F.FLEET_DISABLED),1)
assert.equal(band(0,F.FLEET_VISIBLE),0)
assert.equal(job(F.JOB_GOAL),job(F.JOB_CLIENT))
const after=risk()
assert.ok(after.every((v,i)=>v<before[i]))
tamper()
deny(F.JOB_LAND,id)
assert.ok(orbit(0))
const balance=read(F.CREDITS)
order(F.JOB_CLAIM,id)
assert.equal(read(F.CREDITS),balance+pay)
assert.equal(read(F.REWARDS),fee+pay)
assert.equal(rep(F.REP_SCORE,issuer),10)
deny(F.JOB_CLAIM,id)
for(let n=0;n<8;n++){
  day()
  assert.equal(band(0,F.FLEET_DISABLED),1)
  assert.equal(raid(F.JOB_ID),-1)
  assert.notEqual(bid(F.JOB_TARGET),band(0,F.FLEET_UID))
  deny(F.JOB_CLAIM,id)
}
restore()
// The same squad can fight the ship on approach. A normal boarding
// neither settles the base contract nor suppresses its replacement.
recon(1)
const interrupted=sign()
course(waypoint())
fly()
assert.equal(pending(),0)
deny(F.JOB_LAND,interrupted)
restore()
assert.ok(g.navalOrder(F.NAV_BOARD,0,0))
assert.ok(g.navalOrder(F.NAV_PAUSE,0,0))
const result=()=>g.readNaval(0,0,F.NAV_RESULT)
for(let n=0;n<900&&result()===F.NAV_LIVE;n++)assert.ok(g.navalStep(207))
assert.equal(result(),F.NAV_BOARDED)
send(F.END_NAVAL,result())
restore()
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
send(F.RETURN_CREW)
restore()
assert.equal(job(F.JOB_RETURNING),0)
assert.equal(band(0,F.FLEET_RESULT),F.VICTORY)
assert.equal(band(0,F.FLEET_DISABLED),0)
g.act(F.COURSE,...waypoint().map(x=>Math.round(x*1000)))
fly()
land(interrupted)
assert.ok(g.voyageAuto())
send(F.RETURN_CREW)
assert.equal(job(F.JOB_RETURNING),1)
assert.equal(band(0,F.FLEET_DISABLED),1)
restore()
// A different port with its own pair. A four-strong guard explicitly
// posts two units. Neither victory nor defeat changes the capital patrol.
for(const seed of [2,9]){
  start(seed,3)
  const contract=sign()
  assert.equal(job(F.JOB_TARGET)&255,1)
  assert.equal(job(F.JOB_RATING),2)
  course(waypoint())
  fly()
  land(contract)
  assert.equal(job(F.DATA_ENTRANTS),2)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),seed===2?F.DEFEAT:F.VICTORY)
  restore()
  send(F.RETURN_CREW)
  assert.equal(band(1,F.FLEET_DISABLED),+(seed===9))
  assert.equal(band(0,F.FLEET_RESULT),F.ONGOING)
  restore()
}
let imported=0
if(process.argv[2])for(const origin of [0,1,2]){
  g=instance(process.argv[2])
  start(3,0,origin)
  const hunt=bid(F.JOB_ID),oldPay=bid(F.JOB_TOTAL),q=waypoint(F.JOB_HUNT)
  order(F.JOB_ACCEPT,hunt)
  send(F.PORT)
  course(q)
  tick(140)
  restore()
  assert.equal(job(F.JOB_ID),hunt)
  assert.equal(job(F.JOB_TOTAL),oldPay)
  ++imported
  g=instance(process.argv[2])
  start(9,3,origin)
  assert.equal(band(1,F.FLEET_BASE),1)
  restore()
  send(F.PORT,1)
  assert.ok(raid(F.JOB_ID)>0)
  ++imported
}
console.log({elapsed,pay,before,after,loads,stale,bad,imported})

// One save can contain both a paid claim and a raid. The raid borrows
// the course marker and must not lose the claim or reactivate the base.
{
  const loaded=loads,ore=k=>g.readGame(F.MINE,-1,k)
  restore(desk)
  send(F.PORT,1)
  const claim=ore(F.ORE_OFFER),funds=read(F.CREDITS),cost=ore(F.ORE_FEE)
  assert.ok(claim>=0)
  send(F.MINE_ORDER,F.MINE_BUY,claim)
  assert.equal(read(F.CREDITS),funds-cost)
  assert.equal(ore(F.ORE_TRACK),1)
  assert.equal(sign(),id)
  assert.equal(ore(F.ORE_TRACK),0)
  course(waypoint())
  fly()
  land(id)
  assert.equal(ore(F.ORE_SITE),claim)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  restore()
  send(F.RETURN_CREW)
  restore()
  assert.equal(band(0,F.FLEET_DISABLED),1)
  assert.equal(ore(F.ORE_TRACK),0)
  assert.ok(orbit(0))
  const balance=read(F.CREDITS)
  order(F.JOB_CLAIM,id)
  assert.equal(read(F.CREDITS),balance+pay)
  restore()
  assert.equal(ore(F.ORE_SITE),claim)
  assert.equal(ore(F.ORE_TRACK),1)
  send(F.DESCEND)
  send(F.COURSE,...[F.ORE_X,F.ORE_Y,F.ORE_Z].map(k=>Math.round(ore(k)*1e6)))
  // On the surface a pack can stop the flight before the drill.
  for(let n=0;n<90;n++){
    if(pending()>=0){send(F.AVOID);continue}
    if(!ship(F.UNDERWAY))break
    tick()
  }
  restore()
  assert.equal(ore(F.ORE_DISTANCE),0)
  send(F.MINE_ORDER,F.MINE_LAND,claim)
  assert.equal(ore(F.ORE_ACTIVE),1)
  restore()
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  restore()
  const amount=ore(F.ORE_AMOUNT)
  assert.ok(amount>0)
  send(F.RETURN_CREW)
  restore()
  assert.equal(ore(F.ORE_CARGO),amount)
  assert.ok(orbit(0))
  const price=ore(F.ORE_PRICE),credits=read(F.CREDITS)
  send(F.MINE_ORDER,F.MINE_SELL,claim)
  send(F.PORT)
  restore()
  assert.equal(ore(F.ORE_CARGO),amount-1)
  assert.equal(read(F.CREDITS),credits+price)
  send(F.ASCEND)
  restore()
  assert.equal(read(F.DOCKED),0)
  send(F.PORT,1)
  deny(F.JOB_CLAIM,id)
  assert.equal(band(0,F.FLEET_DISABLED),1)
  console.log('Survey, raid, evacuation and sale', {cost,pay,amount,price,loads:loads-loaded})
}
