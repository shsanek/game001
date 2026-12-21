// Wasm only. Optional arguments are paths to archived browser game.wasm
// files. They supply actual signed orders without editing any save words.
import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const g=instance('dist/game.wasm')
const range=n=>Array.from({length:n},(_,i)=>i)
const get=(s,i,k)=>g.readGame(s,i,k)
const read=k=>get(F.GAME,0,k)
const faction=(id,key=F.FACTION_PORT)=>get(F.FACTION,id,key)
const uid=(s,b,i=0)=>s<<16|(i?F.TOWN:F.TILE)<<8|(i?(i<4?b*4+i:64+5*b+i-4):b)
const act=(e,...args)=>assert.equal(e.act(...args),1,'command '+args)
const start=(e,seed,origin)=>assert.equal(e.startCampaign(seed,origin),1)
const save=e=>Buffer.from(new Uint8Array(e.memory.buffer,e.savePtr(),e.saveSize()))
let loads=0
function load(bytes=save(g),exact=false){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes.readUInt32LE(4))
  if(exact)assert.deepEqual(save(g),bytes)
  ++loads
}
function tick(e,n=3600){
  if(e.readGame(F.SHIP,0,F.PAUSED))act(e,F.PAUSE_FLIGHT)
  act(e,F.ADVANCE,n)
}
function arrive(e,body=0){
  act(e,F.SELECT,body)
  for(let n=0;n<40&&e.readGame(F.SHIP,0,F.UNDERWAY);n++)tick(e)
  assert.equal(e.readGame(F.GAME,0,F.DOCKED),body)
  act(e,F.PORT,1)
}
function transfer(e,s){
  if(!s)return
  act(e,F.TRANSFER,s)
  for(let n=0;n<40&&e.readGame(F.GAME,0,F.DESTINATION)>=0;n++)tick(e)
  assert.equal(e.readGame(F.GAME,0,F.SYSTEM_ID),s)
}
const ownerByRole=[F.FCT_YARDS,F.FCT_YARDS,F.FCT_SUPPLY,F.FCT_SUPPLY,F.FCT_REPAIR,F.FCT_REPAIR,
  F.FCT_FREE,F.FCT_FREE,F.FCT_CHOIR]
