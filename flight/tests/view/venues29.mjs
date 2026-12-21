import {signedJob31} from './demand31.mjs'
import {surfaceLeg30} from '../view/landing30.mjs'
// Exercise the contract, map, action and save APIs of the shipped browser
// module. Optional argument is the unmodified game.wasm from release 28.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gunzipSync} from 'node:zlib'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0,refused=0,invalid=0,frames=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k),unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const act=(...args)=>assert.equal(g.act(...args),1,'rejected '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const quote=(i=-1)=>[F.JOB_ID,F.JOB_KIND,F.JOB_CLIENT,F.JOB_TARGET,F.JOB_RATING,F.JOB_SIZE,
  F.JOB_SITE,F.JOB_DURATION,F.JOB_TOTAL,F.JOB_ADVANCE,F.JOB_DUE,F.JOB_DISTRICT,F.JOB_DISTRICT_ROLE].map(k=>job(k,i))
function deny(...args){
  const before=data()
  assert.equal(g.act(...args),0,'accepted '+args)
  assert.ok(before.equals(data()))
  refused++
}
function load(bytes=data(),reject=false){
  const before=reject?data():bytes
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),reject?0:bytes[4])
  assert.ok(before.equals(data()))
  if(reject)invalid++
  else loads++
}
function corrupt(bytes,offset,value){
  bytes.writeUInt32LE(value,offset)
  let sum=2166136261
  for(const byte of bytes.subarray(0,-4))sum=Math.imul(sum^byte,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  load(bytes,true)
}
function tick(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
function visit(seed,system=0,port=0){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  if(system){
    act(F.TRANSFER,system)
    for(let n=0;n<40&&read(F.DESTINATION)>=0;++n)tick()
  }
  assert.equal(read(F.SYSTEM_ID),system)
  act(F.SELECT,port)
  for(let n=0;n<35&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(F.DOCKED),port)
  act(F.PORT,1)
}
function camp(){
  const day=read(F.WORLD_DAY)
  act(F.PORT)
  act(F.CAMP)
  for(let n=0;n<6&&read(F.CAMP_TICKS);n++)tick()
  act(F.PORT,1)
  assert.equal(read(F.WORLD_DAY),day+1)
}
const dataJob=F.JOB_DOWNLOAD,crateJob=F.JOB_SHUTTLE
function sign(kind,district){
  assert.equal(job(F.JOB_ID,F.JOB_URBAN),-1)
  if(job(F.JOB_ID,kind)<0){
    // Frozen path and turns for a previously signed district.
    const id=signedJob31(g,F,kind)
    assert.equal(job(F.JOB_DISTRICT),district)
    assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
    return id
  }
  const terms=quote(kind),id=terms[0]
  assert.ok(id>0)
  assert.equal(job(F.JOB_DISTRICT,kind),district)
  deny(F.JOB_ORDER,F.JOB_ACCEPT,id,district||1)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  const bytes=data()
  // The number and client identify the six consecutive contract words.
  // An altered district is invalid even if another local posting could
  // have used it. Recompute the file checksum to exercise semantic checks.
  const signature=Buffer.alloc(8)
  signature.writeInt32LE(id)
  signature.writeInt32LE(job(F.JOB_TARGET),4)
  const at=bytes.indexOf(signature)
  assert.ok(at>0)
  const flags=bytes.readUInt32LE(at+20)
  assert.equal((flags>>5)&15,district+1)
  corrupt(bytes,at+20,flags^32)
  load()
  assert.deepEqual(quote(),terms)
  act(F.PORT,1)
  return id
}
function land(id,district){
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  surfaceLeg30(g,F)
  deny(F.JOB_ORDER,F.JOB_LAND,id,1)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND),district)
  assert.equal(read(F.OUTCOME),F.ONGOING)
  const target=read(F.URBAN_GOAL),download=job(F.JOB_KIND)===dataJob
  assert.ok(target>=0)
  assert.equal(tile(target,F.COVER),F.OPEN)
  assert.equal(tile(target,F.DEPLOYMENT),-1)
  assert.equal(job(download?F.DATA_CELL:F.SHUTTLE_CRATE),target)
  assert.equal(job(download?F.SHUTTLE_CRATE:F.DATA_CELL),-1)
  if(download){
    const gates=[job(F.DATA_GATE_A),job(F.DATA_GATE_B)]
    assert.equal(new Set([target,...gates]).size,3)
    for(const gate of gates)assert.equal(tile(gate,F.COVER),F.OPEN)
    assert.equal(job(F.DATA_ENTRANTS),0)
  }else{
    assert.equal(job(F.SHUTTLE_PRESENT),job(F.SHUTTLE_INSIDE))
    assert.equal(job(F.SHUTTLE_ZONE,target),0)
    assert.equal(job(F.SHUTTLE_ZONE,job(F.SHUTTLE_PAD)),1)
  }
  // Real graph, occupants, ramps and stairs. No opening doors, shooting
  // a barrel or moving an opponent required to reach the marked point.
  const bytes=data(),blocked=new Set()
  for(let i=0;i<read(F.UNITS);i++)blocked.add(bytes.readInt32LE(1056+4*i))
  assert.ok(!blocked.has(target))
  const depth=new Map([[unit(0,F.CELL),0]])
  for(const [p,d] of depth)for(let dir=0;dir<7;dir++){
    const v=g.neighbor(p,dir)
    if(v<0||blocked.has(v)||depth.has(v)||tile(v,F.COVER)!==F.OPEN||!g.contact(p,v))continue
    depth.set(v,d+1)
  }
  assert.ok(depth.get(target)>=5)
  if(download)for(const gate of [job(F.DATA_GATE_A),job(F.DATA_GATE_B)])assert.ok(depth.has(gate))
  if(district===7)assert.equal(tile(target,F.STOREY),2)
  // Draw both physical ends in the actual field renderer. The camera
  // floor follows each marker, including the upper tower control room.
  for(const p of [unit(0,F.CELL),target]){
    if(district===7)assert.ok(g.setCameraFloor(tile(p,F.STOREY)))
    for(const [w,h] of [[612,672],[1440,900]]){
      const view=[w,h,tile(p,F.X),tile(p,F.Z),31,.35]
      const n=g.draw(...view,1.7,-1,0,0,0,-1)
      assert.ok(n>g.opaqueCount()&&n<319990&&!(n%3))
      assert.equal(g.pickScreen(g.projectHex(p,F.X,...view),g.projectHex(p,F.Y,...view),...view),p)
      frames++
    }
  }
  assert.ok(bytes.equals(data()))
  deny(F.JOB_ORDER,F.JOB_CONNECT,id)
  deny(F.JOB_ORDER,F.JOB_PICKUP,id)
  deny(F.JOB_ORDER,F.JOB_LIFTOFF,id)
  corrupt(bytes,bytes.length-8,(district+1)%8)
  load()
  return depth.get(target)
}
function settle(id){
  const download=job(F.JOB_KIND)===dataJob
  assert.equal(read(F.OUTCOME),F.VICTORY)
  if(download)assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
  else{
    assert.ok(job(F.SHUTTLE_CARRIER)>=0)
    assert.equal(job(F.SHUTTLE_PRESENT),job(F.SHUTTLE_INSIDE))
    assert.equal(g.readGame(F.LOG,0,F.EVENT),F.SHUTTLE_LAUNCHED)
  }
  load()
  const due=job(F.JOB_DUE),district=job(F.JOB_DISTRICT)
  act(F.RETURN_CREW)
  assert.equal(job(F.JOB_EVENT,0),download?F.JOB_COPIED:F.JOB_EXTRACTED)
  load()
  assert.equal(job(F.JOB_DISTRICT),district)
  surfaceLeg30(g,F,true)
  act(F.PORT,1)
  const credits=read(F.CREDITS)
  act(F.JOB_ORDER,F.JOB_CLAIM,id)
  assert.equal(read(F.CREDITS),credits+due)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  load()
}
// The same world and port rotate all four local maps through both kinds.
visit(1)
const seen=[0,0],oldNumber=2070000001
deny(F.JOB_ORDER,F.JOB_ACCEPT,oldNumber)
deny(F.JOB_ORDER,F.JOB_ACCEPT,oldNumber,4)
for(let d=0;d<160&&seen.some(v=>v!==177);d++){
  const kind=d%2?crateJob:dataJob
  const area=job(F.JOB_DISTRICT,kind)
  if(area<0){camp();continue}
  seen[d%2]|=1<<area
  assert.equal(job(F.JOB_DISTRICT,d%2?dataJob:crateJob),-1)
  const stale=job(F.JOB_ID,kind)
  camp()
  deny(F.JOB_ORDER,F.JOB_ACCEPT,stale)
}
assert.deepEqual(seen,[177,177])
// The signed offer survives midnight, negotiation and a restart.
visit(1)
act(F.JOB_ORDER,F.JOB_MORE,job(F.JOB_ID,dataJob))
const active=sign(dataJob,0),agreed=quote()
camp()
load()
assert.deepEqual(quote(),agreed)
act(F.PORT,1)
land(active,0)
assert.ok(g.voyageAuto())
settle(active)

