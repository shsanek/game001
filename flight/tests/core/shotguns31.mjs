// All voyages, prices and orders use public campaign commands. The extra
// Wasm exports are limited to fixture assertions and a D-3 credit grant.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {surfaceLeg30} from '../view/landing30.mjs'
import {dock31} from '../view/dock31.mjs'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const engine=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const release=engine('dist/game.wasm'),fixture=engine(process.argv[2])
assert.equal(release.testSweep,undefined)
assert.equal(release.testPremiumStock,undefined)
assert.equal(fixture.testSweep(),0,'fixture line')
let g=release,loads=0,shots=0
const all=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const row=(i,k)=>g.readGame(F.ACTION,i,k),damage=(i,k)=>g.readGame(F.DAMAGE,i,k)
const offer=(i,k)=>g.readGame(F.MARKET,i+F.SUPPLY_COUNT,k),cargo=(i,k)=>g.readGame(F.CARGO,i,k)
const weapon=k=>g.itemInfo(2,F.MODULE,k),band=(i,k)=>g.readGame(F.FLEET,i,k)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(...a)=>assert.equal(g.act(...a),1,'command '+a+' in world '+read(F.WORLD_SEED))
function load(raw=save(),port=read(F.PORT_OPEN)){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(raw)
  assert.equal(g.restoreCampaign(raw.length,F.GALAXY),raw[4])
  assert.deepEqual(save(),raw)
  if(port)act(F.PORT,1)
  ++loads
}
function tick(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
function dock(seed){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  act(F.SELECT,0)
  for(let i=0;i<20&&ship(F.UNDERWAY);++i)tick()
  assert.equal(read(F.DOCKED),0)
  act(F.PORT,1)
}
const skillMask=kind=>kind===F.MOD_FAN?2**F.FAN_SWEEP:kind===F.MOD_SHEAR?2**F.SHEAR_CUT:2**F.BEAM_ARC+2**F.BEAM_LANE
function buy(kind){
  const i=read(F.CARGO_COUNT),credits=read(F.CREDITS),cost=offer(kind,F.BUY_PRICE)
  assert.ok(cost>0&&offer(kind,F.CAN_BUY))
  assert.equal(g.readGame(F.CATALOG,kind,F.ACTION_MASK),skillMask(kind))
  assert.equal(g.fitInfo(F.MARKET,kind+F.SUPPLY_COUNT,2,F.MODULE,F.AVAILABLE_ACTIONS),skillMask(kind))
  act(F.BUY_CARGO,kind+F.SUPPLY_COUNT)
  assert.equal(read(F.CREDITS),credits-cost)
  const serial=cargo(i,F.SERIAL)
  assert.ok(serial>=2**31&&serial<2**32)
  assert.equal(cargo(i,F.KIND),kind)
  load()
  const here=save(),bid=cargo(i,F.SELL_PRICE)
  assert.ok(bid>0&&bid<cost)
  act(F.SELL_CARGO,i,serial)
  assert.equal(read(F.CREDITS),credits-cost+bid)
  assert.equal(g.act(F.SELL_CARGO,i,serial),0)
  load(here)
  act(F.FIT_CARGO,2,F.MODULE,serial)
  assert.equal(g.act(F.FIT_CARGO,2,F.MODULE,serial),0)
  load()
  assert.equal(g.personItem(2,F.MODULE,F.SERIAL),serial)
  return serial
}
function launch(seed,kind,path,round=1,city=false){
  dock(seed)
  if(g===fixture)g.testPremiumStock()
  const id=g.readGame(F.JOB,city?F.JOB_SHUTTLE:F.JOB_SALVAGE,F.JOB_ID)
  assert.ok(id>0)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  const serial=buy(kind)
  if(city)surfaceLeg30(g,F)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND)>=0,city)
  assert.equal(weapon(F.KIND),kind)
  assert.equal(weapon(F.SERIAL),serial)
  assert.equal(weapon(F.ACTION_MASK),skillMask(kind))
  assert.equal(unit(2,F.AVAILABLE_ACTIONS),skillMask(kind))
  for(const to of path){
    for(let i=0;i<200&&(read(F.ACTIVE)!==2||read(F.ROUND)!==round);i++)
      act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
    assert.equal(read(F.ROUND),round++)
    act(F.MOVE,2,to)
  }
  load()
}
const profiles=new Map([
  [F.FAN_SWEEP,[120,2,30,4,13,48]],
  [F.SHEAR_CUT,[60,3,25,6,20,105]],
  [F.BEAM_ARC,[120,3,25,5,16,55]],
  [F.BEAM_LANE,[30,4,20,7,21,78]]
])
function fire(type,target,victims){
  const ability=k=>g.readGame(F.ABILITY,type,k)
  assert.deepEqual([F.SECTOR_ANGLE,F.MAX_RANGE,F.SECTOR_LOSS,F.VALUE,F.EXTRA,F.EFFECT_ARMOR].map(ability),profiles.get(type))
  assert.equal(ability(F.MIN_RANGE),1)
  const fatigue=unit(2,F.FATIGUE),cost=g.perkInfo(2,type,F.SKILL_FATIGUE)
  const ap=unit(2,F.AP),charges=unit(2,F.CHARGES),condition=weapon(F.CONDITION)
  const before=save()
  assert.ok(g.previewSkill(2,target,type))
  const previews=new Map()
  for(let id=0;id<read(F.UNITS);id++){
    const cell=unit(id,F.CELL)
    if(cell<0||!tile(cell,F.SECTOR_POWER))continue
    const power=tile(cell,F.SECTOR_POWER),pass=tile(cell,F.SECTOR_PASS),chance=tile(cell,F.SECTOR_CHANCE)
    assert.equal(power,100-(g.hexDistance(unit(2,F.CELL),cell)-1)*ability(F.SECTOR_LOSS))
    previews.set(id,{power,pass,chance})
  }
  assert.deepEqual([...previews.keys()],victims)
  assert.deepEqual(save(),before)
  act(F.PLAN_ORDER,2,F.ATTACK_SKILL,type)
  act(F.SELECT,target)
  const aimed=save()
  load(aimed)
  act(F.ATTACK_SKILL,2,target,type)
  const result=save()
  assert.equal(unit(2,F.AP),ap-ability(F.VALUE))
  assert.equal(unit(2,F.FATIGUE),fatigue+cost)
  assert.equal(unit(2,F.CHARGES),charges-1)
  assert.equal(weapon(F.CONDITION),condition-2)
  const rows=all(victims.length,i=>{
    const primary=i===victims.length-1
    assert.equal(row(i,F.EVENT),primary?F.ATTACKED:F.SECTOR_IMPACT)
    assert.equal(row(i,F.CHARGE_COST),primary?1:0)
    assert.equal(row(i,F.WEAR_COST),primary?2:0)
    assert.equal(row(i,F.ACTION_TYPE),type)
    const id=row(i,F.VICTIM),preview=previews.get(id)
    assert.ok(previews.delete(id))
    assert.equal(row(i,F.PROBABILITY),preview.chance)
    assert.equal(row(i,F.PASS_CHANCE),preview.pass)
    if(row(i,F.HIT))assert.equal(damage(i,F.POWER_PERCENT),preview.power)
    return {id,...preview,hp:damage(i,F.HP_LOST),armor:damage(i,F.ARMOR_LOST)}
  })
  load()
  load(aimed)
  act(F.ATTACK_SKILL,2,target,type)
  assert.deepEqual(save(),result)
  ++shots
  return rows
}
// One teammate stands inside both sectors.
for(const [kind,type,cell] of [[F.MOD_FAN,F.FAN_SWEEP,551],[F.MOD_SHEAR,F.SHEAR_CUT,511]]){
  launch(372,kind,[cell],7)
  assert.equal(fire(type,630,[0,13])[0].id,0)
}
// Two distinct lines of fire, then a hit on each of two opponents.
launch(325,F.MOD_FAN,[398,399])
assert.deepEqual(fire(F.FAN_SWEEP,401,[12,13]).map(x=>x.pass).sort((a,b)=>a-b),[25,100])
// A volley with two rolls remains a single discharge on the voyage bill.
const serial=weapon(F.SERIAL),condition=weapon(F.CONDITION)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
assert.equal(read(F.USED_CHARGES),1)
load()
act(F.RETURN_CREW)
load()
assert.equal(g.personItem(2,F.MODULE,F.SERIAL),serial)
assert.equal(g.personItem(2,F.MODULE,F.CONDITION),condition)
act(F.STOW_ITEM,2,F.MODULE,serial)
load()
assert.equal(cargo(read(F.CARGO_COUNT)-1,F.SERIAL),serial)
act(F.FIT_CARGO,2,F.MODULE,serial)
load()
launch(154,F.MOD_FAN,[514,439,404,560,443,444,404])
assert.ok(fire(F.FAN_SWEEP,483,[12,13]).every(x=>x.hp+x.armor>0))
// A genuine city landing and armour loss through the open entrance.
launch(26,F.MOD_FAN,[356,242,206,210,135,139,140,181],1,true)
const [city]=fire(F.FAN_SWEEP,260,[12])
assert.deepEqual([city.power,city.hp,city.armor],[70,3,10])
assert.ok(g.voyageAuto())
load()
act(F.RETURN_CREW)
load()
g=fixture
launch(29,F.MOD_BEAM,[632,633])
const premium=save()
for(const type of [F.BEAM_ARC,F.BEAM_LANE]){
  load(premium)
  fire(type,596,[13])
}

