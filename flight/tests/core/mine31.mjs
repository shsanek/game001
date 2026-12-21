// Exercise the packaged Wasm, including physical courses on the surface.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const g=instance('dist/game.wasm')
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const ore=(k,id=-1)=>g.readGame(F.MINE,id,k),unit=(i,k)=>g.readGame(F.UNIT,i,k)
const action=(...args)=>assert.equal(g.act(...args),1,'refused '+args)
const data=(sim=g)=>Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
let loads=0,denied=0
function deny(...args){
  const old=data()
  assert.equal(g.act(...args),0,'accepted '+args)
  assert.ok(old.equals(data()))
  denied++
}
function load(bytes=data(),bad=false){
  const before=bad?data():bytes
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bad?0:bytes[4],'reload wave '+ore(F.ORE_WAVE)+' turn '+read(F.ROUND)+' actor '+read(F.ACTIVE))
  assert.ok(before.equals(data()))
  loads++
}
function fly(){
  for(let i=0;i<90;i++){
    if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){action(F.AVOID);continue}
    if(!ship(F.UNDERWAY))return
    if(ship(F.PAUSED))action(F.PAUSE_FLIGHT)
    action(F.ADVANCE,3600)
  }
  throw Error('flight timeout')
}
let site=-1
const order=k=>action(F.MINE_ORDER,k,site)
function land(seed){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  action(F.SELECT,0)
  fly()
  action(F.PORT,1)
  site=ore(F.ORE_OFFER)
  assert.ok(site>=0)
  const credits=read(F.CREDITS)
  deny(F.MINE_ORDER,F.MINE_BUY,site+1)
  order(F.MINE_BUY)
  assert.equal(read(F.CREDITS),credits-ore(F.ORE_FEE))
  deny(F.MINE_ORDER,F.MINE_BUY,site)
  action(F.PORT)
  load()
  deny(F.MINE_ORDER,F.MINE_LAND,site)
  action(F.DESCEND)
  const p=[F.ORE_X,F.ORE_Y,F.ORE_Z].map(k=>ore(k))
  assert.ok(Math.abs(Math.hypot(...p)-1)<1e-10)
  deny(F.MINE_ORDER,F.MINE_LAND,site)
  action(F.COURSE,...p.map(x=>Math.round(x*1e6)))
  fly()
  load()
  assert.equal(ore(F.ORE_DISTANCE),0)
  deny(F.MINE_ORDER,F.MINE_LAND,site+1)
  order(F.MINE_LAND)
  assert.equal(ore(F.ORE_ACTIVE),1)
  load()
  deny(F.MINE_ORDER,F.MINE_START,site)
  deny(F.MINE_ORDER,F.MINE_GO,site)
}
function move(){
  const a=read(F.ACTIVE),d=ore(F.ORE_PATH)
  if(d<0)return false
  if(g.previewPath(a,d))return !!g.act(F.MOVE,a,d)
  let best=0,cell=-1
  for(let i=0;i<read(F.TILES);i++){
    const step=ore(F.ORE_PATH,i)
    if(step>best&&g.previewPath(a,i)){cell=i;best=step}
  }
  return cell>=0&&!!g.act(F.MOVE,a,cell)
}
function start(){
  const drill=ore(F.ORE_DRILL)
  for(let i=0;i<50&&!ore(F.ORE_ALLOWED,F.MINE_START);i++){
    if(!move())action(F.END_TURN,read(F.ACTIVE))
  }
  assert.equal(unit(read(F.ACTIVE),F.CELL),drill)
  order(F.MINE_START)
  assert.equal(ore(F.ORE_WAVE),1)
  assert.equal(ore(F.ORE_DEPLOYED),1)
  if(unit(12,F.CELL)>=0)assert.equal(unit(12,F.CELL),ore(F.ORE_GATE,0))
  assert.equal(new Set([0,1,2].map(i=>ore(F.ORE_GATE,i))).size,3)
  load()
  deny(F.MINE_ORDER,F.MINE_START,site)
  deny(F.MINE_ORDER,F.MINE_GO,site)
}
function battle(wave,retreat=false){
  for(let i=0;i<400&&!read(F.OUTCOME);i++){
    const a=read(F.ACTIVE),w=ore(F.ORE_WAVE)
    assert.equal(ore(F.ORE_DEPLOYED)+ore(F.ORE_WAITING),w*(w+1)/2)
    assert.equal(ore(F.ORE_NEXT),w+1)
    if(read(F.AUTOMATIC))action(F.AUTO_STEP,a)
    else if(retreat&&w>=wave)action(F.RETREAT,a)
    else if(w>=wave&&ore(F.ORE_ALLOWED,F.MINE_GO))order(F.MINE_GO)
    else if(w>=wave&&move()){}
    else {
      let hit=false
      for(let j=12;j<24;j++){
        const c=unit(j,F.CELL)
        if(c>=0&&g.previewAttack(a,c)&&g.act(F.ATTACK,a,c)){hit=true;break}
      }
      if(!hit)action(F.END_TURN,a)
    }
    load()
  }
}

