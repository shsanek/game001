import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const unit=(id,key)=>g.readGame(F.UNIT,id,key)
const expected=file('build/morale.snapshots')
let offset=0
for(const round of [1,6]){
  g.start(42,F.TACTICAL)
  const initial=save()
  assert.equal(unit(0,F.MORALE),F.STEADY)
  assert.equal(unit(0,F.RESOLVE),60)
  assert.equal(read(F.CHECKS),0)
  let evacuated=0,lost=0
  while(!read(F.OUTCOME)){
    const actor=read(F.ACTIVE)
    const cmd=read(F.AUTOMATIC)?F.AUTO_STEP:read(F.ROUND)>=round?F.RETREAT:F.END_TURN
    assert.equal(g.act(cmd,actor,0,0),1)
    const data=save()
    assert.ok(expected.subarray(offset,offset+data.length).equals(data))
    offset+=data.length
    assert.equal(g.restore(data.length),1)
    assert.ok(save().equals(data))
    for(let i=0;i<read(F.CHECKS);i++){
      const c=key=>g.readGame(F.CHECK,i,key)
      assert.ok(c(F.CHANCE)>=0&&c(F.CHANCE)<=95)
      assert.ok(c(F.CHECK_ROLL)>=1&&c(F.CHECK_ROLL)<=100)
      assert.ok(c(F.RESOLVE)>=42)
    }
  }
  assert.equal(read(F.OUTCOME),F.RETREATED)
  assert.equal(read(F.QUEUE_SIZE),0)
  for(let i=0;i<read(F.CREW_COUNT);i++){
    evacuated+=unit(i,F.EVACUATED)
    lost+=+(unit(i,F.HP)===0)
  }
  assert.equal(evacuated+lost,12)
  assert.equal(lost>0,round>1)
  g.start(42,F.TACTICAL)
  assert.ok(save().equals(initial))
}
assert.equal(offset,expected.length)
console.log('Morale Wasm: immediate and late retreats, resolve checks, saves and replay match C++')
