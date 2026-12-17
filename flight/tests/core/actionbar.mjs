import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const cell=id=>g.readGame(F.UNIT,id,F.CELL)
const tile=(id,k)=>g.readGame(F.TILE,id,k)
const reasons=new Set()
function deny(a,d,t,reason){
  const before=save()
  assert.equal(g.previewSkill(a,d,t),0)
  assert.equal(g.actionInfo(F.REASON),reason)
  assert.equal(g.act(F.ATTACK_SKILL,a,d,t),0)
  assert.deepEqual(save(),before)
  reasons.add(reason)
}
for(const wide of [true,false]){
  if(wide)assert.ok(g.startBattle(42,F.SURFACE,0))
  else g.start(42,F.TACTICAL)
  const before=save()
  const actor=read(F.ACTIVE)
  for(const type of [F.CONTACT,F.PULSE,F.FOCUSED,-1]){
    g.prepareZone(actor,type<0?F.MOVE:F.ATTACK_SKILL,type)
    for(let i=0;i<read(F.TILES);i++){
      const mark=tile(i,F.ACTION_ZONE)
      if(!tile(i,F.VISIBLE))assert.equal(mark,0)
      else if(type<0)assert.equal(mark,g.previewPath(actor,i))
      else if(tile(i,F.OCCUPANT)>=0)assert.equal(mark,g.previewSkill(actor,i,type))
    }
  }
  assert.deepEqual(save(),before)
}
assert.ok(g.act(F.MOVE,0,56,0))
deny(1,62,F.PULSE,F.BAD_ACTOR)
deny(0,56,F.PULSE,F.BAD_TARGET)
deny(0,57,F.PULSE,F.BAD_TARGET)
deny(0,62,F.CONTACT,F.TOO_FAR)
for(const type of [-1,F.FOCUSED,3,2000000000])deny(0,62,type,F.BAD_SKILL)
assert.ok(g.previewSkill(0,62,F.PULSE))
assert.equal(g.actionInfo(F.PROBABILITY),15)
assert.ok(g.act(F.ATTACK_SKILL,0,62,F.PULSE))
assert.equal(g.readGame(F.ACTION,0,F.COVER_ROLL),26)
deny(0,62,F.PULSE,F.NO_AP)
function load(name){
  const bytes=file('build/'+name+'.v6')
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length))
}
load('contact-0')
deny(0,36,F.PULSE,F.POINT_BLANK)
deny(0,62,F.PULSE,F.ENGAGED)
assert.ok(g.act(F.ATTACK_SKILL,0,36,F.CONTACT))
assert.equal(g.readGame(F.ACTION,0,F.ACTION_TYPE),F.CONTACT)
load('approach-42')
deny(0,63,F.CONTACT,F.TOO_FAR)
assert.ok(g.act(F.ATTACK_SKILL,0,63,F.PULSE))
assert.equal(g.readGame(F.ACTION,0,F.HIT),0)
assert.equal(g.readGame(F.ACTION,0,F.HIT_ROLL),67)
const snapshots=[]
for(const seed of [42,2]){
  g.start(seed,F.TACTICAL)
  while(!read(F.OUTCOME)){
    const actor=read(F.ACTIVE)
    assert.ok(read(F.REVISION)<1200)
    if(read(F.AUTOMATIC)){
      assert.ok(g.act(F.AUTO_STEP,actor,0,0))
      continue
    }
    let best=-1,skill=-1,high=-1
    for(let enemy=read(F.BATTLE_LIMIT);enemy<read(F.UNITS);enemy++){
      const dest=cell(enemy)
      if(dest<0)continue
      const ok=g.previewAttack(actor,dest)
      const type=g.actionInfo(F.ACTION_TYPE),reason=g.actionInfo(F.REASON),chance=g.actionInfo(F.PROBABILITY)
      if(!ok){
        if(!reasons.has(reason))deny(actor,dest,type,reason)
      }else{
        assert.ok(g.previewSkill(actor,dest,type))
        assert.equal(chance,g.actionInfo(F.PROBABILITY))
        if(chance>high){high=chance;best=dest;skill=type}
      }
    }
    assert.ok(best<0?g.act(F.END_TURN,actor,0,0):g.act(F.ATTACK_SKILL,actor,best,skill))
  }
  snapshots.push(save())
}
for(const reason of [F.EMPTY_CELL,F.TIRED,F.OBSCURED])assert.ok(reasons.has(reason))
assert.deepEqual(Buffer.concat(snapshots),file('build/actionbar.snapshots'))
console.log('Orders Wasm: 2 matching complete battle snapshots, invalid commands preserve RNG and resources')
