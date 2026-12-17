import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const states=readFileSync('build/growth.snapshots')
const read=k=>g.readGame(F.GAME,0,k),person=(i,k)=>g.readGame(F.PERSON,i,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(cmd,i,b=0,c=0)=>assert.equal(g.act(cmd,i,b,c),1)
let cursor=0,count=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
}
function checkpoint(fixture=false){
  const next=states.subarray(cursor,cursor+g.saveSize())
  if(fixture)load(next)
  const data=snapshot()
  assert(data.equals(next),'Native / Wasm mismatch at '+count)
  assert.equal(g.restore(data.length),1)
  assert(snapshot().equals(data))
  cursor+=data.length
  count++
}

// Only test fixtures saved by the native test can mint a level-33 founder.
g.startCrew(42,F.FOUNDERS)
assert.equal(g.exercise(),0)
checkpoint(true)
assert.equal(person(0,F.RANK),33)
assert.equal(person(0,F.XP),334000)
assert.equal(person(0,F.NEXT_XP),-1)
for(let i=0;i<32;i++){
  assert.equal(person(0,F.UNSPENT_RANKS),32-i)
  assert.equal(person(0,F.PERK_POINTS),10)
  const hp=person(0,F.HP),gain=g.attributeInfo(0,F.HEALTH,F.GAIN)
  if(i>=10)assert.equal(gain,1)
  act(F.RAISE,0,7)
  assert.equal(person(0,F.HP),hp+gain)
  checkpoint()
}
assert.equal(g.act(F.RAISE,0,7,0),0)
for(const [level,next,points] of [[10,15000,9],[11,19000,10],[12,24000,10],[13,30000,10]]){
  checkpoint(true)
  assert.equal(person(0,F.RANK),level)
  assert.equal(person(0,F.NEXT_XP),next)
  assert.equal(person(0,F.PERK_POINTS),points)
}

g.startCrew(42,F.TRAINING)
for(let i=1;i<=3;i++){
  assert.equal(g.exercise(),1)
  assert.equal(person(4,F.BATTLES),i)
  for(let id=12;id<20;id++)assert.equal(person(id,F.XP),0)
  checkpoint()
}
assert.equal(person(4,F.RANK),2)
assert.equal(person(4,F.XP),208)
assert.equal(person(4,F.UNSPENT_RANKS),1)
for(const mask of [-1,0,1,3,15,259])assert.equal(g.act(F.RAISE,4,mask,0),0)
act(F.RAISE,4,7)
act(F.LEARN_PERK,4,F.PERK_ARCHIVE)
checkpoint()
act(F.REORDER,4,15)
assert.equal(g.exercise(),1)
assert.equal(person(15,F.XP),208)
checkpoint()
assert.equal(cursor,states.length)

// A live fight and the final award survive save/load and read-only reports.
// Force a replay of every finishing action across a snapshot boundary.
g.start(42,F.TACTICAL)
let finished=0
while(!read(F.OUTCOME)){
  assert.ok(read(F.REVISION)<1000)
  const actor=read(F.ACTIVE)
  let cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,target=0,best=-1
  if(cmd===F.END_TURN)for(let i=12;i<18;i++){
    const cell=g.readGame(F.UNIT,i,F.CELL)
    if(cell>=0&&g.previewAttack(actor,cell)&&g.actionInfo(F.PROBABILITY)>best){
      cmd=F.ATTACK
      best=g.actionInfo(F.PROBABILITY)
      target=cell
    }
  }
  const before=snapshot()
  act(cmd,actor,target)
  let sum=0
  for(let i=0;i<20;i++){
    sum+=person(i,F.BATTLE_FINISHES)
    assert.equal(person(i,F.XP),read(F.OUTCOME)&&i<12?person(i,F.BATTLE_XP):0)
    assert.equal(person(i,F.BATTLES),read(F.OUTCOME)&&i<12?1:0)
  }
  if(sum!==finished){
    assert.equal(sum,finished+1)
    finished=sum
    const after=snapshot()
    load(before)
    act(cmd,actor,target)
    assert.ok(snapshot().equals(after))
    load(after)
    assert.ok(snapshot().equals(after))
  }
}
assert.equal(read(F.OUTCOME),F.VICTORY)
assert.ok(finished>0)
const end=snapshot()
for(let n=0;n<3;n++){
  load(end)
  assert.equal(g.act(F.AUTO_STEP,-1,0,0),0)
  assert.equal(person(0,F.VICTORIES),1)
  assert.ok(snapshot().equals(end))
}
console.log('Growth Wasm: '+count+' C++ snapshots, all normal and veteran choices, '+finished+' live awards replayed once')
