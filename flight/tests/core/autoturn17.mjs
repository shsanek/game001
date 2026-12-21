import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]||'dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k)
const unit=(id,k)=>g.readGame(F.UNIT,id,k)
const option=()=>[read(F.REMAINING_COMMAND),read(F.REMAINING_ACTION)]
const load=bytes=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length))
}
let tested=0
// Cross-check the fast query against regular public previews and swaps.
// Include every destination, not just the current order or highlighted cells.
function verify(){
  const initial=save(),a=read(F.ACTIVE),cells=Array.from({length:read(F.TILES)},(_,i)=>i)
  const expected=[]
  if(cells.some(id=>g.previewPath(a,id)))expected.push([F.MOVE,0])
  for(let id=0;id<F.ACTION_COUNT;id++)
    if(cells.some(cell=>g.previewSkill(a,cell,id)))expected.push([F.ATTACK_SKILL,id])
  for(let id=0;id<F.PERK_COUNT;id++)
    if(cells.some(cell=>g.previewPerk(a,id,cell)===F.READY))expected.push([F.USE_PERK,id])
  for(const slot of [F.BACKUP,F.SPARE])
    if(g.itemInfo(a,slot,F.SWAP_REASON)===F.READY)expected.push([F.EQUIP,slot])
  const found=option()
  if(expected.length)assert.ok(expected.some(([cmd,id])=>cmd===found[0]&&id===found[1]))
  else assert.deepEqual(found,[F.END_TURN,-1])
  assert.deepEqual(save(),initial)
  assert.deepEqual(option(),found)
  tested++
  return found
}
g.start(42,F.TACTICAL)
const entry=save()
// Current routes leave five points at 29. At 94 and 30 the actor has
// two points left, but only at 30 can they still move.
for(const [id,ap,cmd] of [[82,0,F.END_TURN],[44,1,F.END_TURN],[29,5,F.MOVE],[94,2,F.END_TURN],[30,2,F.MOVE],[43,3,F.MOVE]]){
  load(entry)
  assert.ok(g.act(F.MOVE,0,id,0))
  assert.equal(unit(0,F.AP),ap)
  assert.equal(verify()[0],cmd)
  const bytes=save()
  load(bytes)
  assert.deepEqual(save(),bytes)
  assert.equal(option()[0],cmd)
}
for(const [seed,id,ap,cmd] of [[34,160,1,F.END_TURN],[2,279,2,F.MOVE],[1,358,0,F.END_TURN]]){
  assert.ok(g.startBattle(seed,F.SURFACE,0))
  assert.ok(g.act(F.MOVE,0,id,0))
  assert.equal(unit(0,F.AP),ap)
  assert.equal(verify()[0],cmd)
}
load(entry)
assert.ok(g.act(F.MOVE,0,56,0))
assert.ok(g.act(F.SELECT,62,0,0))
assert.ok(g.previewPath(0,43))
assert.ok(g.previewSkill(0,62,F.PULSE))
g.prepareZone(0,F.ATTACK_SKILL,F.PULSE)
const details=()=>[save(),g.routeInfo(1,F.PATH_CELL),g.routeInfo(0,F.PATH_AP),g.reactionRisk(),
  g.actionInfo(F.AIM_CELL),g.actionInfo(F.PROBABILITY),g.actionInfo(F.REASON),
  ...Array.from({length:read(F.TILES)},(_,i)=>g.readGame(F.TILE,i,F.ACTION_ZONE))]
const before=details()
for(let n=0;n<100;n++)assert.equal(option()[0],F.MOVE)
assert.deepEqual(details(),before)
assert.ok(g.act(F.ATTACK_SKILL,0,62,F.PULSE))
assert.equal(g.readGame(F.ACTION,0,F.COVER_ROLL),26)
assert.equal(verify()[0],F.END_TURN)
assert.equal(read(F.CAN_WAIT),1)
assert.ok(g.act(F.END_TURN,0,0,0))
assert.ok(g.act(F.END_TURN,1,0,0))
assert.deepEqual(option(),[-1,-1])
assert.equal(read(F.AUTOMATIC),1)
assert.ok(g.act(F.AUTO_STEP,read(F.ACTIVE),0,0))

// Real XP, a legal one-point action followed by a zero-cost exchange.
g.start(42,F.TACTICAL)
for(let n=0;g.readGame(F.PERSON,0,F.PERK_POINTS)<2;n++){
  assert.ok(n<40&&g.exercise())
}
for(const skill of [F.PERK_IGNITION,F.PERK_SWITCH])assert.ok(g.act(F.LEARN_PERK,0,skill,0))
assert.ok(g.act(F.MOVE,0,44,0))
assert.deepEqual(verify(),[F.USE_PERK,F.PERK_IGNITION])
assert.ok(g.act(F.USE_PERK,0,F.PERK_IGNITION,0))
assert.equal(unit(0,F.AP),0)
assert.deepEqual(verify(),[F.EQUIP,F.BACKUP])
load(save())
assert.ok(g.act(F.EQUIP,0,F.BACKUP,0))
assert.equal(verify()[0],F.END_TURN)

// Restored campaign order and target must survive inspection and map preview.
const saved=JSON.parse(gunzipSync(file('tests/core/foes17-legacy.json.gz')))
for(const version of [39,40,41]){
  const bytes=Buffer.from(saved[version],'base64')
  load(bytes)
  assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
  verify()
  assert.deepEqual(save(),bytes)
  assert.ok(g.act(F.WORLD_VIEW,1,0,0))
  assert.deepEqual(option(),[-1,-1])
  assert.ok(g.act(F.WORLD_VIEW,0,0,0))
  assert.deepEqual(save(),bytes)
}
console.log('Turn options Wasm:',tested,'boards checked against all previews, restored plans, map, RNG and previews intact')
