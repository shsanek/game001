// Browser Wasm only. The optional argument supplies the preceding game.wasm.
// All positions below come from courses or ordinary scanner observations.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const band=(i,k)=>g.readGame(F.FLEET,i,k),pending=()=>band(-1,F.FLEET_PENDING)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k),bid=k=>job(k,F.JOB_HUNT)
const here=()=>[ship(F.SHIP_X),ship(F.SHIP_Z)],now=()=>read(F.WORLD_TICKS)
const target=i=>[band(i,F.FLEET_X),band(i,F.FLEET_Z)]
const distance=([x,z],[a,b])=>Math.hypot(x-a,z-b)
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
function start(seed,origin=0,system=0,port=0){
  assert.ok(g.startCampaign(seed,origin))
  if(system){
    send(F.TRANSFER,system)
    for(let n=0;n<40&&read(F.DESTINATION)>=0;n++)tick()
    assert.equal(read(F.SYSTEM_ID),system)
  }
  return pending()<0&&orbit(port)
}
function accept(){
  const before=save(),id=bid(F.JOB_ID),uid=bid(F.JOB_TARGET),i=uid&255
  const p=bid(F.JOB_HUNT_DISTANCE),t=bid(F.JOB_HUNT_TICKS)
  assert.ok(id>0&&i<13)
  assert.equal(band(i,F.FLEET_CONTRACT),-1)
  assert.equal(band(i,F.FLEET_RESULT),F.ONGOING)
  const pos=target(i),point=waypoint(F.JOB_HUNT)
  assert.deepEqual(save(),before)
  if(g===current){
    assert.equal(bid(F.JOB_NEAR),bid(F.JOB_CLIENT))
    assert.ok(t>0&&t<=6300&&p>=0&&p<=14)
  }
  send(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(band(i,F.FLEET_CONTRACT),id)
  assert.deepEqual(target(i),pos)
  assert.deepEqual(waypoint(),point)
  assert.equal(uid,job(F.JOB_TARGET))
  assert.equal(job(F.JOB_HUNT_DISTANCE),p)
  assert.equal(job(F.JOB_HUNT_TICKS),t)
  send(F.PORT)
  return {id,i,p,t}
}
function launch(i,point=waypoint()){
  if(band(i,F.FLEET_VISIBLE))send(F.PURSUE,i)
  else{
    assert.deepEqual(target(i),[-1,-1])
    assert.equal(g.act(F.PURSUE,i),0)
    send(F.COURSE,...point.map(q=>Math.round(q*1000)))
  }
}
function fly(i,exact=false){
  const at=now(),origin=here(),q=waypoint()
  const t=job(F.JOB_HUNT_TICKS),p=job(F.JOB_HUNT_DISTANCE)
  const port=job(F.JOB_CLIENT)&255
  const centre=[F.X,F.Z].map(k=>g.readGame(F.TILE,port,k))
  const radius=distance(here(),centre)
  launch(i)
  let path=0,signal=-1
  for(let n=0;n<(exact?35000:90)&&pending()<0;++n){
    if(band(i,F.FLEET_VISIBLE)&&band(-1,F.FLEET_TRACK)!==i){
      if(signal<0)signal=now()-at
      send(F.PURSUE,i)
    }
    const a=here()
    tick(exact?1:3600)
    path+=distance(a,here())
    if(exact&&g===current&&t>0&&pending()<0&&[220,750,1820].includes(n)){
      restore()
      assert.equal(job(F.JOB_HUNT_TICKS),t-(now()-at))
      assert.ok(Math.abs(job(F.JOB_HUNT_DISTANCE)+path-p)<1e-8)
    }
  }
  assert.equal(pending(),i)
  const elapsed=now()-at
  if(g===current&&t>0){
    assert.equal(elapsed,t)
    if(exact)assert.ok(Math.abs(path-p)<1e-8)
    assert.ok(distance(centre,target(i))<=radius+8)
    assert.ok(distance(origin,here())<=14)
  }
  return {base:+distance(q,origin).toFixed(2),path:+path.toFixed(2),elapsed,signal}
}
const keys=[4,5,11,13]
const comparison=[]
for(const seed of keys){
  if(process.argv[2]){
    g=instance(process.argv[2])
    assert.ok(start(seed))
    const {i}=accept(),signed=save(),former=fly(i,true),contact=save()
    restore(signed)
    assert.equal(job(F.JOB_HUNT_TICKS),-1)
    assert.deepEqual(fly(i,true),former)
    assert.deepEqual(save(),contact)
    restore()
    comparison.push({seed,bundle:'previous',...former})
  }
  assert.ok(start(seed))
  const {i}=accept()
  restore()
  comparison.push({seed,bundle:'local',...fly(i,true)})
  restore()
}
console.table(comparison)
// A signed or unsigned patrol follows the same unobserved route. Its
// first visible position and uninterrupted motion agree to the last bit.
assert.ok(start(11))
const unsigned=save()
const {i}=accept(),point=waypoint()
function signal(){
  launch(i,point)
  for(let n=0;n<50&&!band(i,F.FLEET_VISIBLE);n++)tick()
  assert.equal(band(i,F.FLEET_STATE),F.PATROLLING)
  const info=()=>[now(),...target(i),band(i,F.FLEET_DX),band(i,F.FLEET_DZ)]
  const a=info()
  tick(40)
  assert.notDeepEqual(target(i),a.slice(1,3))
  return [a,info()]
}
const subscribed=signal()
restore(unsigned)
assert.deepEqual(signal(),subscribed)
const rows=[]
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  for(let seed=1;seed<=36;seed++){
    assert.ok(start(seed,origin))
    const {i,t}=accept()
    const {elapsed}=fly(i)
    assert.equal(elapsed,t)
    rows.push({origin,seed,t})
  }
}
const times=rows.map(r=>r.t).sort((a,b)=>a-b)
console.log('First flights',rows.length,'ticks',times[0],times[times.length/2],times.at(-1))
const groups=new Set()
let absent=0,sighted=0,preempted=0
for(let system=0;system<7;system++){
  let reached=0,flown=0
  for(let seed=1;seed<=5;seed++)for(let port=0;port<9;port++){
    if(!start(seed,(system+seed+port)%3,system,port)){preempted++;continue}
    reached++
    if(bid(F.JOB_ID)<0){
      const rejected=save()
      assert.equal(bid(F.JOB_HUNT_TICKS),-1)
      assert.equal(bid(F.JOB_TARGET),-1)
      const id=((read(F.WORLD_DAY)-1)*63+system*9+port)*3+1
      assert.equal(g.act(F.JOB_ORDER,F.JOB_ACCEPT,id),0)
      assert.deepEqual(save(),rejected)
      absent++
    }else{
      const {i,t}=accept()
      if(band(i,F.FLEET_VISIBLE))sighted++
      groups.add(i)
      restore()
      assert.equal(fly(i).elapsed,t)
      restore()
      flown++
    }
  }
  assert.ok(flown&&flown<reached)
  console.log('System',system+1,'reached',reached,'accepted and met',flown)
}
assert.ok(groups.size>=4&&absent&&sighted)
console.log({preempted,absent,sighted,groups:[...groups]})
for(const wait of [300,1400,2700,6300]){
  assert.ok(start(11))
  const {id,i,t}=accept(),bill=job(F.JOB_TOTAL)
  for(let left=wait;left>0;left-=3600)tick(Math.min(left,3600))
  assert.equal(job(F.JOB_ID),id)
  assert.equal(job(F.JOB_TOTAL),bill)
  const next=job(F.JOB_HUNT_TICKS)
  assert.ok(next>0&&next!==t)
  restore()
  console.log('Departure delayed by',wait,'updated forecast',next,fly(i,true))
}
// An outer outpost rotates out of reach within one day, then returns.
// Its stale offer cannot be accepted, even by sending the old ID directly.
assert.ok(start(6,0,0,4))
const stale=bid(F.JOB_ID),day=read(F.WORLD_DAY)
assert.ok(stale>0)
const initial=save()
send(F.PORT)
tick(1400)
assert.equal(day,read(F.WORLD_DAY))
send(F.PORT,1)
assert.equal(bid(F.JOB_ID),-1)
const lost=save()
assert.equal(g.act(F.JOB_ORDER,F.JOB_ACCEPT,stale),0)
assert.deepEqual(save(),lost)
restore(initial)
send(F.PORT,1)
const signed=accept()
tick(1400)
assert.equal(job(F.JOB_HUNT_TICKS),-1)
assert.equal(job(F.JOB_ID),signed.id)
restore()
tick(2800)
assert.ok(job(F.JOB_HUNT_TICKS)>0)
assert.equal(job(F.JOB_TARGET)&255,signed.i)
fly(signed.i,true)
console.log('Window closed and reopened, same carrier. Byte-identical restores',loads)
