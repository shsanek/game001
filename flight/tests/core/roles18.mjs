import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]||'dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k),unit=(id,k)=>g.readGame(F.UNIT,id,k)
const row=k=>g.readGame(F.ACTION,0,k),ability=(id,k)=>g.readGame(F.ABILITY,id,k)
function reload(bytes){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  assert.deepEqual(save(),bytes)
}
// Archived 17Б.1 campaigns. Settlers 1/4, direct flight to beacon 7/9,
// pursue on sight, pass until round three. Replay through both outcomes.
const prior=JSON.parse(gunzipSync(file('tests/core/roles18-legacy.json.gz')))
for(const {snapshot,outcome,rounds,crew,checksum} of prior){
  reload(Buffer.from(snapshot,'base64'))
  assert.equal(read(F.ROUND),3)
  for(let id=0;id<12;id++)assert.ok(![F.ROLE_GUARD,F.ROLE_REACH].includes(unit(id,F.COMBAT_ROLE)))
  assert.equal(g.voyageAuto(),1)
  assert.equal(read(F.OUTCOME),outcome)
  assert.equal(read(F.ROUND),rounds)
  reload(save())
  assert.equal(g.act(F.RETURN_CREW,0,0,0),1)
  assert.equal(read(F.ROSTER_COUNT),crew)
  const after=save()
  assert.equal(after.readUInt32LE(after.length-4),checksum)
  reload(after)
}
assert.equal(g.startFormation(42,F.SURFACE,0),1)
assert.equal(read(F.ACTIVE),0)
assert.deepEqual([0,1,2,3].map(id=>unit(id,F.COMBAT_ROLE)),[F.ROLE_GUARD,F.ROLE_REACH,F.ROLE_CLOSE,F.ROLE_RANGED])
assert.ok(g.act(F.ATTACK_SKILL,0,unit(0,F.CELL),F.GUARD_WALL))
assert.ok(g.restore(save().length))
assert.equal(unit(0,F.GUARDING),1)
assert.ok(g.restartBattle(42,F.SURFACE,0) && g.exercise())
assert.equal(unit(0,F.COMBAT_ROLE),F.ROLE_GUARD)
assert.ok(g.restore(save().length))
g.startCampaign(42,F.START_SETTLERS)
for(const [kind,role] of [[F.MOD_TICK,F.ROLE_CLOSE],[F.MOD_GLINT,F.ROLE_RANGED],
    [F.MOD_PIKE,F.ROLE_REACH],[F.MOD_GUARD,F.ROLE_GUARD],[F.DUPLEX,F.ROLE_HYBRID]]){
  assert.equal(g.readGame(F.CATALOG,kind,F.COMBAT_ROLE),role)
}
for(const [skill,min,max,charge,self] of [[F.GUARD_TOUCH,1,1,0,0],[F.PIKE_REACH,1,2,0,0],
    [F.GUARD_WALL,0,0,0,1],[F.GLINT_PULSE,2,6,1,0],[F.GLINT_FOCUS,2,7,1,0]]){
  assert.deepEqual([F.MIN_RANGE,F.MAX_RANGE,F.CHARGE_COST,F.SELF_TARGET].map(k=>ability(skill,k)),[min,max,charge,self])
}
assert.equal(ability(F.PIKE_REACH,F.CONTACT_PENALTY),-15)
assert.equal(ability(F.PIKE_REACH,F.ZONE_CHANCE),30)
assert.equal(ability(F.GUARD_WALL,F.ALLY_PROTECTION),15)
const tape=file('build/roles18.trace','utf8').trim().split('\n')
let attacks=0
for(const [i,line] of tape.entries()){
  const [cmd,a,b,c,ok,hash]=line.split(' ').map(Number)
  const before=save()
  if(cmd===F.ATTACK_SKILL){
    assert.equal(g.previewSkill(a,b,c),ok)
    g.prepareZone(a,cmd,c)
    assert.equal(g.readGame(F.TILE,b,F.ACTION_ZONE),ok)
    if(ok){
      assert.equal(read(F.PLANNED_ACTION),c)
      assert.equal(g.actionInfo(F.CHARGE_COST),0)
      assert.equal(g.actionInfo(F.EXTRA),g.perkInfo(a,c,F.SKILL_FATIGUE))
      if(c===F.PIKE_REACH){
        assert.equal(g.actionInfo(F.DISTANCE),2)
        assert.equal(g.actionInfo(F.REACH_CELL),unit(0,F.CELL))
        assert.equal(unit(a,F.GUARD_SOURCE),0)
        assert.equal(g.actionInfo(F.OBSTRUCTIONS),0)
        assert.equal(g.actionInfo(F.PROBABILITY),53)
      }else{
        assert.equal(c,F.GUARD_WALL)
        assert.deepEqual([0,1].map(id=>unit(id,F.PROTECTION)),[15,5])
      }
      attacks++
    }else assert.equal(g.actionInfo(F.REASON),F.ACTIVE_STANCE)
    assert.deepEqual(before,save())
  }
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command '+i)
  const data=save(),port=read(F.PORT_OPEN)
  if(!ok)assert.deepEqual(before,data)
  assert.equal(data.readUInt32LE(data.length-4),hash,'C++ vs Wasm step '+i)
  reload(data)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
  if(ok&&cmd===F.ATTACK_SKILL){
    assert.equal(row(F.ACTION_TYPE),c)
    assert.equal(row(F.CHARGE_COST),0)
    if(c===F.GUARD_WALL){
      assert.equal(unit(a,F.GUARDING),1)
      assert.deepEqual([0,1].map(id=>unit(id,F.PROTECTION)),[30,15])
    }else{
      assert.equal(row(F.PROBABILITY),53)
      assert.equal(row(F.HIT_ROLL),1)
      assert.equal(row(F.REACH_CELL),unit(0,F.CELL))
    }
  }
}
assert.equal(attacks,2)
console.log('Roles 18 Wasm:',tape.length,'C++ checkpoints, saved orders, zones, reach, shield, loot,',prior.length,'17Б.1 returns')
