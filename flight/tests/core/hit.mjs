import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'

const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const action=(key,i=0)=>g.readGame(F.ACTION,i,key)
const unit=(id,key)=>g.readGame(F.UNIT,id,key)
function approach(seed){
  const bytes=file('build/approach-'+seed+'.v6')
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restore(bytes.length),1)
}
const resume=()=>{
  const data=save()
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(save(),data)
}

g.start(42,F.ORBIT)
assert.equal(g.previewAttack(0,62),0)
assert.equal(g.actionInfo(F.CHANCE),-1)
assert.equal(g.act(F.ATTACK,0,62,0),0)
g.start(42,F.TACTICAL)
const before=save()
for(const [id,target,error] of [[-1,62,F.BAD_ACTOR],[12,54,F.BAD_ACTOR],[1,62,F.BAD_ACTOR],
  [0,-1,F.BAD_TARGET],[0,117,F.BAD_TARGET],[0,53,F.BAD_TARGET],[0,62,F.TOO_FAR]]){
  assert.equal(g.previewAttack(id,target),0)
  assert.equal(g.actionInfo(F.REASON),error)
  assert.equal(g.act(F.ATTACK,id,target,0),0)
  assert.deepEqual(save(),before)
}
approach(42)
assert.equal(g.previewAttack(0,63),1)
assert.equal(g.actionInfo(F.PROBABILITY),18)
assert.equal(g.previewAttack(0,62),1)
assert.equal(g.actionInfo(F.PROBABILITY),76)
assert.equal(g.act(F.ATTACK,0,63,0),1) // recalculate against a different target
assert.equal(action(F.AIM_CELL),63)
assert.equal(action(F.TARGET),62)
assert.equal(action(F.AIM_CHANCE),72)
assert.equal(action(F.PROBABILITY),18)
assert.equal(action(F.DIVERSION_PENALTY),-15)
assert.equal(action(F.CHANCE),61)
assert.equal(action(F.HIT_ROLL),67)
assert.equal(action(F.HIT),0)
resume()
assert.equal(g.act(F.ATTACK,0,62,0),1)
assert.equal(action(F.HIT),1)
assert.equal(action(F.HIT_ROLL),41)
assert.deepEqual(save(),file('build/hit.snapshot'))
resume()

for(const seed of [42,2,14]){
  g.start(seed,F.TACTICAL)
  assert.equal(g.act(F.MOVE,0,56,0),1)
  const data=save()
  assert.equal(g.previewAttack(0,62),1)
  assert.equal(g.actionInfo(F.ACTION_TYPE),F.PULSE)
  assert.equal(g.actionInfo(F.CHANCE),60)
  assert.equal(g.actionInfo(F.PASS_CHANCE),25)
  assert.equal(g.actionInfo(F.PROBABILITY),15)
  assert.equal(g.act(F.ATTACK,0,62,1),0)
  assert.deepEqual(save(),data)
  assert.equal(g.act(F.ATTACK,0,62,0),1)
  assert.equal(unit(0,F.AP),1)
  assert.equal(unit(0,F.FATIGUE),23)
  if(seed===42){
    assert.equal(action(F.COVER_ROLL),26)
    assert.equal(action(F.TARGET),57)
    assert.equal(action(F.VICTIM),-1)
    assert.equal(action(F.HIT_ROLL),0)
  }else if(seed===2){
    assert.equal(read(F.ATTEMPTS),2)
    assert.equal(action(F.EVENT),F.SCATTERED)
    assert.equal(action(F.SEQUENCE),action(F.SEQUENCE,1))
    assert.equal(action(F.VICTIM),17)
    assert.equal(action(F.HIT),1)
    assert.equal(action(F.HIT,1),0)
    assert.equal(unit(17,F.HP),52)
  }else{
    assert.equal(action(F.COVER_ROLL),24)
    assert.equal(action(F.HIT_ROLL),7)
    assert.equal(action(F.HIT),1)
  }
  resume()
}

g.start(3,F.TACTICAL)
approach(3)
assert.equal(g.act(F.MOVE,0,21,0),1)
assert.equal(action(F.EVENT),F.REACTED)
assert.equal(action(F.HIT),0)
assert.equal(action(F.DEFENDER_FATIGUE),2)
assert.equal(unit(0,F.CELL),21)
assert.equal(unit(0,F.AP),3)
resume()
console.log('B3 Wasm: preflight, diversion, scatter, cover, reaction miss and full C++ parity OK')
