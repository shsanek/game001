import {signedJob31} from '../view/demand31.mjs'
// Play through real browser commands. Cell numbers here are zero-based.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=file=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports
const g=instance('dist/game.wasm')
const read=k=>g.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const action=k=>g.readGame(F.ACTION,0,k)
const act=(...args)=>assert.equal(g.act(...args),1,'order '+args)
const save=(source=g)=>Buffer.from(new Uint8Array(source.memory.buffer,source.savePtr(),source.saveSize()))
function recover(data=save(),campaign=true){
  g.start(47,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(campaign?g.restoreCampaign(data.length,F.GALAXY):g.restore(data.length),campaign?data[4]:1)
  assert.deepEqual(save(),data)
}
function wreck(seed,game=g){
  assert.ok(game.startCampaign(seed,F.START_FOUNDERS))
  assert.ok(game.act(F.SELECT,0))
  for(let n=0;n<20&&game.readGame(F.SHIP,0,F.UNDERWAY);n++)assert.ok(game.act(F.ADVANCE,3600))
  assert.ok(game.act(F.PORT,1))
  if(game===g)return assert.ok(game.act(F.JOB_ORDER,F.JOB_LAND,signedJob31(game,F,F.JOB_SALVAGE)))
  const id=game.readGame(F.JOB,F.JOB_SALVAGE,F.JOB_ID)
  for(const cmd of [F.JOB_ACCEPT,F.JOB_LAND])assert.ok(game.act(F.JOB_ORDER,cmd,id))
}
function turn(r,id){
  for(let i=0;i<80;i++){
    if(active()===id&&read(F.ROUND)===r)return
    act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
  }
  assert.fail('turn '+[r,id])
}
function line(a,b,one,other=one){
  assert.equal(g.sight(a,b),one,a+' → '+b)
  assert.equal(g.sight(b,a),other,b+' → '+a)
}
function attack(to,panels,base,hit){
  const actor=active(),cell=unit(actor,F.CELL),before=save(),charges=unit(actor,F.CHARGES)
  assert.equal(g.previewAttack(actor,to),1)
  const skill=g.actionInfo(F.ACTION_TYPE)
  const expected=base*(panels ? .25 : 1)
  const values=[[F.FROM_CELL,cell],[F.AIM_CELL,to],[F.OBSTRUCTIONS,panels],
    [F.PASS_CHANCE,panels?25:100],[F.AIM_CHANCE,base],[F.PROBABILITY,expected]]
  assert.equal(g.actionInfo(F.SCREEN_COVER),+!!panels)
  for(const [key,value] of values)assert.equal(g.actionInfo(key),value)
  if(!read(F.AUTOMATIC)){
    g.prepareZone(actor,F.ATTACK_SKILL,skill)
    assert.equal(tile(to,F.ACTION_ZONE),1)
    assert.ok(g.previewSkill(actor,to,skill))
    assert.equal(g.actionInfo(F.PROBABILITY),expected)
  }
  assert.deepEqual(save(),before)
  if(read(F.AUTOMATIC))act(F.AUTO_STEP,actor)
  else act(F.ATTACK_SKILL,actor,to,skill)
  assert.equal(action(F.EVENT),F.ATTACKED)
  for(const [key,value] of values)assert.equal(action(key),value)
  assert.equal(action(F.HIT),hit)
  assert.equal(unit(actor,F.CHARGES),charges-1)
  assert.equal(action(F.COVER_ROLL)>0,!!panels)
  if(panels&&action(F.COVER_ROLL)>25){
    assert.equal(action(F.VICTIM),-1)
    assert.equal(tile(action(F.TARGET),F.COVER),F.LOW_COVER)
    assert.equal(tile(action(F.TARGET),F.DISTRICT_PART),F.LOT_WALL)
  }else assert.equal(action(F.TARGET),to)
  recover()
}
wreck(25)
assert.equal(tile(558,F.PIPE_END),1)
assert.equal(tile(514,F.PROP_KIND),F.PULSE_DRUM)
assert.equal(g.readGame(F.JOB,0,F.SALVAGE_CELL),710)
turn(1,2)
act(F.MOVE,2,592)
turn(2,2)
const before=save()
for(const i of [517,556,595,632,633,634]){
  assert.equal(tile(i,F.COVER),F.LOW_COVER)
  assert.equal(tile(i,F.DISTRICT_PART),F.LOT_WALL)
  assert.equal(g.previewPath(2,i),0)
  assert.equal(g.act(F.MOVE,2,i),0)
}
assert.equal(g.previewPath(2,670),0)
assert.equal(g.hexDistance(592,670),2)
assert.equal(g.routeInfo(0,F.PATH_STEPS),6)
assert.equal(g.routeInfo(0,F.PATH_AP),12)
assert.deepEqual(save(),before)
// A tip with one empty flank, the bend with both sides screened,
// a machine and the closed door straight on. None depends on the camera.
line(516,594,F.CLEAR_LINE)
line(594,557,F.PARTIAL_LINE)
line(555,557,F.PARTIAL_LINE)
line(479,558,F.BLOCKED_LINE)
assert.equal(tile(408,F.DISTRICT_PART),F.LOT_WALL)
assert.equal(tile(408,F.COVER),F.HIGH_COVER)
line(407,409,F.BLOCKED_LINE)
line(591,670,F.BLOCKED_LINE)
line(591,669,F.BLOCKED_LINE)
line(592,557,F.PARTIAL_LINE,F.CLEAR_LINE)
line(592,749,F.CLEAR_LINE,F.PARTIAL_LINE)
assert.equal(tile(557,F.VISIBLE),1)
attack(557,1,30,0)
assert.equal(action(F.TARGET),556)
const result=save()
recover(before)
act(F.ATTACK,2,557)
assert.deepEqual(save(),result)
recover(before)
act(F.MOVE,2,594)
attack(557,2,38,0) // through the bend, only one cover roll
recover(before)
attack(749,0,35,0) // shoot across the screen by the muzzle
recover(before)
act(F.MOVE,2,591)
assert.equal(tile(749,F.VISIBLE),1) // the squad can see him, this actor cannot
assert.equal(g.previewAttack(2,749),0)
assert.equal(g.actionInfo(F.REASON),F.OBSCURED)
assert.equal(g.act(F.ATTACK,2,749),0)
act(F.USE_PANEL,2,630)
assert.equal(tile(631,F.COVER),F.OPEN)
line(591,749,F.CLEAR_LINE)
assert.ok(g.previewAttack(2,749))
act(F.ATTACK,2,749)
recover()
// A successful roll through cover. The shot hits the intended person.
wreck(72)
turn(1,2)
attack(401,1,48,1)
assert.equal(action(F.COVER_ROLL),15)
assert.equal(action(F.HIT_ROLL),44)
// Two shots and the AI reply along exactly the same line. Both have
// base accuracy 42%. The rail only protects the worker in hex 558.
wreck(53)
for(const r of [1,3]){
  turn(r,2)
  assert.equal(unit(2,F.CELL),589)
  line(589,557,F.PARTIAL_LINE,F.CLEAR_LINE)
  attack(557,1,42,0)
  assert.equal(action(F.COVER_ROLL),r===1?44:35)
}
turn(3,12)
assert.equal(unit(12,F.CELL),557)
attack(589,0,42,1)
// A straight ray on the corvette goes through screen 514. Equal
// heights give cover, firing down from the raised wing clears its cap.
assert.ok(g.startFormation(0,F.DECK,2))
assert.equal(tile(514,F.COVER),F.LOW_COVER)
assert.equal(tile(514,F.DISTRICT_PART),F.LOT_WALL)
assert.equal(tile(553,F.LEVEL),0)
assert.equal(tile(476,F.LEVEL),0)
assert.equal(tile(245,F.LEVEL),1)
line(476,553,F.PARTIAL_LINE)
line(245,553,F.CLEAR_LINE)
recover(save(),false)
for(const file of process.argv.slice(2)){
  const old=instance(file)
  for(const model of [1,2,3]){
    assert.ok(old.startFormation(0,F.DECK,model))
    assert.equal(save(old)[4],58)
    recover(save(old),false)
    for(let i=0;i<read(F.TILES);++i)for(const k of [F.COVER,F.VISIBLE,F.EXPLORED])
      assert.equal(tile(i,k),old.readGame(F.TILE,i,k))
  }
  wreck(25,old)
  recover(save(old))
  assert.equal(tile(556,F.COVER),F.HIGH_COVER)
  line(592,557,F.BLOCKED_LINE)
  console.log('Resumed original decks and visibility from',file)
}
console.log('Screen, flanks, height, blocked door, action zone, actual rolls, AI and reloads OK')
