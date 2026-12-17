import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'

const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k)
const unit=(id,k)=>g.readGame(F.UNIT,id,k)
const reference=file('build/pirates.snapshots')
let offset=0
for(const fight of [false,true]){
  g.start(42,F.TACTICAL)
  let steps=0
  while(read(F.OUTCOME)===F.ONGOING){
    assert.ok(++steps<=2000)
    const actor=read(F.ACTIVE),before=save()
    let cmd=F.END_TURN,dest=0
    if(read(F.AUTOMATIC)){
      cmd=F.AUTO_STEP
      const target=read(F.AUTO_DESTINATION)
      assert.equal(read(F.AUTO_DESTINATION),target)
      assert.equal(g.act(F.END_TURN,actor,0,0),0)
      assert.equal(g.act(F.AUTO_STEP,actor+1,0,0),0)
      if(target>=0){
        const move=g.readGame(F.TILE,target,F.OCCUPANT)<0
        assert.equal(move?g.previewPath(actor,target):g.previewAttack(actor,target),1)
        assert.equal(g.act(move?F.MOVE:F.ATTACK,actor,target,0),0)
      }
    }else if(fight){
      let best=-1
      for(let i=read(F.CREW_COUNT);i<read(F.UNITS);i++){
        const cell=unit(i,F.CELL)
        if(cell>=0&&g.previewAttack(actor,cell)&&g.actionInfo(F.PROBABILITY)>best){
          best=g.actionInfo(F.PROBABILITY)
          cmd=F.ATTACK
          dest=cell
        }
      }
    }
    assert.ok(save().equals(before))
    assert.equal(g.act(cmd,actor,dest,0),1)
    const after=save()
    const previous=reference.subarray(offset,offset+after.length)
    assert.ok(after.equals(previous),'native/Wasm mismatch at command '+steps)
    offset+=after.length
    assert.equal(g.restore(after.length),1)
    assert.ok(save().equals(after))
  }
  assert.equal(read(F.OUTCOME),fight?F.VICTORY:F.DEFEAT)
  assert.equal(read(F.QUEUE_SIZE),0)
  assert.equal(read(F.AUTOMATIC),0)
  assert.equal(g.act(F.AUTO_STEP,-1,0,0),0)
  console.log('Pirates: '+steps+' commands with matching C++ / Wasm saves, outcome '+read(F.OUTCOME))
}
assert.equal(offset,reference.length)
