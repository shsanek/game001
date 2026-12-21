// Manual docking after actual gunfire. No edits to produce hits, maps,
// crew positions, equipment or outcomes. Pass old Wasm paths to migrate.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
// Signed contracts retain the itinerary of the pre-local patrols.
const flights=JSON.parse(file('tests/view/damage31-flights.json','utf8'))
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0
const get=(type,i,k)=>g.readGame(type,i,k),read=k=>get(F.GAME,0,k),ship=k=>get(F.SHIP,0,k)
const band=(id,k)=>get(F.FLEET,id,k),pending=()=>band(-1,F.FLEET_PENDING)
const info=k=>get(F.ENCOUNTER,0,k),job=k=>get(F.JOB,F.JOB_HUNT,k),hull=k=>get(F.HULL,-1,k)
const n=(k,i=0,group=0)=>g.readNaval(i,group,k),p=(k,i=0,id=0)=>g.readPower(i,id,k)
const act=(...a)=>assert.equal(g.act(...a),1,'command '+a+' at '+read(F.WORLD_SEED))
const order=(code,a=0,b=0)=>assert.equal(g.navalOrder(code,a,b),1,'order '+code+' at '+n(F.NAV_SECONDS))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const readSave=data=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  return g.restoreCampaign(data.length,F.GALAXY)
}
function restore(data=save(),exact=true){
  g=current
  g.start(73,F.ORBIT)
  assert.equal(readSave(data),data[4],'restore '+data[4])
  if(exact)assert.deepEqual(save(),data)
  ++loads
}
const layer=4*(3+3*(F.NAV_GROUPS+F.PW_SLOTS))
function reject(index,value){
  const before=save(),data=Buffer.from(before)
  assert.equal(before[4],69)
  data.writeUInt32LE(value,before.length-layer+4*index)
  let h=2166136261
  for(const x of data.subarray(0,-4))h=Math.imul(h^x,16777619)>>>0
  data.writeUInt32LE(h,data.length-4)
  assert.equal(readSave(data),0,'invalid record at '+index)
  assert.deepEqual(save(),before)
}
function tick(){
 if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
 act(F.ADVANCE,3600)
}
function dock(){
  act(F.SELECT,0)
  for(let i=0;i<40&&ship(F.UNDERWAY);i++)tick()
  assert.equal(read(F.DOCKED),0)
  act(F.PORT,1)
}
function hunt(seed,pursue){
  if(g===current){
    restore(gunzipSync(Buffer.from(flights[seed],'base64')))
    assert.equal(read(F.WORLD_SEED),seed)
  }else{
    assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
    dock()
    act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
    act(F.PORT)
  }
  const active=k=>get(F.JOB,-1,k)
  assert.equal(active(F.JOB_KIND),F.JOB_HUNT)
  const target=active(F.JOB_TARGET)&255
  const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(active(k)*1000))
  act(F.COURSE,...course)
  for(let i=0;i<60&&pending()<0;i++){
   if(pursue&&band(target,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==target)act(F.PURSUE,target)
   tick()
  }
  assert.equal(pending(),target)
  assert.equal(hull(F.HULL_DEFENDING),+!pursue)
  if(info(F.EN_RESULT)!==F.NAV_LIVE)act(F.OPEN_NAVAL)
}
const vector=(key,size=4)=>Array.from({length:size},(_,i)=>get(F.BREACH,i,key))
const sectors=id=>[0,1,2,3].map(i=>n(F.NAV_BREACH,id,i))
const layout=()=>Array.from({length:read(F.TILES)},(_,i)=>
  [F.DISTRICT_PART,F.DISTRICT_ZONE,F.VISIBLE,F.LEVEL,F.OCCUPANT,F.COVER,F.PROP_KIND].map(k=>get(F.TILE,i,k)))
