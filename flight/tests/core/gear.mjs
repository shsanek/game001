import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k),unit=(id,k)=>g.readGame(F.UNIT,id,k)
const expected=file('build/gear.snapshots')
let offset=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),data.length).set(data)
  assert.equal(g.restore(data.length),1)
}
function compare(){
  const data=save()
  assert.ok(expected.subarray(offset,offset+data.length).equals(data))
  offset+=data.length
  load(data)
  assert.deepEqual(save(),data)
}
function cmd(command,target=0){
  assert.equal(g.act(command,read(F.ACTIVE),target,0),1)
}
g.start(42,F.TACTICAL)
const before=save()
assert.equal(g.itemInfo(0,F.SPARE,F.SWAP_REASON),F.SAME_CHARGE)
assert.equal(g.act(F.EQUIP,0,F.HELMET,0),0)
assert.deepEqual(before,save())
cmd(F.EQUIP,F.BACKUP)
assert.equal(unit(0,F.AVAILABLE_ACTIONS),1<<F.FOCUSED)
assert.equal(unit(0,F.LOAD),19)
assert.equal(unit(0,F.AP),5)
compare()
cmd(F.END_TURN)
while(read(F.ACTIVE)!==0){
  assert.ok(read(F.REVISION)<70)
  cmd(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN)
}
const cell=unit(14,F.CELL)
assert.equal(g.previewAttack(0,cell),1)
assert.equal(g.actionInfo(F.PROBABILITY),78)
cmd(F.ATTACK,cell)
assert.equal(unit(0,F.CHARGES),9)
compare()
load(file('build/approach-42.v6'))
cmd(F.ATTACK,63)
cmd(F.EQUIP,F.SPARE)
assert.equal(g.itemInfo(0,F.SPARE,F.CONDITION),9)
compare()
for(const id of ['contact-0','reaction-0','contact-6']){
  load(file('build/'+id+'.v6'))
  if(id.startsWith('reaction'))cmd(F.MOVE,47)
  else cmd(F.ATTACK,36)
  assert.equal(g.readGame(F.ACTION,0,F.WEAR_COST),id==='contact-6'?0:3)
  compare()
}
// Replay both full battles. Every item property, including random recovery
// and ownership, must equal the native manifest even after several reloads.
for(const fight of [false,true]){
  g.start(42,F.TACTICAL)
  while(!read(F.OUTCOME)){
    assert.ok(read(F.REVISION)<1000)
    if(read(F.AUTOMATIC)){
      cmd(F.AUTO_STEP)
      continue
    }
    let best=-1,target=-1
    if(fight)for(let id=read(F.CREW_COUNT);id<read(F.UNITS);id++){
      const cell=unit(id,F.CELL)
      if(g.previewAttack(read(F.ACTIVE),cell)&&g.actionInfo(F.PROBABILITY)>best){
        best=g.actionInfo(F.PROBABILITY)
        target=cell
      }
    }
    if(target>=0)cmd(F.ATTACK,target)
    else cmd(F.END_TURN)
  }
  compare()
  const won=read(F.OUTCOME)===F.VICTORY
  assert.equal(read(F.TROPHIES),won?12:0)
  assert.equal(read(F.RETURNED),won?24:0)
  assert.equal(read(F.LOST_ITEMS),won?0:66)
  const data=save()
  for(let n=0;n<2;n++){
    const serials=new Set()
    let receipt=''
    for(let id=0;id<read(F.UNITS);id++)for(let slot=0;slot<F.SLOT_COUNT;slot++){
      serials.add(g.itemInfo(id,slot,F.SERIAL))
      for(let key=F.SERIAL;key<=F.SALVAGE_ROLL;key++)receipt+=g.itemInfo(id,slot,key)+' '
    }
    assert.equal(serials.size,read(F.UNITS)*F.SLOT_COUNT)
    const end=expected.indexOf(10,offset)
    assert.equal(receipt,expected.subarray(offset,end).toString())
    if(n===1)offset=end+1
    assert.deepEqual(save(),data)
    load(data)
  }
}
assert.equal(offset,expected.length)
console.log('Gear Wasm: 8 native checkpoints and both 108-item manifests match')
