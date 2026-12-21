import {signedJob31} from './demand31.mjs'
import {dock31} from './dock31.mjs'
// The module embedded in the packaged game. Optional input is the Wasm
// from campaign 22, to resume an actual old contact and in-progress deck.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadPage} from './packed.mjs'

const {F,game}=loadPage()
let g=game,loads=0
const r=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const h=(k,i=-1)=>g.readGame(F.HULL,i,k),job=(k,i=F.JOB_HUNT)=>g.readGame(F.JOB,i,k)
const fleet=(k,i=-1)=>g.readGame(F.FLEET,i,k),yard=(k,i=F.SWIFT)=>g.readGame(F.YARD,i,k)
const person=(slot,k)=>g.readGame(F.PERSON,slot,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
function blocked(...args){
  const before=snapshot()
  assert.equal(g.act(...args),0,'rejected '+args)
  assert.deepEqual(snapshot(),before)
}
function restore(bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  return g.restoreCampaign(bytes.length,F.GALAXY)
}
function reload(bytes=snapshot()){
  g.start(1,F.ORBIT)
  assert.equal(restore(bytes),bytes[4])
  assert.deepEqual(snapshot(),bytes)
  ++loads
}
function reject(offset,value){
  const before=snapshot(),bytes=Buffer.from(before)
  assert.equal(bytes[4],65)
  const report=40
  assert.equal(bytes.readUInt32LE(bytes.length-report-4),48)
  bytes.writeUInt32LE(value,bytes.length-report-offset)
  let sum=2166136261
  for(const x of bytes.subarray(0,-4))sum=Math.imul(sum^x,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  assert.equal(restore(bytes),0)
  assert.deepEqual(snapshot(),before)
}
function tick(n=3600){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,n)
}
function travel(){
  for(let n=0;n<80&&ship(F.UNDERWAY)&&fleet(F.FLEET_PENDING)<0;++n)tick()
}
function port(id){
  act(F.SELECT,id)
  travel()
  assert.equal(r(F.DOCKED),id)
  act(F.PORT,1)
}
function start(seed){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  port(0)
}
function board(chase=false,interloper){
  const target=job(F.JOB_TARGET)&255
  const destination=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
  act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
  act(F.PORT)
  act(F.COURSE,...destination)
  let pursued=false
  for(let n=0;n<60&&fleet(F.FLEET_PENDING)<0;n++){
    if(chase&&fleet(F.FLEET_VISIBLE,target)===1&&fleet(F.FLEET_TRACK)!==target){
      act(F.PURSUE,target)
      pursued=true
    }
    tick()
  }
  assert.equal(pursued,chase)
  assert.equal(fleet(F.FLEET_PENDING),interloper??target)
}
function retreat(){
  for(let n=0;n<300&&!r(F.OUTCOME);n++)act(r(F.AUTOMATIC)?F.AUTO_STEP:F.RETREAT,r(F.ACTIVE))
  assert.equal(r(F.OUTCOME),F.RETREATED)
}
function settle(){
  const hp=h(F.HULL_AFTER),bill=h(F.HULL_BILL)
  const ticks=r(F.WORLD_TICKS)
  reload()
  act(F.RETURN_CREW)
  assert.equal(r(F.WORLD_TICKS),ticks)
  assert.equal(h(F.HULL_HP),hp)
  assert.equal(h(F.HULL_BILL),bill)
  assert.equal(h(F.HULL_DEFENDING),0)
  blocked(F.RETURN_CREW)
  reload()
}
function repair(part,price){
  const paid=h(F.HULL_RECEIPT),cash=r(F.CREDITS),outlay=r(F.OUTLAY)
  assert.equal(h(F.HULL_REPAIR,part),price)
  blocked(F.REPAIR_HULL,part,price-1,paid)
  blocked(F.REPAIR_HULL,part,price,paid+1)
  act(F.REPAIR_HULL,part,price,paid)
  assert.equal(r(F.OUTLAY),outlay+price)
  assert.equal(r(F.CREDITS),cash-price)
  assert.equal(h(F.HULL_RECEIPT),paid+price)
  blocked(F.REPAIR_HULL,part,price,paid)
  reload()
  act(F.PORT,1)
}

// Active pursuit and a resolved shore mission never bill our ship.
for(const seed of [11,13]){
  start(seed)
  board(true)
  assert.equal(fleet(F.FLEET_SITE),seed===11?F.DECK:F.SURFACE)
  assert.equal(h(F.HULL_DEFENDING),0)
  dock31(g,F)
  assert.equal(r(F.INFILTRATION),seed===11?0:1)
  retreat()
  settle()
  assert.equal(h(F.HULL_HP),100)
  assert.equal(h(F.HULL_BILL),0)
}
console.log('Pursuit and shore retreat leave our hull intact')

// Defence before launch, on the deck, while reviewing the report and
// after return. Physical settlement happens once, not when reading a quote.
start(53)
act(F.INSTALL,F.INFIRMARY)
board()
assert.equal(h(F.HULL_DEFENDING),1)
assert.equal(h(F.HULL_SURRENDER),50)
reload()
dock31(g,F)
assert.equal(r(F.INFILTRATION),0)
assert.equal(h(F.HULL_AFTER),92)
reload()
// Let the boarders close in. This leaves an injured patient for the ward.
for(let n=0;n<12;n++)act(r(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,r(F.ACTIVE))
assert.ok(g.voyageAuto())
assert.equal(r(F.OUTCOME),F.VICTORY)
assert.ok(r(F.ROUND)>=4)
assert.equal(h(F.HULL_HP),100)
assert.equal(h(F.HULL_AFTER),80)
assert.equal(h(F.MODULE_BROKEN,F.INFIRMARY),1)
assert.equal(h(F.HULL_BILL),100)
settle()
assert.equal(r(F.CAN_DEPART),1)
blocked(F.REPAIR_HULL,-1,40,0)
const patient=person(2,F.PERSON_ID),hp=person(2,F.HP)
act(F.BERTH,patient,0)
assert.equal(g.readGame(F.WARD,patient,F.WARD_EXTRA),0)
reload()
const due=g.personItem(2,F.MODULE,F.CONDITION)
act(F.SELECT,0)
tick(265)
assert.equal(person(2,F.HP),hp+1)
assert.equal(g.personItem(2,F.MODULE,F.CONDITION),due+2)
travel()
assert.equal(r(F.DOCKED),0)
act(F.PORT,1)
const cash=r(F.CREDITS)
repair(-1,40)
assert.equal(h(F.HULL_SERVICE),3)
assert.equal(h(F.MODULE_BROKEN,F.INFIRMARY),1)
repair(F.INFIRMARY,60)
assert.equal(h(F.HULL_HP),100)
assert.equal(h(F.HULL_BILL),0)
assert.equal(r(F.CREDITS),cash-100)
assert.equal(h(F.MODULE_BROKEN,F.INFIRMARY),0)
reject(24,101)
reject(20,1)
reject(16,1)
reject(12,10000)
reject(8,10)
console.log('Victory 100 → 80, damaged ward, hourly upkeep, partial repairs, ledger and corrupt imports OK')

// Leave the ship at half strength and decline the yard. At the second
// boarding, both outcomes must be playable from one ordinary campaign save.
start(19)
act(F.INSTALL,F.INFIRMARY)
board()
dock31(g,F)
retreat()
settle()
assert.equal(h(F.HULL_HP),50)
assert.equal(h(F.HULL_BILL),160)
port(0)
act(F.PORT)
act(F.SELECT,3)
travel()
assert.equal(fleet(F.FLEET_PENDING),1)
assert.equal(h(F.HULL_DEFENDING),1)
assert.equal(h(F.HULL_SURRENDER),0)
dock31(g,F)
const second=snapshot()
reload()
retreat()
assert.equal(h(F.HULL_AFTER),0)
settle()
assert.equal(h(F.HULL_HP),0)
assert.equal(r(F.ROSTER_COUNT),3)
assert.equal(r(F.CAN_DEPART),0)
for(const cmd of [F.ADVANCE,F.PAUSE_FLIGHT,F.SELECT,F.PORT,F.PURSUE,F.INTERCEPT,F.REORDER,F.BUY_HULL])blocked(cmd,1)
blocked(F.REPAIR_HULL,-1,200,0)
reload(second)
assert.ok(g.voyageAuto())
assert.equal(r(F.OUTCOME),F.VICTORY)
settle()
assert.ok(h(F.HULL_HP)>0&&r(F.CAN_DEPART))
console.log('Second defence from 50/100: loss freezes the campaign, victory leaves '+h(F.HULL_HP)+'/100')

// A rout at the same threshold is final, even without ordering retreat.
start(10)
act(F.INSTALL,F.INFIRMARY)
board()
dock31(g,F)
retreat()
settle()
port(0)
act(F.PORT)
act(F.SELECT,3)
travel()
assert.equal(h(F.HULL_SURRENDER),0)
dock31(g,F)
assert.ok(g.voyageAuto())
assert.equal(r(F.OUTCOME),F.DEFEAT)
assert.equal(h(F.HULL_AFTER),0)
settle()
assert.equal(r(F.CAN_DEPART),0)
console.log('Loss after defeat without issuing retreat OK')

// Five ordinary deliveries finance the larger module and a hull swap.
start(2)
for(let n=0;n<5;n++){
  if(r(F.PROVISIONS)<20&&g.readGame(F.MARKET,F.FOOD_PACK,F.CAN_BUY))act(F.BUY_CARGO,F.FOOD_PACK)
  const quote=job(F.JOB_ID,F.JOB_DELIVERY)
  const id=quote>0?quote:signedJob31(g,F,F.JOB_DELIVERY)
  if(quote>0)act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  const to=job(F.JOB_TARGET,-1)&255
  act(F.PORT)
  port(to)
  act(F.JOB_ORDER,F.JOB_CLAIM,id)
}
assert.equal(r(F.DOCKED),4)
act(F.INSTALL,F.QUARTERS)
const quarters=snapshot()
for(const both of [true,false]){
  reload(quarters)
  act(F.PORT,1)
  if(both)act(F.INSTALL,F.INFIRMARY)
  // This now-distant course is a free flight, with the old waypoint
  // rounded to map precision. No job should pay for this patrol.
  assert.equal(job(F.JOB_ID),-1)
  act(F.PORT)
  act(F.COURSE,17863,-44517)
  travel()
  assert.equal(fleet(F.FLEET_PENDING),6)
  assert.equal(h(F.HULL_DEFENDING),1)
  dock31(g,F)
  retreat()
  settle()
  assert.equal(h(F.HULL_BILL),both?250:190)
  assert.equal(h(F.MODULE_BROKEN,F.QUARTERS),1)
  assert.equal(r(F.FOOD_RATE),9)
  const meals=r(F.PROVISIONS),forecast=g.readGame(F.FORECAST,4,F.FOOD_USED)
  port(4)
  assert.equal(meals-r(F.PROVISIONS),forecast)
  assert.equal(yard(F.YARD_CREDIT),1200)
  assert.equal(yard(F.YARD_COST),600)
  const serial=yard(F.YARD_SERIAL),cash=r(F.CREDITS)
  if(both){
    assert.equal(yard(F.YARD_BLOCK),F.YARD_FUNDS)
    blocked(F.BUY_HULL,F.SWIFT,serial)
    repair(F.QUARTERS,90)
    repair(F.INFIRMARY,60)
    repair(-1,100)
    assert.equal(r(F.FOOD_RATE),6)
    assert.equal(yard(F.YARD_CREDIT),1300)
    assert.equal(r(F.CREDITS),cash-250)
  }else{
    act(F.BUY_HULL,F.SWIFT,serial)
    assert.equal(r(F.CREDITS),cash-600)
    assert.equal(yard(F.YARD_EARNED),1200)
    assert.equal(h(F.HULL_HP),100)
    assert.equal(h(F.HULL_BILL),90)
    assert.equal(r(F.ROSTER_LIMIT),16)
    reload()
    act(F.PORT,1)
    repair(F.QUARTERS,90)
    assert.equal(r(F.FOOD_RATE),6)
    assert.equal(r(F.CREDITS),cash-690)
  }
}
console.log('Quarters: forecast and actual rations agree. Trade-in reduced by 100. Module damage transfers.')

if(process.argv[2]){
  g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  start(6)
  const legacy=snapshot()
  board()
  const pending=snapshot()
  dock31(g,F)
  const deck=snapshot()
  g=game
  for(const saved of [pending,deck]){
    reload(saved)
    if(saved===pending)dock31(g,F)
    assert.equal(h(F.HULL_DEFENDING),0)
    retreat()
    settle()
    assert.equal(h(F.HULL_HP),100)
  }
  reload(legacy)
  act(F.PORT,1)
  board()
  assert.equal(h(F.HULL_DEFENDING),1)
  console.log('Legacy contact and active battle unchanged. New defence works on an older flight.')
}
console.log(loads+' byte-identical campaign reloads')
