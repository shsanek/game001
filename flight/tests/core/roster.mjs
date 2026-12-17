import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const states=readFileSync('build/roster.snapshots')
const read=k=>g.readGame(F.GAME,0,k),person=(i,k)=>g.readGame(F.PERSON,i,k)
const slot=(i,s,k)=>g.personItem(i,s,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(cmd,i,d=0)=>assert.equal(g.act(cmd,i,d,0),1)
let cursor=0,count=0
function checkpoint(){
  const data=snapshot()
  assert(data.equals(states.subarray(cursor,cursor+data.length)),'Native / Wasm mismatch at '+count)
  assert.equal(g.restore(data.length),1)
  assert(snapshot().equals(data))
  cursor+=data.length
  count++
}
function identity(i){
  const attributes=Array.from({length:8},(_,a)=>{
    const get=k=>g.attributeInfo(i,a,k)
    assert.ok(get(F.GAIN)>=get(F.GAIN_MIN)&&get(F.GAIN)<=get(F.GAIN_MAX))
    if(person(i,F.BACKGROUND)===F.REFUGEE&&a===F.HEALTH)assert.equal(get(F.STARS),0)
    return [get(F.VALUE),get(F.BASE_VALUE),get(F.STARS),get(F.GAIN)]
  })
  assert.equal(attributes.filter(a=>a[2]).length,3)
  const items=Array.from({length:F.SLOT_COUNT},(_,s)=>[slot(i,s,F.SERIAL),slot(i,s,F.KIND),slot(i,s,F.CONDITION)])
  return {id:person(i,F.PERSON_ID),bio:person(i,F.BACKGROUND),traits:person(i,F.TRAIT_MASK),
    hp:person(i,F.HP),level:person(i,F.RANK),xp:person(i,F.XP),attributes,items}
}
assert.equal(g.startCrew(42,F.FOUNDERS),1)
assert.equal(read(F.ROSTER_COUNT),3)
const founders=[identity(0),identity(1),identity(2)]
checkpoint()
act(F.REORDER,0,2)
act(F.PREPARE,2,F.BACKUP)
assert.deepEqual(identity(0),founders[2])
checkpoint()
assert.equal(g.startCrew(42,F.TRAINING),1)
assert.equal(read(F.ROSTER_COUNT),20)
assert.equal(read(F.CREW_COUNT),12)
const people=Array.from({length:20},(_,i)=>identity(i))
assert.equal(new Set(people.flatMap(x=>x.items.map(x=>x[0]))).size,120)
assert.equal(people[11].hp,36)
checkpoint()
act(F.PREPARE,12,F.BACKUP)
act(F.PREPARE,12,F.SPARE)
people[12]=identity(12)
act(F.REORDER,11,12)
act(F.REORDER,0,1)
assert.equal(read(F.ACTIVE),1)
checkpoint()
assert.equal(g.restartEncounter(99,F.DECK,12),1)
for(let i=0;i<20;i++)assert.deepEqual(identity(i),people[person(i,F.PERSON_ID)])
checkpoint()
act(F.WAIT,1)
assert.equal(read(F.CAN_REORDER),0)
assert.equal(g.act(F.REORDER,0,1,0),0)
checkpoint()
while(!read(F.OUTCOME)){
  assert.ok(count<1000)
  act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
  checkpoint()
}
assert.equal(read(F.OUTCOME),F.DEFEAT)
assert.equal(g.restartEncounter(42,F.REEF,0),1)
checkpoint()
assert.equal(cursor,states.length)
for(let i=0;i<20;i++)assert.deepEqual(identity(i),people[person(i,F.PERSON_ID)])
console.log('Roster Wasm: 20 identities and 120 owned items, 3 founders, '+count+' C++ snapshots match')

// Optional longer run. Exercise every reserve member, procedural fields,
// low initiative and health above the original fixture's maximum.
if(process.argv.includes('--stress')){
  let commands=0
  for(let seed=0;seed<64;seed++){
    const check=()=>{
      const data=snapshot()
      assert.equal(g.restore(data.length),1,'seed '+seed+', command '+read(F.REVISION))
      assert(snapshot().equals(data))
    }
    assert.equal(g.startCrew(seed,F.TRAINING),1)
    check()
    for(let i=0;i<8;i++){
      const target=(seed+i)%12
      act(F.REORDER,target,12+i)
      check()
      if(seed%3===0)act(F.PREPARE,target,F.BACKUP)
      check()
    }
    assert.equal(g.restartEncounter(seed,seed%3,seed%3===F.DECK?seed:0),1)
    check()
    while(!read(F.OUTCOME)){
      assert.ok(read(F.REVISION)<1600)
      const actor=read(F.ACTIVE)
      let cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,dest=0
      if(cmd===F.END_TURN&&seed%2){
        let best=-1
        for(let i=12;i<18;i++){
          const cell=g.readGame(F.UNIT,i,F.CELL)
          if(g.previewAttack(actor,cell)&&g.actionInfo(F.PROBABILITY)>best){
            best=g.actionInfo(F.PROBABILITY)
            cmd=F.ATTACK
            dest=cell
          }
        }
      }
      act(cmd,actor,dest)
      check()
      commands++
    }
  }
  console.log('Roster Wasm: 64 formations, '+commands+' commands restored')
}
