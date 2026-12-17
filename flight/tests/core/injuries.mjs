import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const states=readFileSync('build/injuries.snapshots')
const read=k=>g.readGame(F.GAME,0,k),person=(i,k)=>g.readGame(F.PERSON,i,k)
const unit=(i,k)=>g.readGame(F.UNIT,i,k)
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(cmd,i=0,b=0,c=0)=>assert.equal(g.act(cmd,i,b,c),1)
let cursor=0,count=0
function roundtrip(){
  const data=snapshot()
  assert.equal(g.restore(data.length),1,'Failed restore at command '+read(F.REVISION))
  assert.ok(snapshot().equals(data))
  return data
}
function checkpoint(){
  const data=roundtrip()
  assert.ok(data.equals(states.subarray(cursor,cursor+data.length)),'Native / Wasm mismatch at '+count)
  cursor+=data.length
  count++
}

assert.equal(g.startCrew(42,F.VOYAGE),1)
checkpoint()
assert.equal(g.exercise(),0)
assert.equal(g.restartEncounter(47,F.REEF,0),1)
checkpoint()
assert.equal(g.voyageAuto(),1)
assert.equal(read(F.OUTCOME),F.VICTORY)
assert.equal(read(F.TROPHIES),16)
assert.equal(read(F.RETURNED),6)
assert.equal(person(5,F.FATE),F.RESCUED)
assert.equal(person(5,F.SURVIVE_CHANCE),33)
assert.equal(person(5,F.SURVIVE_ROLL),17)
assert.equal(person(5,F.RETURN_HP),1)
assert.equal(person(10,F.FATE),F.LOST)
assert.equal(g.injuryInfo(5,2,F.INJURY_TYPE),F.LIMP)
assert.equal(g.injuryInfo(5,2,F.NEW_INJURY),1)
assert.equal(g.voyageAuto(),0)
const armor=g.personItem(5,F.SUIT,F.CONDITION)
checkpoint()
act(F.RETURN_CREW)
assert.equal(g.act(F.RETURN_CREW,0,0,0),0)
assert.equal(read(F.CARGO_COUNT),22)
assert.equal(person(10,F.PERSON_ID),11)
assert.equal(person(11,F.PERSON_ID),12)
const impaired=g.attributeInfo(5,F.SPEED,F.VALUE)
checkpoint()
act(F.REORDER,5,12)
act(F.REST_DAY)
assert.equal(person(12,F.HP),49)
assert.equal(read(F.MEDICINE),16)
assert.equal(g.injuryInfo(12,2,F.NEW_INJURY),0)
checkpoint()
act(F.REST_DAY)
act(F.REST_DAY)
assert.equal(read(F.MEDICINE),10)
assert.equal(g.act(F.REST_DAY,0,0,0),0)
assert.equal(g.injuryInfo(12,0,F.PERMANENT),1)
assert.equal(person(12,F.INJURY_COUNT),1)
assert.ok(g.attributeInfo(12,F.SPEED,F.VALUE)>impaired)
assert.equal(person(12,F.HP),person(12,F.MAX_HP))
checkpoint()
act(F.REORDER,5,12)
assert.equal(g.restartEncounter(48,F.REEF,0),1)
assert.equal(unit(5,F.BASE_INITIATIVE),g.attributeInfo(5,F.SPEED,F.VALUE))
assert.equal(g.itemInfo(5,F.SUIT,F.CONDITION),armor)
checkpoint()
assert.equal(g.voyageAuto(),1)
checkpoint()
act(F.RETURN_CREW)
checkpoint()
assert.equal(g.startCrew(42,F.TRAINING),1)
assert.equal(g.voyageAuto(),0)
assert.equal(g.exercise(),1)
assert.equal(person(11,F.HP),36)
assert.equal(person(11,F.INJURY_COUNT),0)
checkpoint()
assert.equal(states.length,cursor)
console.log('Injuries Wasm: '+count+' C++ snapshots match, rescue, identity, gear, medical supplies and permanent effect OK')

if(process.argv.includes('--stress')){
  let saves=0,encounters=0,injuries=0
  for(let n=0;n<40;n++){
    const seed=42+n
    assert.ok(g.startCrew(seed,F.VOYAGE))
    for(let b=0;b<4&&read(F.CAN_DEPART);b++){
      assert.ok(g.restartEncounter(seed+b,F.REEF,0))
      encounters++
      let leave=n%4===2&&b===0
      while(!read(F.OUTCOME)){
        assert.ok(read(F.REVISION)<1024)
        const actor=read(F.ACTIVE)
        assert.ok(actor<read(F.CREW_COUNT)||actor>=read(F.BATTLE_LIMIT))
        let cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,target=0,best=-1
        if(leave&&cmd===F.END_TURN&&read(F.ROUND)>5){
          cmd=F.RETREAT
          leave=false
        }else if(n%4!==1&&cmd===F.END_TURN)for(let i=12;i<18;i++){
          const cell=unit(i,F.CELL)
          if(cell>=0&&g.previewAttack(actor,cell)&&g.actionInfo(F.PROBABILITY)>best){
            cmd=F.ATTACK
            best=g.actionInfo(F.PROBABILITY)
            target=cell
          }
        }
        act(cmd,actor,target)
        roundtrip()
        saves++
        if(read(F.ATTEMPTS)&&g.readGame(F.ACTION,0,F.SEQUENCE)===read(F.REVISION)&&
            g.readGame(F.DAMAGE,0,F.INFLICTED_INJURY)>=0){
          assert.ok(g.readGame(F.DAMAGE,0,F.INJURY_LIMIT)>=25)
          assert.ok(g.readGame(F.DAMAGE,0,F.HP_LOST)>=10)
          injuries++
        }
      }
      act(F.RETURN_CREW)
      if(b%2&&read(F.CAN_REST))act(F.REST_DAY)
      roundtrip()
    }
  }
  console.log('Voyage endurance: '+encounters+' encounters, '+saves+' restored actions, '+injuries+' injuries')
}
