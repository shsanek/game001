// Browser Wasm. Flight, interruption, cancellation and hostile save edits.
// Optional argument is a release 29 game.wasm for signed-contract migration.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0,rejected=0,damaged=0,encounters=0,imports=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const action=(...args)=>assert.equal(g.act(...args),1,'refused '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const deny=(...args)=>{
  const old=data()
  assert.equal(g.act(...args),0,'accepted '+args)
  assert.ok(old.equals(data()))
  rejected++
}
function load(bytes=data(),bad=false){
  const before=bad?data():bytes
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bad?0:bytes[4])
  assert.ok(before.equals(data()))
  if(bad)damaged++
  else loads++
}
function tamper(bytes){
  let sum=2166136261
  for(const n of bytes.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  load(bytes,true)
}
function contract(id){
  const bytes=data(),key=Buffer.alloc(8)
  key.writeInt32LE(id)
  key.writeInt32LE(job(F.JOB_TARGET),4)
  const at=bytes.indexOf(key)
  assert.ok(at>0)
  const flags=bytes.readUInt32LE(at+20)
  for(const mask of [1,32,1024,2048]){
    const copy=Buffer.from(bytes)
    copy.writeUInt32LE(flags^mask,at+20)
    tamper(copy)
  }
  bytes.writeInt32LE(job(F.JOB_CLIENT),at+4)
  tamper(bytes)
}
const tick=(n=3600)=>{
  if(ship(F.PAUSED))action(F.PAUSE_FLIGHT)
  action(F.ADVANCE,n)
}
const pad=(i=-1)=>[F.JOB_PAD_X,F.JOB_PAD_Y,F.JOB_PAD_Z].map(k=>job(k,i))
const xyz=()=>[F.JOB_X,F.JOB_Y,F.JOB_Z].map(k=>job(k))
const pos=()=>[F.SHIP_X,F.SHIP_Y,F.SHIP_Z].map(ship)
const fly=p=>action(F.COURSE,...p.map(x=>Math.round(x*1e6)))
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
function finish(id){
  for(let n=0;n<60&&(pending()||ship(F.UNDERWAY));n++){
    if(pending()){
      deny(F.JOB_ORDER,F.JOB_LAND,id)
      load()
      action(F.AVOID)
      encounters++
    }else tick()
  }
  assert.ok(!ship(F.UNDERWAY)&&!pending())
}
function visit(seed,port=0){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  action(F.SELECT,port)
  for(let i=0;i<32&&ship(F.UNDERWAY);i++)tick()
  assert.equal(read(F.DOCKED),port)
  action(F.PORT,1)
}
function sign(seed,kind){
  visit(seed)
  const id=job(F.JOB_ID,kind),p=pad(kind),saved=data()
  const distance=job(F.JOB_PAD_DISTANCE,kind),duration=job(F.JOB_PAD_TICKS,kind),risk=job(F.JOB_PAD_RISK,kind)
  assert.ok(distance>=17&&duration>300&&risk>=1&&risk<=3)
  assert.ok(Math.abs(Math.hypot(...p)-1)<1e-10)
  assert.ok(saved.equals(data()))
  action(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.deepEqual(pad(),p)
  assert.equal(job(F.JOB_TARGET)>>8&255,F.URBAN_PAD)
  assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  contract(id)
  action(F.PORT)
  load()
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  action(F.DESCEND)
  assert.equal(read(F.DOCKED),0)
  assert.equal(read(F.GROUND_PLANET),job(F.JOB_CLIENT)&255)
  contract(id)
  assert.deepEqual(xyz(),p)
  assert.equal(job(F.JOB_PAD_TICKS),duration)
  assert.equal(job(F.JOB_PAD_RISK),risk)
  for(let i=0;i<read(F.TOWNS);i++){
    const d=Math.hypot(...p.map((x,j)=>x-g.readGame(F.TOWN,i,[F.X,F.Y,F.Z][j])))*read(F.GROUND_LIMIT)
    assert.ok(d>=9.99)
  }
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  action(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  action(F.PORT)
  return {id,p,duration,risk}
}
const copy=F.JOB_DOWNLOAD,cargo=F.JOB_SHUTTLE
for(const [seed,jobKind] of [[1,copy],[56,cargo],[3,copy]]){
  const {id,p,duration,risk}=sign(seed,jobKind)
  const capital=pos(),start=read(F.WORLD_TICKS),food=read(F.PROVISIONS)
  // Interrupt a free course. The pad is still the target after a detour.
  const snapshot=data()
  action(F.SELECT,1)
  finish(id)
  action(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  action(F.JOB_ORDER,F.JOB_CANCEL,id)
  assert.equal(job(F.JOB_TARGET),-1)
  action(F.PORT)
  fly(p)
  finish(id)
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  load()
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  load(snapshot)
  fly(xyz())
  assert.equal(g.readGame(F.FORECAST,-1,F.ROUTE_RISK),risk)
  assert.equal(g.readGame(F.FORECAST,-1,F.DURATION),duration)
  tick(180)
  assert.notDeepEqual(pos(),capital)
  assert.ok(ship(F.UNDERWAY))
  deny(F.JOB_ORDER,F.JOB_LAND,id)
  deny(F.ASCEND)
  load()
  finish(id)
  assert.equal(read(F.WORLD_TICKS)-start,duration)
  assert.ok(read(F.PROVISIONS)<=food)
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  deny(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_LAND,id+1)
  deny(F.JOB_ORDER,F.JOB_LAND,id,1)
  deny(F.JOB_ORDER,F.JOB_CANCEL,id)
  const site=pos()
  load()
  action(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND),job(F.JOB_DISTRICT))
  assert.equal(read(F.DISTRICT_WILD),0)
  load()
  // The sphere still has a perfectly valid ship near the capital.
  // Substituting it for the docked sortie must invalidate the battle.
  const battle=data(),position=Buffer.alloc(24)
  site.forEach((v,i)=>position.writeDoubleLE(v,8*i))
  const at=battle.indexOf(position)
  assert.ok(at>0&&battle.indexOf(position,at+24)===at+24)
  const capitalSave=Buffer.alloc(24)
  capital.forEach((v,i)=>capitalSave.writeDoubleLE(v,8*i))
  const source=snapshot.indexOf(capitalSave)
  assert.ok(source>0)
  snapshot.copy(battle,at,source,source+84)
  tamper(battle)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(read(F.SAMPLE_YIELD),0)
  load()
  action(F.RETURN_CREW)
  assert.deepEqual(pos(),site)
  assert.deepEqual(xyz(),capital)
  assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
  deny(F.ASCEND)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  load()
  const returning=job(F.JOB_PAD_TICKS)
  action(F.SELECT,0)
  finish(id)
  assert.equal(read(F.WORLD_TICKS)-start,duration+returning)
  action(F.PORT,1)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  action(F.PORT)
  action(F.ASCEND)
  load()
  assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
  action(F.PORT,1)
  const before=read(F.CREDITS),due=job(F.JOB_DUE)
  action(F.JOB_ORDER,F.JOB_CLAIM,id)
  assert.equal(read(F.CREDITS),before+due)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  console.log({seed,duration,returning,risk,food:food-read(F.PROVISIONS),due})
}
// Same arc on another world. A real wildlife interception is not a
// victory over the district guard, even if a battle is saved and won.
const {id,p}=sign(1,copy)
action(F.ASCEND)
action(F.SELECT,1)
finish(id)
action(F.DESCEND)
fly(p)
finish(id)
assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
deny(F.JOB_ORDER,F.JOB_LAND,id)
load()
deny(F.JOB_ORDER,F.JOB_LAND,id)
sign(1,copy)
action(F.PURSUE,0)
for(let i=0;i<40&&!pending();i++)tick()
assert.ok(pending())
deny(F.JOB_ORDER,F.JOB_LAND,id)
action(F.INTERCEPT)
load()
assert.equal(read(F.URBAN_KIND),-1)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
load()
action(F.RETURN_CREW)
assert.equal(job(F.JOB_ID),id)
assert.equal(job(F.JOB_RETURNING),0)
load()
fly(p)
finish(id)
assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const [seed,kind] of [[1,copy],[2,cargo],[3,copy]]){
    g=old
    visit(seed)
    const id=job(F.JOB_ID,kind),district=job(F.JOB_DISTRICT,kind),reward=job(F.JOB_TOTAL,kind)
    action(F.JOB_ORDER,F.JOB_ACCEPT,id)
    const signed=data()
    action(F.JOB_ORDER,F.JOB_LAND,id)
    const battle=data()
    assert.ok(g.voyageAuto())
    const won=data()
    action(F.RETURN_CREW)
    const back=data()
    g=current
    for(const bytes of [signed,battle,won,back]){
      load(bytes)
      assert.equal(job(F.JOB_DISTRICT),district)
      assert.equal(job(F.JOB_PAD_DISTANCE),-1)
      assert.equal(job(F.JOB_TOTAL),reward)
      if(bytes===signed){
        action(F.PORT,1)
        action(F.JOB_ORDER,F.JOB_LAND,id)
      }
      if(bytes===battle||bytes===signed)assert.ok(g.voyageAuto())
      if(bytes!==back)action(F.RETURN_CREW)
      action(F.PORT,1)
      action(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.REWARDS),reward)
      imports++
    }
  }
}
console.log({loads,rejected,damaged,encounters,imports})