const totals=range(4).map(()=>range(F.FCT_COUNT).fill(0))
const leading=range(4).map(()=>range(F.FCT_COUNT).fill(0))
const roles=new Set()
function checkPort(s,b,i=0){
  const u=uid(s,b,i),role=faction(u,F.FACTION_ROLE),owner=faction(u)
  if(i&&get(F.TOWN,u,F.UID)<0){
    assert.equal(owner,-1);assert.equal(role,-1)
    return 0
  }
  assert.equal(ownerByRole[role],owner,'operator of '+u)
  roles.add(role)
  if(![2,6,8].includes(b)){
    const state=get(F.TOWN,u,F.WAR_STATE),districts=get(F.TOWN,u,F.WAR_DISTRICTS)
    assert.equal(owner===F.FCT_CHOIR,!!i&&state>=F.WAR_RAVAGED&&!!(districts&64))
    if(owner===F.FCT_YARDS)assert.equal(state,F.WAR_INTACT)
    if(owner===F.FCT_REPAIR)assert.ok(state>F.WAR_INTACT&&state<F.WAR_DEVASTATED)
    if(role===F.FCT_SCRAP)assert.ok(state>=F.WAR_RAVAGED)
  }
  if(!i&&!s){
    const made=get(F.TRADE,b,F.PRODUCES),needs=get(F.TRADE,b,F.NEEDS)
    if([2,6].includes(b))assert.equal(role,F.FCT_SHIPYARD)
    if(b===8)assert.equal(role,F.FCT_DEPOT)
    if([F.TITANATE,F.HELIOCLUSTER,F.PHOTOFIBER].includes(made))assert.equal(owner,F.FCT_YARDS)
    if([F.PHYTOGEL,F.CRYOSALT,F.THERMOCLOTH].includes(made))assert.equal(owner,F.FCT_SUPPLY)
    if(role===F.FCT_CLINIC)assert.ok([made,needs].includes(F.PHYTOGEL))
  }
  ++totals[get(F.SYSTEM,s,F.WAR_STATE)][owner]
  return 1<<owner
}
const seeds=[...range(126),0x80000000,0xffffffff]
for(const seed of seeds){
  start(g,seed,seed%3)
  const before=save(g)
  let world=0
  for(const s of range(read(F.SYSTEMS))){
    const count=range(F.FCT_COUNT).fill(0)
    let present=0
    for(const b of range(9)){
      present|=checkPort(s,b)
      ++count[faction(uid(s,b))]
      if(![2,6,8].includes(b))for(let i=1;i<9;i++)present|=checkPort(s,b,i)
    }
    const lead=faction(s,F.FACTION_SYSTEM)
    assert.deepEqual(range(F.FCT_COUNT).map(f=>faction(s*F.FCT_COUNT+f,F.FACTION_PORTS)),count)
    assert.equal(count[lead],Math.max(...count))
    ++leading[get(F.SYSTEM,s,F.WAR_STATE)][lead]
    present|=1<<F.FCT_RAIDERS|1<<F.FCT_CHOIR
    assert.equal(faction(s,F.FACTION_PRESENCE),present)
    world|=present
  }
  assert.equal(world,(1<<F.FCT_COUNT)-1)
  for(let id=0;id<read(F.GROUPS);id++){
    const isIrt=get(F.FLEET,id,F.FLEET_IRT)>0
    assert.equal(faction(id,F.FACTION_FLEET),isIrt?F.FCT_CHOIR:F.FCT_RAIDERS)
    if(!get(F.FLEET,id,F.FLEET_VISIBLE))assert.equal(get(F.FLEET,id,F.FLEET_X),-1)
  }
  for(const bad of [-1,0,uid(7,0),uid(1,9),uid(1,2,1),F.FLEET<<8,0x7fffffff])
    assert.equal(faction(bad),-1,'invalid port '+bad)
  for(const key of [F.FACTION_JOB,F.FACTION_FLEET,F.FACTION_STORY,F.FACTION_SYSTEM,F.FACTION_PRESENCE,F.FACTION_PORTS])
    for(const bad of [-1,0x7fffffff])assert.equal(faction(bad,key),-1)
  assert.deepEqual(before,save(g),'map reads must not mutate a campaign')
}
assert.equal(roles.size,ownerByRole.length)
assert.ok(leading[0][0]&&leading[0][1]&&leading[1][2]&&leading[2][3]&&leading[3][3])
console.log('worlds',seeds.length,'ports by system damage',totals,'leading operators',leading)
const archive=JSON.parse(gunzipSync(file('tests/core/save15-legacy.json.gz')))
for(const [version,data] of Object.entries(archive)){
  load(Buffer.from(data,'base64'))
  assert.equal(read(F.WORLD_TICKS),version>=27?366:250)
  assert.equal(faction(uid(0,0)),F.FCT_SUPPLY)
  assert.equal(faction(13,F.FACTION_FLEET),-1,'no invented patrol')
  load(save(g),true)
}
const urban=JSON.parse(file('tests/view/urban28-saves.json'))
for(const [i,data] of urban.entries()){
  load(gunzipSync(Buffer.from(data,'base64')))
  assert.equal(get(F.JOB,-1,F.JOB_KIND),F.JOB_URBAN)
  assert.equal(get(F.JOB,-1,F.JOB_DISTRICT),Math.min(7,i))
  const client=get(F.JOB,-1,F.JOB_CLIENT)
  assert.equal(faction(-1,F.FACTION_JOB),faction(client))
  assert.ok(faction(client)>=0)
  load(save(g),true)
}
console.log('archive formats',Object.keys(archive),'signed city districts',urban.length)
const columns=[F.JOB_KIND,F.JOB_ID,F.JOB_CLIENT,F.JOB_TARGET,F.JOB_TOTAL,F.JOB_DUE,F.JOB_ADVANCE]
const order=e=>columns.map(k=>e.readGame(F.JOB,-1,k))
const origins=[F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]
for(const path of process.argv.slice(2)){
  const old=instance(path)
  let signed=0
  for(const origin of origins)for(let kind=0;kind<=F.JOB_SALVAGE;kind++){
    start(old,42,origin)
    arrive(old)
    const id=old.readGame(F.JOB,kind,F.JOB_ID)
    if(id<=0){assert.ok(kind>F.JOB_ARCHIVE);continue}
    act(old,F.JOB_ORDER,F.JOB_ACCEPT,id)
    act(old,F.PORT)
    const previous=order(old)
    load(save(old))
    assert.deepEqual(order(g),previous)
    assert.equal(read(F.CREDITS),old.readGame(F.GAME,0,F.CREDITS))
    assert.equal(read(F.CAMPAIGN_ORIGIN),origin)
    const employer=faction(-1,F.FACTION_JOB)
    assert.equal(employer,[F.JOB_SHIFT,F.JOB_SALVAGE].includes(kind)?F.FCT_REPAIR:F.FCT_SUPPLY)
    load(save(g),true)
    assert.equal(faction(-1,F.FACTION_JOB),employer)
    if(kind===F.JOB_ARCHIVE){
      const remote=previous[3]>>16
      transfer(g,remote)
      assert.equal(faction(-1,F.FACTION_JOB),employer)
      assert.deepEqual(order(g),previous)
      load(save(g),true)
    }
    signed++
  }
  assert.ok(signed>=9)
  console.log(path,'signed',signed)
}
// Follow a real driver from an ordinary freight commission to its story.
// These checks also work if demand limits the first set of offers.
start(g,42,F.START_COURIERS)
arrive(g)
const available=range(7).filter(kind=>get(F.JOB,kind,F.JOB_ID)>0)
for(const kind of range(7))assert.equal(faction(kind,F.FACTION_JOB)>=0,available.includes(kind))
assert.ok(available.length)
const signed=available.includes(F.JOB_DELIVERY)?F.JOB_DELIVERY:available[0]
const employer=faction(signed,F.FACTION_JOB),job=get(F.JOB,signed,F.JOB_ID)
act(g,F.JOB_ORDER,F.JOB_ACCEPT,job)
assert.equal(faction(-1,F.FACTION_JOB),employer)
act(g,F.PORT)
load(save(g),true)
assert.equal(faction(-1,F.FACTION_JOB),employer)
if(signed===F.JOB_DELIVERY){
  arrive(g,get(F.JOB,-1,F.JOB_TARGET)&255)
  act(g,F.JOB_ORDER,F.JOB_CLAIM,job)
  assert.equal(get(F.STORY,F.STORY_SALT,F.STORY_OFFERED),1)
  assert.equal(faction(F.STORY_SALT,F.FACTION_STORY),F.FCT_SUPPLY)
  act(g,F.STORY_ORDER,F.STORY_SALT,F.STORY_NEW,F.STORY_START)
  assert.equal(faction(-1,F.FACTION_STORY),F.FCT_SUPPLY)
  load(save(g),true)
  assert.equal(faction(-1,F.FACTION_STORY),F.FCT_SUPPLY)
}
start(g,42,F.START_COURIERS)
transfer(g,4)
arrive(g)
act(g,F.PORT);act(g,F.DESCEND)
assert.equal(faction(0,F.FACTION_FLEET),-1,'local wildlife')
assert.equal(faction(get(F.TOWN,0,F.UID)),F.FCT_FREE)
arrive(g,1)
assert.equal(faction(get(F.TOWN,1,F.UID)),F.FCT_CHOIR)
assert.equal(get(F.FLEET,-1,F.FLEET_PENDING),-1)
assert.ok(get(F.TRADE,1,F.PRODUCES)>=0)
for(const kind of [F.JOB_DELIVERY,F.JOB_ARCHIVE])
  if(get(F.JOB,kind,F.JOB_ID)>0)assert.equal(faction(kind,F.FACTION_JOB),F.FCT_CHOIR)
load(save(g),true)
assert.equal(faction(get(F.TOWN,1,F.UID)),F.FCT_CHOIR)
console.log('employers, saved flight, civilian relay access OK, loads',loads)
