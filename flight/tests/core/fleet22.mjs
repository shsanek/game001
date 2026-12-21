// Browser Wasm only. Optional argument is a v21 game.wasm archive.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0
const all=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const get=(type,i,k)=>g.readGame(type,i,k),read=k=>get(F.GAME,0,k),ship=k=>get(F.SHIP,0,k)
const band=(id,k)=>get(F.FLEET,id,k),pending=()=>band(-1,F.FLEET_PENDING)
const act=(c,a=0,b=0,d=0)=>assert.equal(g.act(c,a,b,d),1,'command '+[c,a,b,d]+' seed '+read(F.WORLD_SEED))
const start=(seed,origin)=>assert.equal(g.startCampaign(seed,origin),1)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function load(data=save()){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(save(),data)
  ++loads
}
function tick(n=3600){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,n)
}
const origins=[F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]
const base=id=>[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>band(id,k))
const point=id=>[F.FLEET_X,F.FLEET_Z].map(k=>band(id,k))
const course=([x,z])=>act(F.COURSE,Math.round(1000*x),Math.round(1000*z))
const role=(id,i)=>band(id,F.FLEET_IRT_ROLE0+i)
function manifest(id){
  const n=band(id,F.FLEET_SIZE)
  const roster=all(n,i=>[band(id,F.FLEET_IRT_ID0+i),role(id,i)])
  assert.equal(new Set(roster.map(([uid])=>uid)).size,n)
  assert.deepEqual(roster.slice(0,3).map(([,job])=>job),[F.IRT_VOICE,F.IRT_WEAVER,F.IRT_SENTINEL])
  assert.equal(band(id,F.FLEET_MASK),(1<<n)-1)
  if(n<6)assert.equal(role(id,n),-1)
  return [band(id,F.FLEET_UID),roster]
}
function transfer(id){
  act(F.TRANSFER,id)
  tick(120)
  assert.equal(read(F.DESTINATION),id)
  load()
  for(let n=0;n<40&&read(F.DESTINATION)>=0;++n)tick()
  assert.equal(read(F.SYSTEM_ID),id)
  load()
}
function undisclosed(id){
  for(const key of [F.FLEET_X,F.FLEET_Z,F.FLEET_STATE,F.FLEET_SIZE,F.FLEET_MASK,
    F.FLEET_IRT_ID0,F.FLEET_IRT_ROLE0,F.FLEET_REWARD,F.FLEET_STRENGTH])
    assert.equal(band(id,key),-1,'hidden '+key)
  assert.equal(g.act(F.PURSUE,id,0,0),0)
}
// No hidden movement data is used for navigation. Every course flies to
// a public beacon. Head-on routes may cross an unrelated pirate patrol.
function fly(id,invite){
  const b=base(id)
  course(b)
  let early
  for(let i=0;i<60&&pending()<0;++i){
    tick()
    if(!early&&band(id,F.FLEET_VISIBLE)===1){
      assert.ok(pending()!==id)
      early=manifest(id)
      assert.ok(Math.hypot(point(id)[0]-ship(F.SHIP_X),point(id)[1]-ship(F.SHIP_Z))>6)
      assert.notDeepEqual(point(id),b)
      load()
    }
    // A belt can extend the scanner temporarily. Reissue the order
    // only after the crew reappears within ordinary radio range.
    if(pending()<0&&invite&&band(id,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==id){
      act(F.PURSUE,id)
      load()
    }
  }
  if(pending()!==id)return false
  assert.ok(early)
  assert.deepEqual(manifest(id),early)
  assert.equal(band(id,F.FLEET_INVITED),Number(invite))
  assert.equal(band(-1,F.FLEET_SITE),F.DECK)
  assert.equal(band(-1,F.FLEET_LOCATION),101+100*read(F.SYSTEM_ID)+id)
  assert.equal(band(-1,F.FLEET_SPECIALIST),-1)
  assert.equal(band(id,F.FLEET_CONTRACT),-1)
  assert.equal(ship(F.PAUSED),1)
  const hold=save()
  for(const [cmd,a] of [[F.INTERCEPT,0],[F.IRT_REPLY,2],[F.ADVANCE,1],[F.PAUSE_FLIGHT,0],[F.TRANSFER,1]])
    assert.equal(g.act(cmd,a,0,0),0)
  assert.deepEqual(save(),hold)
  load()
  return true
}
function resume(id){
  assert.equal(pending(),id)
  const roster=manifest(id),count=read(F.DISCOVERIES),studied=read(F.INSPECTED)
  act(F.IRT_REPLY)
  assert.equal(g.act(F.IRT_REPLY,1,0,0),0)
  assert.equal(band(id,F.FLEET_VISITS),1)
  assert.equal(band(id,F.FLEET_PASS),0)
  tick(160)
  assert.equal(pending(),-1)
  assert.equal(band(id,F.FLEET_STATE),F.PATROLLING)
  load()
  // Explicitly call the same crew again, then agree to the exchange.
  act(F.PURSUE,id)
  for(let n=0;n<20&&pending()<0;++n)tick(180)
  assert.equal(pending(),id)
  assert.equal(band(id,F.FLEET_INVITED),1)
  assert.deepEqual(manifest(id),roster)
  const before=read(F.DISCOVERIES)
  assert.ok(before>=count&&before<8)
  act(F.IRT_REPLY,1)
  assert.equal(read(F.DISCOVERIES),before+1)
  assert.equal(read(F.INSPECTED),studied)
  assert.equal(band(id,F.FLEET_PASS),1)
  assert.equal(band(id,F.FLEET_VISITS),2)
  load()
  act(F.PURSUE,id)
  tick()
  assert.equal(pending(),id)
  assert.deepEqual(manifest(id),roster)
  act(F.IRT_REPLY,1)
  assert.equal(read(F.DISCOVERIES),before+1)
  assert.equal(band(id,F.FLEET_VISITS),3)
  load()
  return roster
}
const worlds=64
for(const id of [13,14]){
  let met=0
  const types=new Set()
  for(let seed=0;seed<worlds;++seed){
    start(seed,origins[seed%3])
    assert.equal(read(F.GROUPS),15)
    assert.equal(band(id,F.FLEET_IRT),id===13?F.IRT_NEEDLE:F.IRT_MANTLE)
    assert.equal(band(12,F.FLEET_IRT),F.IRT_NONE)
    assert.equal(g.probe(...base(id),F.MEDIUM),F.NEBULA)
    assert.notEqual(g.probe(...base(13),F.REGION),g.probe(...base(14),F.REGION))
    if(!band(id,F.FLEET_VISIBLE))undisclosed(id)
    assert.equal(g.act(F.IRT_REPLY,1,0,0),0)
    if(!fly(id,!!(seed&1)))continue
    met++
    types.add(band(id,F.FLEET_SIZE))
    resume(id)
  }
  assert.ok(met>20)
  assert.deepEqual([...types].sort(),id===13?[3,4]:[5,6])
  console.log('Irt hull',id,'met',met,'of',worlds,'rosters',...types)
}
// Keep the scout alive across both directions of a jump, including a
// partially complete transfer save. Compare the real 7-system positions.
start(2,F.START_FOUNDERS)
assert.ok(fly(13,false))
const scout=resume(13),home=base(13)
const remote=(s,id)=>{
  const data=save()
  assert.equal(data[4],70)
  const record=4*(1+4*F.FCT_COUNT)
  assert.equal(data.readUInt32LE(data.length-record-4),46)
  assert.equal(g.readGame(F.REPUTATION,F.FCT_CHOIR,F.REP_SCORE),12)
  const position=data.length-record-8-(14-s*2-(id-13))*80
  return [data.readDoubleLE(position),data.readDoubleLE(position+8)]
}
const before=remote(0,13)
const keys=new Set()
for(let system=1;system<=7;system++){
  transfer(system%7)
  for(const id of [13,14]){
    keys.add(band(id,F.FLEET_UID))
    assert.equal(band(id,F.FLEET_VISITS),system===7&&id===13?3:0)
    if(!band(id,F.FLEET_VISIBLE))undisclosed(id)
  }
  if(system===1)assert.notDeepEqual(remote(0,13),before)
}
assert.equal(keys.size,14)
assert.deepEqual(home,base(13))
assert.equal(band(13,F.FLEET_PASS),1)
course(home)
for(let i=0;i<30&&ship(F.UNDERWAY);i++)tick()
assert.equal(pending(),-1)
assert.equal(band(13,F.FLEET_STATE),F.PATROLLING)
assert.deepEqual(manifest(13),scout)
load()
// A different campaign may supply the active chart when import fails.
// Tamper with position, mask, course, contract, recognition and wrapper.
start(42,F.START_COURIERS)
const valid=save()
assert.equal(valid[4],46)
const record=valid.length-8-14*80
start(18,F.START_SETTLERS)
const live=save(),anchor=base(13)
for(const [offset,value] of [[record+4,0x7ff00000],[record+32,0],[record+36,7],[record+60,0],
   [record+68,1],[record+76,1],[valid.length-8,43]]){
  const bad=Buffer.from(valid)
  bad.writeUInt32LE(value,offset)
  let sum=2166136261
  for(const b of bad.subarray(0,-4))sum=Math.imul(sum^b,16777619)>>>0
  bad.writeUInt32LE(sum,bad.length-4)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bad)
  assert.equal(g.restoreCampaign(bad.length,F.GALAXY),0)
  assert.deepEqual(save(),live)
  assert.deepEqual(base(13),anchor)
}
// Optional real browser archive from v21. The old campaign keeps its 13
// patrols, its bytes, an outstanding order, and any battle in progress.
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const origin of origins){
    g=old
    start(42,origin)
    act(F.SELECT,0)
    while(ship(F.UNDERWAY))tick()
    act(F.PORT,1)
    const hunt=k=>get(F.JOB,F.JOB_HUNT,k)
    const target=hunt(F.JOB_TARGET)&255
    act(F.JOB_ORDER,F.JOB_ACCEPT,hunt(F.JOB_ID));act(F.PORT)
    course([F.JOB_X,F.JOB_Z].map(k=>get(F.JOB,-1,k)))
    tick(140)
    const oldFlight=save()
    assert.equal(oldFlight[4],45)
    load(oldFlight)
    assert.equal(read(F.GROUPS),13)
    assert.equal(band(13,F.FLEET_IRT),-1)
    g=old
    for(let i=0;i<40&&pending()<0;i++){
      if(band(target,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==target)act(F.PURSUE,target)
      tick()
    }
    assert.equal(pending(),target)
    load()
    g=old
    act(F.INTERCEPT);load()
    assert.equal(read(F.SCENARIO),F.TACTICAL)
    assert.ok(g.voyageAuto())
    act(F.RETURN_CREW)
    load()
    assert.equal(read(F.GROUPS),13)
  }
  console.log('v45 archive preserved, all three starts')
}
console.log('Irt transfers, persistence and rejection OK, restores',loads)
