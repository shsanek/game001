// Optional long campaign. Run after ./build.sh from the project directory.
// The normal run records commands and snapshot digests for audit17.cpp.
// --survey runs independent campaigns for economic and patrol comparisons.
import {writeFileSync} from 'node:fs'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file('dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key), job=(id,key)=>g.readGame(F.JOB,id,key), ship=key=>g.readGame(F.SHIP,0,key)
const trace=process.argv.includes('--survey')?null:[]
function step(cmd,a=0,b=0,c=0){
  const ok=cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c)
  assert.equal(ok,1,'command '+[cmd,a,b,c])
  trace?.push([cmd,a,b,c])
}
const load=data=>{
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.ok(save().equals(data),'binary round-trip v'+data[4])
}
const reload=()=>{
  const port=read(F.PORT_OPEN)
  const data=save()
  trace?.push([-3,data.length,data.readUInt32LE(data.length-4),0])
  load(data)
  if(port)step(F.PORT,1)
}
function first(id,seed=42) {
  step(-2,seed,id)
  step(F.SELECT,0)
  for(let i=0;i<8&&ship(F.UNDERWAY);i++)step(F.ADVANCE,3600)
  assert.equal(read(F.DOCKED),0)
  step(F.PORT,1)
}
function camp(){
  step(F.PORT,0)
  step(F.CAMP)
  while(read(F.CAMP_TICKS)>0)step(F.ADVANCE,3600)
  step(F.PORT,1)
}
const person=(slot,key)=>g.readGame(F.PERSON,slot,key)
const fleet=(id,key)=>g.readGame(F.FLEET,id,key)
const market=(id,key)=>g.readGame(F.MARKET,id,key)
const yard=(id,key)=>g.readGame(F.YARD,id,key)
const cargo=(id,key)=>g.readGame(F.CARGO,id,key)
const log=(...args)=>{if(process.env.LOG)console.log(read(F.WORLD_DAY),read(F.WORLD_HOUR),read(F.CREDITS),read(F.PROVISIONS),...args)}
function sail(town){
  step(F.SELECT,town)
  for(let n=0;n<40;n++){
    if(fleet(-1,F.FLEET_PENDING)>=0){
      if(read(F.GROUND_PLANET)>=0)step(F.AVOID)
      else assert.equal(engage(),F.VICTORY)
    }
    if(!ship(F.UNDERWAY))break
    if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
    step(F.ADVANCE,3600)
  }
  assert.equal(read(F.DOCKED),town)
}
function local(town){
  if(read(F.PORT_OPEN))step(F.PORT,0)
  sail(town)
  step(F.PORT,1)
  log('arrived',town)
}
function resupply(days=2){
  while(read(F.PROVISIONS)<read(F.FOOD_RATE)*days&&market(F.FOOD_PACK,F.CAN_BUY)===1) step(F.BUY_CARGO,F.FOOD_PACK)
}
function earn(goal,cap=50){
  let done=0
  for(let n=0;n<2*cap&&read(F.CREDITS)<goal&&done<cap;++n){
    const from=read(F.DOCKED)
    assert.ok(from>0)
    resupply()
    const archive=job(F.JOB_ARCHIVE,F.JOB_ID)
    const delivery=job(F.JOB_DELIVERY,F.JOB_ID)
    if(archive>0){
      log('archive',from,archive,job(F.JOB_ARCHIVE,F.JOB_TOTAL))
      step(F.JOB_ORDER,F.JOB_ACCEPT,archive)
      local(0)
      step(F.JOB_ORDER,F.JOB_COLLECT,archive)
      local(from)
      step(F.JOB_ORDER,F.JOB_CLAIM,archive)
    }else if(delivery>0){
      const ids=Array.from({length:read(F.TOWNS)},(_,i)=>g.readGame(F.TOWN,i,F.UID))
      const to=ids.indexOf(job(F.JOB_DELIVERY,F.JOB_TARGET))
      assert.ok(to>0)
      log('delivery',from,to,delivery,job(F.JOB_DELIVERY,F.JOB_TOTAL))
      step(F.JOB_ORDER,F.JOB_ACCEPT,delivery)
      local(to)
      step(F.JOB_ORDER,F.JOB_CLAIM,delivery)
    }else{
      local(from===1?2:1)
      continue
    }
    ++done
    assert.equal(read(F.HUNGER),0)
    assert.equal(read(F.UNPAID),0)
  }
  assert.ok(read(F.CREDITS)>=goal)
  return done
}
function startLocal(id,seed=42){
  first(id,seed)
  step(F.PORT,0)
  step(F.DESCEND)
  local(1)
}
function buyEquip(member,slot,kind){
  const target=F.SUPPLY_COUNT+kind
  assert.equal(market(target,F.CAN_BUY),1,"no offer "+[member,slot,kind,read(F.CREDITS)])
  step(F.BUY_CARGO,target)
  step(F.FIT_CARGO,member,slot,cargo(read(F.CARGO_COUNT)-1,F.SERIAL))
  assert.equal(g.personItem(member,slot,F.KIND),kind)
}
function develop(){
  const wasOpen=read(F.PORT_OPEN)
  if(wasOpen)step(F.PORT,0)
  for(let i=0;i<read(F.ROSTER_COUNT);i++){
    while(person(i,F.UNSPENT_RANKS)>0)step(F.RAISE,i,(1<<F.CLOSE_SKILL)|(1<<F.RANGE_SKILL)|(1<<F.CLOSE_DEFENSE))
    for(const perk of [F.PERK_REBIRTH,F.PERK_FLICKER,F.PERK_FRAME,F.PERK_ECHO,F.PERK_TUNING]){
      if(person(i,F.PERK_POINTS)&&!g.perkInfo(i,perk,F.PERK_KNOWN))step(F.LEARN_PERK,i,perk)
    }
    const pid=person(i,F.PERSON_ID)
    if(g.readGame(F.STUDIES,pid,F.FLIGHT_READY)<0&&g.readGame(F.STUDIES,pid,F.FLIGHT_ACTIVE)<0)step(F.TRAIN_FLIGHT,pid,F.FLIGHT_BRIEFING)
  }
  if(wasOpen)step(F.PORT,1)
}
function equipCrew(){
  for(let i=0;i<12;i++){
    if(i>0&&i%3===0)camp()
    resupply(3)
    buyEquip(i,F.HELMET,F.VISOR)
    buyEquip(i,F.SUIT,F.CASING)
    buyEquip(i,F.MODULE,F.DUPLEX)
    if(g.personItem(i,F.BATTERY,F.KIND)!==F.POWER_CELL)buyEquip(i,F.BATTERY,F.POWER_CELL)
  }
  while(read(F.CARGO_COUNT)>0)step(F.SELL_CARGO,0,cargo(0,F.SERIAL))
  for(let i=0;i<5;i++)step(F.BUY_CARGO,F.AMMO_PACK)
  for(let i=0;i<6;i++)step(F.BUY_CARGO,F.TOOL_PACK)
  step(F.BUY_CARGO,F.MEDICAL_PACK)
  resupply(7)
  develop()
  reload()
}
function engage(){
  const target=fleet(-1,F.FLEET_PENDING), size=fleet(target,F.FLEET_SIZE)
  const ranks=Array.from({length:read(F.ROSTER_COUNT)},(_,i)=>person(i,F.RANK)).join('')
  step(F.INTERCEPT)
  step(-1)
  const result=read(F.OUTCOME),rounds=read(F.ROUND)
  const loot=read(F.TROPHIES)+read(F.RETURNED), old=read(F.CARGO_COUNT)
  let skipped=0
  for(let i=0;i<read(F.UNITS);i++)for(let s=0;s<6;s++)if(g.itemInfo(i,s,F.DISPOSITION)===F.NO_STORAGE)skipped++
  console.log("cargo",old,loot,skipped)
  reload()
  assert.equal(read(F.TROPHIES)+read(F.RETURNED),loot)
  if(skipped){
    assert.equal(old+loot,1024)
    if(trace)writeFileSync('build/audit17-full.bin',save())
  }
  step(F.RETURN_CREW)
  assert.equal(read(F.CARGO_COUNT),old+loot)
  console.log('battle',read(F.WORLD_SEED),read(F.WORLD_DAY),target,size,ranks,result,rounds,read(F.ROSTER_COUNT),read(F.CREDITS),read(F.PROVISIONS),read(F.REPAIR_KITS))
  reload()
  return result
}
function pack(i){
  step(F.PORT,0)
  step(F.PURSUE,i)
  for(let n=0;n<40&&fleet(-1,F.FLEET_PENDING)!==i;n++){
    if(fleet(-1,F.FLEET_PENDING)>=0)step(F.AVOID)
    if(fleet(-1,F.FLEET_TRACK)!==i)step(F.PURSUE,i)
    if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
    step(F.ADVANCE,3600)
  }
  assert.equal(fleet(-1,F.FLEET_PENDING),i)
  const result=engage()
  assert.equal(result,F.VICTORY)
  develop()
  local(0)
  resupply(7)
  while(read(F.REPAIR_KITS)<80&&market(F.TOOL_PACK,F.CAN_BUY))step(F.BUY_CARGO,F.TOOL_PACK)
  while(read(F.REPAIR_DUE)>0&&read(F.REPAIR_KITS)>0)camp()
  assert.equal(read(F.HUNGER),0)
  assert.equal(read(F.UNPAID),0)
}
function beacon(i){
  step(F.PORT,0)
  step(F.ASCEND)
  step(F.COURSE,Math.round(1000*fleet(i,F.FLEET_BEACON_X)),Math.round(1000*fleet(i,F.FLEET_BEACON_Z)))
  for(let n=0;n<40;n++){
    if(fleet(-1,F.FLEET_PENDING)>=0){
      const target=fleet(-1,F.FLEET_PENDING), result=engage()
      if(target===i||result!==F.VICTORY)return target===i?result:-1
      develop()
    }
    if(fleet(i,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==i)step(F.PURSUE,i)
    if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
    step(F.ADVANCE,3600)
  }
  return -1
}
// Surface towns pay for the hull without battles, unpaid wages or hunger.
// Compare patrols from the same pre-flight save after seven pack fights.
if(!trace){
  for(let seed=1;seed<=64;++seed)for(let id=0;id<3;++id){
    startLocal(id,seed)
    const n=earn(4100),before=read(F.CREDITS)
    step(F.BUY_HULL,id===F.START_SETTLERS?F.VESPER:F.ARGOS,yard(-1,F.YARD_SERIAL))
    step(F.INSTALL,F.QUARTERS)
    reload()
    assert.equal(read(F.ROSTER_LIMIT),id===F.START_SETTLERS?24:28)
    console.log('hull',seed,id,n,read(F.WORLD_DAY),before,read(F.CREDITS))
  }
  for(const seed of [...Array.from({length:16},(_,i)=>i+1),42]){
    startLocal(F.START_SETTLERS,seed)
    earn(36000,150)
    equipCrew()
    for(let id=1;id<=7;++id)pack(id)
    const state=save()
    for(const id of [8,9]){
      load(state)
      step(F.PORT,1)
      console.log('patrol',seed,id,beacon(id))
    }
  }
  process.exit(0)
}

// No synthetic inventory, levels, edited saves or bypassed encounters.
startLocal(F.START_SETTLERS,42)
console.log('earn',earn(155000,500),read(F.CREDITS),read(F.WORLD_DAY))
equipCrew()
local(0)
for(let d=0;d<450&&read(F.CARGO_COUNT)<916;d++){
  if(d)camp()
  resupply(3)
  for(const kind of [F.POWER_CELL,F.SUIT_1,F.HELM_1,F.SUIT_2,F.HELM_2,F.SUIT_3,F.HELM_3,F.MOD_TICK,F.MOD_GLINT]){
    const offer=F.SUPPLY_COUNT+kind
    while(market(offer,F.CAN_BUY)===1)step(F.BUY_CARGO,offer)
  }
}
resupply(8)
assert.equal(read(F.CARGO_COUNT),916)
reload()
// A full purchase inventory must not strand the ship after taking loot.
// Return to port and wait for the watch patrol to respawn each time.
for(let round=0;round<10;round++){
  assert.equal(beacon(7),F.VICTORY)
  assert.equal(read(F.CAN_DEPART),1)
  if(round===0)assert.equal(read(F.CARGO_COUNT),934)
  if(round===9)break
  local(0)
  for(let d=0;d<12&&fleet(7,F.FLEET_RESULT)===F.VICTORY;d++){
    resupply(3)
    camp()
  }
  resupply(8)
  for(const [type,amount,k] of [[F.AMMO_PACK,170,F.AMMUNITION],[F.TOOL_PACK,90,F.REPAIR_KITS],[F.MEDICAL_PACK,50,F.MEDICINE]]){
    while(read(k)<amount&&market(type,F.CAN_BUY)===1)step(F.BUY_CARGO,type)
  }
  develop()
  step(F.PORT,0)
  step(F.DESCEND)
  step(F.PORT,1)
  reload()
}
assert.equal(read(F.CARGO_COUNT),1024)
local(0)
assert.equal(read(F.HUNGER),0)
assert.equal(read(F.UNPAID),0)
for(let i=read(F.CARGO_COUNT)-1;i>=0;i--)step(F.SELL_CARGO,i,cargo(i,F.SERIAL))
step(F.INSTALL,F.QUARTERS)
for(let n=0;n<6&&read(F.ROSTER_COUNT)<28;n++){
  for(let i=0;i<7&&read(F.ROSTER_COUNT)<28;i++)if(g.readGame(F.APPLICANT,i,F.CAN_BUY)===1)step(F.HIRE,i,g.readGame(F.APPLICANT,i,F.PROFILE_ID))
  resupply(9)
  if(read(F.ROSTER_COUNT)<28)camp()
}
resupply(9)
develop()
step(F.PORT,0)
step(F.DESCEND)
step(F.PORT,1)
reload()
assert.equal(read(F.ROSTER_COUNT),28)
assert.equal(read(F.WORLD_DAY),351)
for(let i=0;i<12;i++)assert.equal(person(i,F.RANK),4)
assert.equal(beacon(9),F.VICTORY)
assert.equal(read(F.ROSTER_COUNT),27)
assert.equal(read(F.WORLD_DAY),355)
assert.equal(read(F.HUNGER),0)
assert.equal(read(F.UNPAID),0)
for(let i=12;i<27;i++)assert.equal(person(i,F.XP),0)
writeFileSync('build/audit17.trace',trace.map(row=>row.join(' ')).join('\n')+'\n')
console.log('Audit17 complete',trace.length,'rows, day',read(F.WORLD_DAY))