function tamper(word,value){
  const bytes=data()
  assert.equal(bytes[4],72)
  // Last trailer contains the claim, wave receipts, births and old modifiers.
  const planets=42,offset=bytes.length-4*(1+6+planets+4+12+3*64)
  bytes.writeInt32LE(value,offset+4*word)
  let sum=2166136261
  for(const n of bytes.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  load(bytes,true)
}
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const seed of [1,42]){
    assert.ok(old.startCampaign(seed,F.START_FOUNDERS))
    load(data(old))
    assert.equal(ore(F.ORE_SITE),-1)
    assert.equal(ore(F.ORE_CARGO),0)
    assert.ok(old.act(F.SELECT,0))
    while(old.readGame(F.SHIP,0,F.UNDERWAY)){
      if(old.readGame(F.SHIP,0,F.PAUSED))assert.ok(old.act(F.PAUSE_FLIGHT))
      assert.ok(old.act(F.ADVANCE,3600))
    }
    assert.ok(old.act(F.DESCEND))
    load(data(old))
    assert.equal(ore(F.ORE_SITE),-1)
  }
}
// A commission can temporarily take over the course. It cannot claim
// the survey or erase it on cancellation.
assert.ok(g.startCampaign(42,F.START_FOUNDERS))
action(F.SELECT,0)
fly()
action(F.PORT,1)
site=ore(F.ORE_OFFER)
order(F.MINE_BUY)
const job=g.readGame(F.JOB,F.JOB_HUNT,F.JOB_ID)
assert.ok(job>0)
action(F.JOB_ORDER,F.JOB_ACCEPT,job)
assert.equal(ore(F.ORE_SITE),site)
assert.equal(ore(F.ORE_TRACK),0)
action(F.JOB_ORDER,F.JOB_CANCEL,job)
assert.equal(ore(F.ORE_TRACK),1)
action(F.PORT)
load()
land(42)
const ground=data()
for(let j=0;j<8;j++)action(F.END_TURN,read(F.ACTIVE))
assert.equal(ore(F.ORE_WAVE),0)
assert.equal(ore(F.ORE_AMOUNT),0)
assert.equal(ore(F.ORE_DEPLOYED),0)
load()
load(ground)
start()
tamper(0,site+1)
tamper(1,1)
tamper(49,read(F.ROUND)+1)
tamper(52,read(F.ROUND)+1)
const campaign=data(),credits=read(F.CREDITS)
for(const target of [2,3,4,8]){
  load(campaign)
  battle(target)
  assert.equal(read(F.SAMPLE_YIELD),0)
  assert.equal(ore(F.ORE_CARGO),0)
  const total=ore(F.ORE_AMOUNT),outcome=read(F.OUTCOME)
  assert.equal(outcome,target===8?F.DEFEAT:F.VICTORY)
  if(target===8){
    assert.ok(ore(F.ORE_DEPLOYED)>12&&ore(F.ORE_WAITING)>0)
  }
  const closed=data()
  action(F.RETURN_CREW)
  load()
  assert.equal(read(F.CREDITS),credits)
  assert.equal(ore(F.ORE_CARGO),outcome===F.VICTORY?total:0)
  assert.equal(ore(F.ORE_SITE),outcome===F.VICTORY?-1:site)
  deny(F.RETURN_CREW)
  const expected=data()
  load(closed)
  action(F.RETURN_CREW)
  assert.ok(expected.equals(data()))
  if(outcome===F.DEFEAT){
    assert.equal(ore(F.ORE_LOST),1)
    console.log('wave',target,'lost',total,'units, no payout')
    continue
  }
  tamper(1,total+1)
  deny(F.MINE_ORDER,F.MINE_SELL,site)
  deny(F.MINE_ORDER,F.MINE_LAND,site)
  action(F.SELECT,0)
  fly()
  action(F.PORT,1)
  assert.notEqual(ore(F.ORE_OFFER),site)
  const price=ore(F.ORE_PRICE),kits=read(F.REPAIR_KITS),balance=read(F.CREDITS)
  deny(F.MINE_ORDER,F.MINE_SELL,site+1)
  if(target===3){
    order(F.MINE_REFINE)
    assert.equal(read(F.REPAIR_KITS)-kits,ore(F.ORE_KITS))
  }
  for(let i=ore(F.ORE_CARGO);i>0;i--)order(F.MINE_SELL)
  assert.equal(ore(F.ORE_RETURNS),price*ore(F.ORE_SOLD))
  assert.equal(read(F.CREDITS)-balance,ore(F.ORE_RETURNS))
  deny(F.MINE_ORDER,F.MINE_REFINE,site)
  deny(F.MINE_ORDER,F.MINE_SELL,site)
  action(F.PORT)
  load()
  console.log('wave',target,'raised',total,'value',price*total,'margin before wages',price*total-ore(F.ORE_FEE))
}
load(campaign)
battle(2,true)
assert.notEqual(read(F.OUTCOME),F.VICTORY)
action(F.RETURN_CREW)
assert.equal(ore(F.ORE_CARGO),0)
assert.equal(ore(F.ORE_SITE),site)
load()
order(F.MINE_LAND)
assert.equal(ore(F.ORE_WAVE),0)
load()
const summary={}
for(let seed=1;seed<=30;seed++){
  land(seed)
  const before=data()
  assert.ok(g.voyageAuto())
  assert.notEqual(read(F.OUTCOME),F.ONGOING)
  load()
  load(before)
  start()
  const wave=seed%7+2
  battle(wave)
  const outcome=read(F.OUTCOME)
  assert.notEqual(outcome,F.ONGOING)
  action(F.RETURN_CREW)
  load()
  const bucket=wave<5?'early':'late'
  const row=summary[bucket]??={won:0,lost:0,units:0}
  row[outcome===F.VICTORY?'won':'lost']++
  row.units+=ore(F.ORE_CARGO)
}
assert.ok(summary.early.won&&summary.late.lost)
console.log('mine31',summary,{loads,denied})