const zero=[0,0,0,0],plans=new Map()
const frames=new Set()
let high=0
function frame(){
  const cell=get(F.BREACH,0,F.DECK_KEEL)*read(F.COLUMNS)+6
  const hash=createHash('sha256')
  for(const angle of [-.15,Math.PI-.15]){
    const count=g.draw(1440,900,get(F.TILE,cell,F.X),get(F.TILE,cell,F.Z),45,angle,1.6,-1,0,0,0,-1)
    assert.ok(count>0&&count<320000&&g.opaqueCount()<count)
    high=Math.max(high,count)
    hash.update(new Uint8Array(g.memory.buffer,g.mesh(),count*16))
    const uniforms=new Float32Array(g.memory.buffer,g.worldView(),48)
    hash.update(new Uint8Array(g.memory.buffer,uniforms[37],256*160*4))
  }
  return hash.digest('hex')
}
function play(seed,pursue,throttle,centre,ahead,focus,side,min,slot){
  hunt(seed,pursue)
  const target=+pursue,old=g!==current
  if(!old)order(F.NAV_AUTOFIRE,0) // deterministic manual breaches
  order(F.NAV_RUDDER,1)
  order(F.NAV_THROTTLE,throttle)
  if(!pursue){
    if(old)order(F.NAV_FOCUS,0,focus)
    else order(F.NAV_SHIELD,focus<0?F.NAV_STERN:F.NAV_BOW,85)
  }
  order(F.NAV_PAUSE)
  const hits=[0,0,0,0],sum=[0,0,0,0]
  let active
  for(let step=0;step<120&&!n(F.NAV_CAN_DOCK);step++){
    if(step===centre*2)order(F.NAV_RUDDER)
    if(step===ahead*2)order(F.NAV_THROTTLE,1)
    if(pursue)for(let k=0;k<4;k++)if(!n(F.NAV_REASON,0,k))order(F.NAV_FIRE,k)
    assert.ok(g.navalStep(500))
    for(let i=0;i<4;i++){
      const count=n(F.NAV_HITS,1-target,i)
      if(count===hits[i])continue
      assert.equal(count,++hits[i])
      const group=n(F.NAV_HIT_SECTOR,1-target,i)
      sum[group]+=100*n(F.NAV_HIT_HULL,1-target,i)/p(F.PW_HULL_MAX,target)
    }
    if(!old)for(const [i,x] of sectors(target).entries())assert.ok(Math.abs(x-sum[i])<.001)
    if(sum.some(x=>x>0)&&!active){
      active=save()
      if(!old){
        reject(0,1234) // trade serial
        reject(2+(1+target)*(4+F.PW_SLOTS)+side,1234567)
        assert.ok(g.startNaval(530,F.NAV_ARGOS,F.NAV_NEEDLE))
        order(F.NAV_PAUSE)
        g.navalStep(888)
        assert.deepEqual(save(),active)
        act(F.RESUME_NAVAL)
        const rem=save()
        g.navalStep(137)
        const moved=save()
        restore(rem)
        g.navalStep(137)
        assert.deepEqual(save(),moved)
        restore(active)
      }
    }
    if(!old&&step%11===1)restore()
  }
  assert.ok(n(F.NAV_CAN_DOCK))
  const holes=sectors(target),own=sectors(0)
  order(F.NAV_DOCK)
  if(!old)restore()
  act(F.END_NAVAL,F.NAV_BOARDED)
  if(old)return [active,save()]
  assert.ok(read(F.DECK_MODEL)>0)
  assert.deepEqual(vector(F.DECK_SECTOR),holes)
  assert.deepEqual(vector(F.OWN_SECTOR),own)
  if(!min){
    assert.deepEqual(holes,zero)
    assert.deepEqual(vector(F.DECK_PART,F.PW_SLOTS),Array(F.PW_SLOTS).fill(0))
    assert.ok(hits.some(x=>x>0),'Shield-only impacts')
  }else{
    assert.ok(holes[side]>min)
    assert.ok(get(F.BREACH,slot,F.DECK_PART)>10)
    reject(2+side,1234567)
    reject(6+slot,1234567)
    if(pursue){
      reject(1,42) // wrong encounter seed
      reject(2+2*(4+F.PW_SLOTS)+4+F.PW_DRIVE,5000) // intact stern
      reject(2+2*(4+F.PW_SLOTS)+side,1234567)
    }
  }
  const key=seed+'/'+target
  if(!plans.has(key))plans.set(key,layout())
  assert.deepEqual(layout(),plans.get(key))
  const before=g.draw&&frame()
  restore()
  if(g.draw){
    assert.equal(frame(),before)
    assert.ok(!frames.has(before),'Different damage should change the view')
    frames.add(before)
  }
  assert.deepEqual(vector(F.DECK_SECTOR),holes)
  console.log('World',seed,pursue?'assault':'defence','sectors',holes,'components',vector(F.DECK_PART,F.PW_SLOTS))
  return save()
}
const port=[4,false,.5,2.5,20,-1,F.NAV_LEFT,80,F.PW_REACTOR]
play(4,false,0,17.5,15,-1,0,0)
const left=play(...port)
play(4,false,0,13.5,25,-1,F.NAV_RIGHT,49,F.PW_CAPACITOR)
play(4,false,0,1.5,5,-1,F.NAV_BOW,62,F.PW_SHIELD)
play(11,false,-.3,7.5,20,1,F.NAV_STERN,53,F.PW_DRIVE)
play(11,true,0,1,20,0,0,0)
play(11,true,-.3,2,5,0,F.NAV_RIGHT,85,F.PW_BATTERY)
assert.ok(g.voyageAuto())
restore()
act(F.RETURN_CREW)
restore()
assert.equal(get(F.BREACH,0,F.DECK_KEEL),-1)
restore(left)
assert.ok(g.voyageAuto())
act(F.RETURN_CREW)
restore()
dock()
const before=save()
const refit=(slot,choice)=>{
  if(!read(F.PORT_OPEN))act(F.PORT,1)
  const id=slot+F.PW_SLOTS*choice
  act(F.RIG_ORDER,id,get(F.RIG,id,F.RIG_PRICE),get(F.RIG,id,F.RIG_TOKEN))
  restore()
}
refit(F.PW_GUN_LEFT,F.RIG_SWAP)
assert.equal(get(F.BREACH,F.PW_GUN_LEFT,F.OWN_PART),0)
assert.equal(get(F.BREACH,F.PW_GUN_RIGHT,F.OWN_PART),100)
refit(F.PW_GUN_RIGHT,F.RIG_REPAIR)
assert.equal(get(F.BREACH,F.PW_GUN_RIGHT,F.OWN_PART),0)
assert.ok(vector(F.OWN_SECTOR)[F.NAV_LEFT]>80)
if(!read(F.PORT_OPEN))act(F.PORT,1)
act(F.REPAIR_HULL,-1,hull(F.HULL_REPAIR),hull(F.HULL_RECEIPT))
restore()
assert.deepEqual(vector(F.OWN_SECTOR),zero)
assert.equal(get(F.BREACH,F.PW_REACTOR,F.OWN_PART),100)
refit(F.PW_REACTOR,F.RIG_REPAIR)
assert.equal(get(F.BREACH,F.PW_REACTOR,F.OWN_PART),0)
assert.notEqual(save()[4],69)
restore(before)
if(!read(F.PORT_OPEN))act(F.PORT,1)
act(F.JOB_ORDER,F.JOB_CLAIM,get(F.JOB,-1,F.JOB_ID))
act(F.BUY_HULL,F.SWIFT,0)
assert.deepEqual(vector(F.OWN_SECTOR),zero)
assert.deepEqual(vector(F.OWN_PART,F.PW_SLOTS),Array(F.PW_SLOTS).fill(0))
restore()
for(const path of process.argv.slice(2)){
  g=instance(path)
  const [active,deck]=play(...port)
  restore(active,false)
  assert.ok(sectors(0)[F.NAV_LEFT]>0)
  restore()
  restore(deck,false)
  assert.deepEqual(vector(F.DECK_SECTOR),zero)
  restore()
  console.log('Loaded pre-history',active[4],deck[4])
}
if(g.draw)console.log('Distinct pairs of views after restore',frames.size,'max vertices',high)
console.log('Damage, shield absorption, independent repairs and trade, migrations, byte reloads',loads)
