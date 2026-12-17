import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'

const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k)
const unit=(id,k)=>g.readGame(F.UNIT,id,k)
const damage=(key,i=0)=>g.readGame(F.DAMAGE,i,key)
const snapshotRestore=(bytes,ok=1)=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restore(bytes.length),ok)
}
function tampered(bytes,index,value){
  const copy=Buffer.from(bytes)
  copy.writeUInt32LE(value,4*index)
  let checksum=2166136261
  for(const byte of copy.subarray(0,-4))checksum=Math.imul(checksum^byte,16777619)
  copy.writeUInt32LE(checksum>>>0,copy.length-4)
  return copy
}
// Ordinary ranged contact, conditional cover, and no effect on a miss.
for(const seed of [14,7]){
  g.start(seed,F.TACTICAL)
  assert.equal(g.act(F.MOVE,0,56,0),1)
  const before=save()
  assert.equal(g.previewAttack(0,62),1)
  assert.deepEqual(save(),before)
  assert.equal(g.act(F.ATTACK,0,62,0),1)
  if(seed===14){
    assert.equal(damage(F.REGULAR_ROLL),59)
    assert.equal(damage(F.ARMOR_ROLL),40)
    assert.equal(damage(F.ARMOR_PERCENT),55)
    assert.equal(damage(F.DIRECT_PERCENT),35)
    assert.equal(damage(F.ARMOR_DAMAGE),22)
    assert.equal(damage(F.DIRECT_DAMAGE),12.85)
    assert.equal(damage(F.HP_LOST),12)
    assert.equal(unit(12,F.BODY_ARMOR),78)
    assert.equal(unit(12,F.HP),48)
  }else{
    assert.equal(damage(F.ZONE_ROLL),-1)
    assert.equal(unit(12,F.BODY_ARMOR),100)
    assert.equal(unit(12,F.HP),60)
  }
  assert.equal(unit(12,F.HEAD_ARMOR),100)
}

for(const reaction of [false,true]){
  g.start(42,F.TACTICAL)
  assert.equal(damage(F.ZONE_ROLL),-1)
  let attempt=0
  const id=reaction?0:15
  const cell=reaction?35:36
  const goal=reaction?47:36
  const cmd=reaction?F.MOVE:F.ATTACK
  const preview=reaction?g.previewPath:g.previewAttack
  let previousHP=60
  for(const [zone,regular,armor,wear,loss] of [
    [71,42,44,35,1],[18,41,44,35,2],[34,40,40,32,4],[58,41,45,33,8],
    [9,44,42,33,8],[5,44,45,32,17],[29,44,44,0,20]
  ]){
    snapshotRestore(file('build/'+(reaction?'reaction':'contact')+'-'+(attempt++)+'.v6'))
    assert.equal(preview(0,goal),1)
    const before=save()
    assert.equal(g.act(cmd,0,goal,0),1)
    const after=save()
    assert.equal(damage(F.ZONE_ROLL),zone)
    assert.equal(damage(F.CRITICAL),+(zone<=25))
    assert.equal(damage(F.REGULAR_ROLL),regular)
    assert.equal(damage(F.ARMOR_ROLL),armor)
    assert.equal(damage(F.ARMOR_LOST),wear)
    assert.equal(damage(F.ARMOR_BEFORE)-wear,damage(F.ARMOR_AFTER))
    assert.equal(damage(F.ARMOR_AFTER),unit(id,zone<=25?F.HEAD_ARMOR:F.BODY_ARMOR))
    assert.equal(damage(F.HP_LOST),loss)
    assert.equal(damage(F.HP_BEFORE),previousHP)
    previousHP-=loss
    assert.equal(unit(id,F.HP),previousHP)
    snapshotRestore(before)
    assert.equal(g.act(cmd,0,goal,0),1)
    assert.deepEqual(save(),after)
    snapshotRestore(after)
  }
  assert.equal(unit(id,F.HP),0)
  assert.equal(unit(id,F.CELL),-1)
  assert.equal(unit(id,F.FINISHED),1)
  assert.equal(g.readGame(F.TILE,cell,F.OCCUPANT),-1)
  assert.equal(damage(F.HP_AFTER,6),59)
  assert.equal(damage(F.OVERFLOW_DAMAGE,1),3)
  for(let i=0;i<read(F.QUEUE_SIZE);i++)assert.notEqual(g.readGame(F.QUEUE,i,F.ACTOR),id)
  const final=save()
  assert.deepEqual(final,file(reaction?'build/reacted.snapshot':'build/damage.snapshot'))
  // v6 keeps the v5 prefix then three words per suit. Recompute the
  // checksum so these checks exercise the state and journal validators.
  const vitals=7+4*64+1+18+2+4*18
  snapshotRestore(tampered(final,vitals+id*3,1),0)
  snapshotRestore(tampered(final,vitals+id*3+1,101),0)
  snapshotRestore(tampered(final,vitals+id*3+2,1),0)
  assert.equal(g.act(F.SELECT_UNIT,id,0,0),0)
  assert.equal(g.act(F.ATTACK,id,cell,0),0)
  assert.deepEqual(save(),final)
  if(reaction){
    assert.equal(g.act(F.SELECT,37,0,0),1)
    snapshotRestore(save())
  }
}
console.log('Damage Wasm: ranged hit, miss, seven contacts, seven reactions, native snapshot parity OK')
