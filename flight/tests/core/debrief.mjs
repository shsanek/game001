import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const states=readFileSync('build/debrief.snapshots')
const read=k=>g.readGame(F.GAME,0,k),person=(i,k)=>g.readGame(F.PERSON,i,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(cmd,i=0,b=0)=>assert.equal(g.act(cmd,i,b,0),1)
let cursor=0,count=0,commands=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.ok(snapshot().equals(data))
}
function compare(){
  const data=snapshot()
  assert.ok(data.equals(states.subarray(cursor,cursor+data.length)),'Native / Wasm mismatch at '+count)
  load(data)
  cursor+=data.length
  count++
  return data
}
function battle(seed,result){
  const before=read(F.CARGO_COUNT)
  assert.equal(g.restartEncounter(seed,F.REEF,0),1)
  compare()
  assert.equal(g.act(F.RETURN_CREW,0,0,0),0)
  if(result===F.RETREATED)act(F.RETREAT,read(F.ACTIVE))
  while(!read(F.OUTCOME)){
    assert.ok(read(F.REVISION)<1024)
    const actor=read(F.ACTIVE)
    let cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,target=0,best=-1
    if(cmd===F.END_TURN)for(let i=read(F.BATTLE_LIMIT);i<read(F.UNITS);i++){
      const cell=g.readGame(F.UNIT,i,F.CELL)
      if(cell>=0&&g.previewAttack(actor,cell)&&g.actionInfo(F.PROBABILITY)>best){
        cmd=F.ATTACK
        best=g.actionInfo(F.PROBABILITY)
        target=cell
      }
    }
    act(cmd,actor,target)
    load(snapshot())
    commands++
  }
  assert.equal(read(F.OUTCOME),result)
  assert.equal(read(F.CARGO_COUNT),before)
  const report=compare()
  const expected=before+read(F.TROPHIES)+read(F.RETURNED)
  const survivors=[]
  for(let i=0;i<read(F.ROSTER_COUNT);i++)if(person(i,F.FATE)!==F.LOST)
    survivors.push([F.PERSON_ID,F.RETURN_HP,F.XP,F.BATTLES,F.INJURY_COUNT].map(k=>person(i,k)))
  act(F.RETURN_CREW)
  const returned=compare()
  assert.equal(read(F.ROSTER_COUNT),survivors.length)
  assert.equal(read(F.CARGO_COUNT),expected)
  const serials=[]
  for(let i=0;i<expected;i++)serials.push(g.readGame(F.CARGO,i,F.SERIAL))
  for(let i=0;i<survivors.length;i++){
    assert.deepEqual([F.PERSON_ID,F.HP,F.XP,F.BATTLES,F.INJURY_COUNT].map(k=>person(i,k)),survivors[i])
    for(let s=0;s<F.SLOT_COUNT;s++)serials.push(g.personItem(i,s,F.SERIAL))
  }
  assert.equal(new Set(serials).size,serials.length)
  for(let i=0;i<3;i++){
    load(report)
    act(F.RETURN_CREW)
    assert.ok(snapshot().equals(returned))
    load(returned)
    assert.equal(g.act(F.RETURN_CREW,0,0,0),0)
    assert.ok(snapshot().equals(returned))
  }
}
assert.equal(g.startCrew(42,F.VOYAGE),1)
for(let i=0;i<11;i++)act(F.PREPARE,i,F.BACKUP)
compare()
battle(12,F.VICTORY)
act(F.REST_DAY)
for(let i=0;i<read(F.CREW_COUNT);i++)if(g.personItem(i,F.BACKUP,F.KIND)===F.LENS)act(F.PREPARE,i,F.BACKUP)
battle(0,F.DEFEAT)
assert.ok(read(F.CREW_COUNT)<read(F.BATTLE_LIMIT))
battle(42,F.RETREATED)
assert.equal(cursor,states.length)
console.log('Debrief Wasm: '+count+' C++ snapshots, '+commands+' command restores, 3 outcomes and 9 returns OK')