const routes=[[[1,0,0],[2,2,5]],[[6,3,3],[1,4,4]],[[4,4,0],[7,3,4]],[[1,4,5],[5,4,5]],[[1,1,7],[5,2,1]],[[2,4,3],[2,2,3]],[[13,1,7],[5,6,0]],[[3,0,0],[9,0,7]]]
for(const [district,pair] of routes.entries()){
  for(const [index,route] of pair.entries()){
    visit(...route)
    const kind=index?crateJob:dataJob,id=sign(kind,district)
    const distance=land(id,district)
    assert.ok(g.voyageAuto())
    console.log({district,kind,route,distance,risk:job(F.JOB_RATING),credits:job(F.JOB_TOTAL),round:read(F.ROUND)})
    settle(id)
  }
}
// An operator or guard can be out of sight when the link is broken.
for(const route of [[22,1,5],[24,5,3],[27,6,1]]){
  visit(...route)
  const id=signedJob31(g,F,dataJob)
  land(id,job(F.JOB_DISTRICT))
  assert.ok(g.voyageAuto(),'stalled '+route)
  assert.ok(read(F.OUTCOME))
  load()
}
// Manual interaction. The runner is the only crew member to move. A
// round on the hex alone never completes either modern commission.
const activeActor=()=>read(F.ACTIVE)
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,activeActor())
for(const [world,kind,area,path,back] of [
  [52,dataJob,0,[630,634,638,642,646,727,846,927],[]],
  [2,crateJob,7,[92,473,506,857,859],[857,506,473,92]]
]){
  visit(world)
  const id=sign(kind,area)
  land(id,area)
  function move(p){
    for(let n=0;n<30&&(read(F.AUTOMATIC)||activeActor()!==0);n++)step()
    assert.equal(activeActor(),0)
    act(F.MOVE,0,p)
    assert.equal(unit(0,F.CELL),p)
  }
  for(const p of path){
    move(p)
    if(p!==path.at(-1))step()
  }
  const before=data(),round=read(F.ROUND)
  for(let n=0;n<20&&read(F.ROUND)===round;n++)step()
  assert.equal(read(F.OUTCOME),F.ONGOING)
  load(before)
  if(kind===dataJob){
    deny(F.JOB_ORDER,F.JOB_PICKUP,id)
    act(F.JOB_ORDER,F.JOB_CONNECT,id)
    assert.ok(job(F.DATA_ENTRANTS)>0)
    load()
    deny(F.JOB_ORDER,F.JOB_CONNECT,id)
    for(let n=0;n<90&&!read(F.OUTCOME);n++){
      step()
      if(job(F.DATA_PROGRESS)===1)load()
    }
  }else{
    deny(F.JOB_ORDER,F.JOB_CONNECT,id)
    act(F.JOB_ORDER,F.JOB_PICKUP,id)
    assert.equal(job(F.SHUTTLE_CARRIER),0)
    load()
    act(F.JOB_ORDER,F.JOB_CALL,id)
    deny(F.JOB_ORDER,F.JOB_LIFTOFF,id)
    load()
    for(const p of back){move(p);if(p!==back.at(-1))step()}
    act(F.JOB_ORDER,F.JOB_LIFTOFF,id)
  }
  settle(id)
}
// Compressed release-28 orders from before landing still use the old
// control objective. The stored map and payment remain binding.
for(const [area,raw] of JSON.parse(file(new URL('./urban28-saves.json',import.meta.url))).entries()){
  if(area>7)break
  load(gunzipSync(Buffer.from(raw,'base64')))
  const id=job(F.JOB_ID),due=job(F.JOB_DUE)
  assert.equal(job(F.JOB_KIND),F.JOB_URBAN)
  assert.equal(job(F.JOB_DISTRICT),area)
  act(F.PORT,1)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND),area)
  assert.equal(job(F.DATA_CELL),-1)
  assert.equal(job(F.SHUTTLE_CRATE),-1)
  load()
  assert.ok(g.voyageAuto())
  load()
  const won=read(F.OUTCOME)===F.VICTORY
  act(F.RETURN_CREW)
  if(won){
    act(F.PORT,1)
    assert.equal(job(F.JOB_EVENT,0),F.JOB_REOPENED)
    const before=read(F.CREDITS)
    act(F.JOB_ORDER,F.JOB_CLAIM,id)
    assert.equal(read(F.CREDITS),before+due)
  }else assert.equal(job(F.JOB_EVENT,0),F.JOB_FAILED)
  load()
}
if(process.argv[2]){
  const old=instance(process.argv[2])
  // Match a signed download and a signed shuttle whose new venues would
  // both be urban. Keep the old surface site before, during and after duty.
  for(const kind of [F.JOB_HUNT,F.JOB_DELIVERY,F.JOB_ARCHIVE,dataJob,crateJob,F.JOB_SHIFT,F.JOB_SALVAGE,F.JOB_URBAN]){
    g=old
    visit(kind===crateJob?2:1)
    const id=job(F.JOB_ID,kind)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id,kind===F.JOB_URBAN?7:0)
    const bytes=data(),oldTerms=quote()
    g=current
    load(bytes)
    assert.deepEqual(quote(),oldTerms)
    if(kind<dataJob){
      act(F.PORT,1)
      act(F.JOB_ORDER,F.JOB_CANCEL,id)
      load()
      continue
    }
    act(F.PORT,1)
    act(F.JOB_ORDER,F.JOB_LAND,id)
    const initial=data()
    g=old
    act(F.JOB_ORDER,F.JOB_LAND,id)
    assert.ok(initial.equals(data()))
    step()
    const mid=data()
    g=current
    load(mid)
    assert.deepEqual(quote(),oldTerms)
    assert.equal(read(F.URBAN_KIND),kind===F.JOB_URBAN?7:-1)
    assert.ok(g.voyageAuto())
    load()
    act(F.RETURN_CREW)
    load()
    g=old
    assert.ok(g.voyageAuto())
    const end=data()
    g=current
    load(end)
    act(F.RETURN_CREW)
    load()
    g=old
    act(F.RETURN_CREW)
    const receipt=data()
    g=current
    load(receipt)
    if(job(F.JOB_ACTION)===F.JOB_CLAIM){
      assert.deepEqual(quote(),oldTerms)
      if(kind!==F.JOB_SALVAGE){
        act(F.PORT,1)
        act(F.JOB_ORDER,F.JOB_CLAIM,id)
        load()
      }
    }
  }
  console.log('Release 28 signed orders, battle starts, live turns, outcomes and receipts imported')
}
console.log({loads,refused,invalid,frames})
