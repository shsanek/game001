import {signedJob31} from './demand31.mjs'
import {dock31} from './dock31.mjs'
// Use ordinary world actions to make both ships close the last stretch.
// Optional argument: version 21 browser Wasm, for already active deck saves.
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'

const {F,game}=loadPage()
const read=(g,k)=>g.readGame(F.GAME,0,k)
const act=(g,...args)=>assert.equal(g.act(...args),1,'command '+args)
const data=g=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const step=g=>act(g,read(g,F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(g,F.ACTIVE))
function reload(bytes){
  game.start(7,F.ORBIT)
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
  assert.equal(game.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  assert.deepEqual(data(game),bytes)
}
function contact(g,seed,kind,pursue){
  const job=(i,k)=>g.readGame(F.JOB,i,k)
  const fleet=(i,k)=>g.readGame(F.FLEET,i,k)
  const ship=k=>g.readGame(F.SHIP,0,k)
  function tick(){
    if(ship(F.PAUSED))act(g,F.PAUSE_FLIGHT)
    act(g,F.ADVANCE,3600)
  }
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  act(g,F.SELECT,0)
  for(let n=0;n<40&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(g,F.DOCKED),0)
  act(g,F.PORT,1)
  const target=job(F.JOB_HUNT,F.JOB_TARGET)&255
  const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(F.JOB_HUNT,k)*1000))
  if(g===game&&kind>=0&&job(kind,F.JOB_ID)<0)signedJob31(g,F,kind)
  else if(kind>=0)act(g,F.JOB_ORDER,F.JOB_ACCEPT,job(kind,F.JOB_ID))
  act(g,F.PORT)
  act(g,F.COURSE,...course)
  let followed=false
  for(let i=0;i<60&&fleet(-1,F.FLEET_PENDING)<0;i++){
    if(pursue&&fleet(target,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==target){
      act(g,F.PURSUE,target)
      followed=true
    }
    tick()
  }
  assert.equal(followed,pursue)
  assert.equal(fleet(-1,F.FLEET_PENDING),target)
  assert.equal(fleet(-1,F.FLEET_SITE),F.DECK)
  assert.equal(fleet(target,F.FLEET_STATE),pursue&&g===game?F.PATROLLING:F.HUNTING)
}
const state=k=>read(game,k)
const cell=i=>game.readGame(F.UNIT,i,F.CELL)
function openDeck(){
  assert.equal(state(F.SITE),F.DECK)
  assert.equal(state(F.INFILTRATION),0)
  assert.equal(state(F.DISTRICT_LAYOUT),19)
  let hidden=0
  for(let i=0;i<state(F.TILES);i++){
    assert.equal(game.readGame(F.TILE,i,F.EXPOSURE),0)
    if(!game.readGame(F.TILE,i,F.EXPLORED)){
      hidden++
      assert.equal(game.readGame(F.TILE,i,F.OCCUPANT),-1)
    }
  }
  assert.ok(hidden>500)
}
for(const pursue of [true,false]){
  for(const kind of [F.JOB_HUNT,-1,F.JOB_DELIVERY,F.JOB_ARCHIVE]){
    const hunt=kind===F.JOB_HUNT
    contact(game,hunt?(pursue?71:41):pursue?6:0,kind,pursue)
    reload(data(game))
    assert.equal(state(F.INFILTRATION),0)
    const ticks=state(F.WORLD_TICKS)
    dock31(game,F)
    assert.equal(state(F.WORLD_TICKS),ticks)
    assert.equal(state(F.DECK_MODEL),pursue?F.DECK_SWIFT:F.DECK_VESPER)
    openDeck()
    reload(data(game))
    assert.equal(state(F.BEACON_CELL),-1)
    assert.equal(state(F.BEACON_HOLDER),-1)
    if(hunt){
      // The hidden carrier acts first, before any move, detection or attack.
      assert.equal(state(F.ACTIVE),12)
      assert.equal(cell(12),-1)
      step(game)
      assert.equal(game.readGame(F.LOG,0,F.AI_INTENT),F.INTENT_CARRY)
      assert.equal(cell(12),pursue?359:555)
      assert.equal(state(F.BEACON_CELL),cell(12))
      assert.equal(state(F.ATTEMPTS),0)
    }else{
      // The unmarked ship goes straight for the party, even during another job.
      for(let n=0;n<12&&!state(F.ATTEMPTS);n++)step(game)
      assert.equal(state(F.ATTEMPTS),1)
      assert.equal(game.readGame(F.ACTION,0,F.ACTOR),12)
      assert.equal(state(F.BEACON_CELL),-1)
    }
    assert.equal(state(F.ROUND),1)
    reload(data(game))
    openDeck()
    assert.ok(game.voyageAuto())
    assert.equal(state(F.OUTCOME),F.VICTORY)
    reload(data(game))
    act(game,F.RETURN_CREW)
    assert.equal(game.readGame(F.JOB,-1,F.JOB_KIND),kind)
    if(hunt)assert.equal(game.readGame(F.JOB,-1,F.JOB_RETURNING),1)
    reload(data(game))
  }
}
console.log('Open decks: 2 directions × hunt, unassigned, delivery and archive. First-round AI, fog, reloads and return OK')

if(process.argv[2]){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  contact(old,42,F.JOB_HUNT,true)
  assert.equal(read(old,F.INFILTRATION),1)
  reload(data(old))
  assert.equal(state(F.INFILTRATION),0)
  dock31(game,F)
  openDeck()
  act(old,F.INTERCEPT)
  act(old,F.MOVE,2,204)
  for(let i=0;i<20&&(read(old,F.ROUND)<2||read(old,F.ACTIVE)!==2);i++)step(old)
  act(old,F.PLAN_ORDER,2,F.MOVE)
  act(old,F.SELECT,208)
  reload(data(old))
  assert.equal(state(F.INFILTRATION),1)
  assert.equal(state(F.PLANNED_COMMAND),F.MOVE)
  assert.equal(game.previewPath(2,208),1)
  assert.equal(game.routeInfo(0,F.PATH_EXPOSURE),2)
  act(old,F.MOVE,2,208)
  reload(data(old))
  assert.equal(state(F.INFILTRATION),2)
  assert.equal(cell(2),206)
  assert.equal(state(F.BEACON_CELL),247)
  assert.ok(game.voyageAuto())
  assert.equal(state(F.OUTCOME),F.VICTORY)
  console.log('Version 21: old pending contact opens in combat. Quiet and alerted deck saves resumed in place')
}
