import {surfaceLeg30} from '../view/landing30.mjs'
// Play local orders through the public Wasm. With a release-26 module,
// also resume the old, already changed floor and an escort in motion.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance('dist/game.wasm')
const tile=(i,k)=>g.readGame(F.TILE,i,k)
const snapshot=game=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const act=(game,...args)=>assert.equal(game.act(...args),1,'order '+args)
function launch(game,seed,kind,origin=F.START_SETTLERS){
  assert.ok(game.startCampaign(seed,origin))
  act(game,F.SELECT,0)
  for(let n=0;n<20&&game.readGame(F.SHIP,0,F.UNDERWAY);n++)act(game,F.ADVANCE,3600)
  act(game,F.PORT,1)
  const order=game.readGame(F.JOB,kind,F.JOB_ID)
  if(order<0&&game===g)return -1
  act(game,F.JOB_ORDER,F.JOB_ACCEPT,order)
  surfaceLeg30(game,F)
  act(game,F.JOB_ORDER,F.JOB_LAND,order)
  return order
}
function resume(source,campaign=true){
  const before=snapshot(source)
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),before.length).set(before)
  assert.equal(campaign?g.restoreCampaign(before.length,F.GALAXY):g.restore(before.length),campaign?before[4]:1)
  assert.deepEqual(snapshot(g),before)
}
function neighbors(p){
  return Array.from({length:6},(_,d)=>g.neighbor(p,d)).filter(v=>v>=0)
}
for(const kind of [F.JOB_SHUTTLE,F.JOB_DOWNLOAD]){
  let hall=0,wired=0
  for(let seed=0;seed<8000&&hall+wired<160;seed++){
    if(launch(g,seed,kind)<0)continue
    if(g.readGame(F.GAME,0,F.URBAN_KIND)>=0)continue
    const key=kind===F.JOB_SHUTTLE?F.SHUTTLE_CRATE:F.DATA_CELL
    const post=g.readGame(F.JOB,-1,key)
    const anchors=[F.LOT_WALL,F.LOT_MACHINE,F.LOT_CRATE]
    const nearby=neighbors(post)
    assert.ok(post>=0)
    assert.equal(tile(post,F.COVER),F.OPEN)
    assert.equal(tile(post,F.DEPLOYMENT),-1)
    assert.equal(tile(post,F.OCCUPANT),-1)
    assert.equal(tile(post,F.PIPE_END),-1)
    assert.ok(![F.LOT_GATE,F.LOT_DOCK].includes(tile(post,F.DISTRICT_PART)))
    assert.ok(nearby.every(p=>tile(p,F.PROP_KIND)!==F.PULSE_DRUM))
    if(tile(post,F.DISTRICT_PART)===F.LOT_HALL)hall++
    else if(nearby.some(p=>anchors.includes(tile(p,F.DISTRICT_PART))))wired++
    if(kind===F.JOB_DOWNLOAD){
      const gates=[F.DATA_GATE_A,F.DATA_GATE_B].map(k=>g.readGame(F.JOB,-1,k))
      assert.equal(new Set([post,...gates]).size,3)
      for(const gate of gates)assert.equal(tile(gate,F.COVER),F.OPEN)
    }
    // With all reserved people still in place, reach the post without
    // opening a door or passing through the duct.
    const save=snapshot(g),occupied=new Set()
    for(let i=0;i<g.readGame(F.GAME,0,F.UNITS);i++)occupied.add(save.readInt32LE(1056+i*4))
    const start=g.readGame(F.UNIT,0,F.ENTRY_CELL)+1
    const seen=new Set([start])
    for(const p of seen)for(const v of neighbors(p))
      if(!occupied.has(v)&&tile(v,F.COVER)===F.OPEN&&g.contact(p,v))seen.add(v)
    assert.ok(seen.has(post),'unreachable post '+[kind,seed,post])
    resume(g)
    assert.equal(g.readGame(F.JOB,-1,key),post)
  }
  console.log('service points',kind,{hall,wired})
  assert.equal(hall+wired,160)
}
if(process.argv[2]){
  const old=instance(process.argv[2])
  const active=()=>old.readGame(F.GAME,0,F.ACTIVE),job=k=>old.readGame(F.JOB,-1,k)
  function turn(id,round){
    for(let i=0;i<60;i++){
      if(active()===id&&old.readGame(F.GAME,0,F.ROUND)===round)return
      act(old,old.readGame(F.GAME,0,F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
    }
    assert.fail('old turn '+[id,round])
  }
  assert.ok(old.startFormation(42,F.SURFACE,0))
  assert.ok(old.restartBattle(6,F.DECK,0))
  act(old,F.MOVE,0,434)
  act(old,F.USE_PANEL,0,435)
  turn(3,1)
  act(old,F.ATTACK,3,628)
  resume(old,false)
  assert.equal(tile(474,F.PROP_KIND),F.DOOR_OPEN)
  assert.equal(tile(628,F.PROP_KIND),F.BURNT_DRUM)
  const order=launch(old,1,F.JOB_SHIFT,F.START_FOUNDERS)
  resume(old)
  turn(2,1)
  act(old,F.MOVE,2,job(F.SHIFT_LOWER))
  act(old,F.JOB_ORDER,F.JOB_SHIFT_POWER,order)
  resume(old)
  turn(0,1)
  act(old,F.MOVE,0,job(F.SHIFT_UPPER))
  act(old,F.JOB_ORDER,F.JOB_SHIFT_LIFT,order)
  resume(old)
  turn(0,2)
  act(old,F.MOVE,0,job(F.SHIFT_UPPER)+4)
  resume(old)
  assert.equal(g.readGame(F.JOB,-1,F.SHIFT_WORKERS),job(F.SHIFT_UPPER)+4)
  assert.ok(g.voyageAuto())
  assert.equal(g.readGame(F.GAME,0,F.OUTCOME),F.VICTORY)
  console.log('v52 shutter and drum, v56 lift and escort recovered from',process.argv[2])
}