function boarding(seed,id){
  assert.ok(g.startCampaign(seed,F.START_SETTLERS))
  act(F.COURSE,...[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>Math.round(band(id,k)*1000)))
  for(let n=0;n<65&&band(-1,F.FLEET_PENDING)<0;n++){
    if(band(id,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
    tick()
  }
  assert.equal(band(-1,F.FLEET_PENDING),id)
  dock31(g,F)
}
g=release
for(const [seed,id,enemy,kind,actions] of [[2,7,14,F.MOD_SHEAR,[F.SHEAR_CUT]],[6,8,13,F.MOD_BEAM,[F.BEAM_ARC,F.BEAM_LANE]]]){
  boarding(seed,id)
  assert.equal(g.itemInfo(enemy,F.MODULE,F.KIND),kind)
  load()
  assert.ok(g.voyageAuto())
  load()
  const used=all(read(F.ATTEMPTS),i=>row(i,F.ACTOR)===enemy?row(i,F.ACTION_TYPE):-1)
  for(const action of actions)assert.ok(used.includes(action))
  if(seed===2){
    assert.equal(read(F.OUTCOME),F.VICTORY)
    assert.equal(g.itemInfo(enemy,F.MODULE,F.DISPOSITION),F.TROPHY)
  }
  act(F.RETURN_CREW)
  load()
  const loot=all(read(F.CARGO_COUNT),i=>i).filter(i=>cargo(i,F.KIND)===kind)
  assert.equal(loot.length,seed===2?1:0)
  if(loot.length){
    assert.equal(cargo(loot[0],F.DISPOSITION),F.TROPHY)
    assert.ok(cargo(loot[0],F.SERIAL)>=2**31)
    assert.ok(cargo(loot[0],F.CONDITION)>0)
  }
  assert.equal(g.act(F.RETURN_CREW),0)
}
// Optional pre-D-1 browser build. Keep its current enemy loadout intact.
if(process.argv[3]){
  g=engine(process.argv[3])
  boarding(2,7)
  const kind=g.itemInfo(14,F.MODULE,F.KIND),old=save()
  assert.notEqual(kind,F.MOD_SHEAR)
  g=release
  load(old,false)
  assert.equal(g.itemInfo(14,F.MODULE,F.KIND),kind)
  assert.ok(g.voyageAuto())
  load()
}
console.log('Shotguns 31:',shots,'player shots, two boardings,',loads,'restores, old patrol',process.argv[3]?'OK':'skipped')
