import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {moduleBattle} from '../itemskills.mjs'

const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const unit=(id,key)=>g.readGame(F.UNIT,id,key)
const row=key=>g.readGame(F.ACTION,0,key)
function restore(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),data.length).set(data)
  assert.ok(g.restore(data.length))
  assert.ok(save().equals(data))
}
// Continue after every branch, including those ending the battle on the
// first hit. Check the same worn item when the gear returns to the ship.
let continuations=0
function finish(actor,id){
  for(let turn=0;turn<150&&!read(F.OUTCOME);turn++){
    const current=read(F.ACTIVE)
    if(read(F.AUTOMATIC))assert.ok(g.act(F.AUTO_STEP,current))
    else{
      let acted=false
      for(let i=read(F.BATTLE_LIMIT);i<read(F.UNITS)&&!acted;i++){
        const cell=unit(i,F.CELL)
        const dest=id===F.WHIP_RETURN?unit(actor,F.CELL):cell
        if(current===actor&&g.previewSkill(current,dest,id)){
          assert.ok(g.act(F.ATTACK_SKILL,current,dest,id))
          acted=true
        }else if(g.previewAttack(current,cell)){
          assert.ok(g.act(F.ATTACK,current,cell))
          acted=true
        }
      }
      if(!acted)assert.ok(g.act(F.END_TURN,current))
    }
    restore(save())
    ++continuations
  }
  assert.ok(read(F.OUTCOME)||g.voyageAuto())
  const serial=g.itemInfo(actor,F.MODULE,F.SERIAL),amount=g.itemInfo(actor,F.MODULE,F.CONDITION)
  const survived=unit(actor,F.HP)>0
  assert.ok(g.act(F.RETURN_CREW))
  restore(save())
  if(survived){
    let slot=0
    while(slot<read(F.ROSTER_COUNT)&&g.personItem(slot,F.MODULE,F.SERIAL)!==serial)slot++
    assert.ok(slot<read(F.ROSTER_COUNT))
    assert.equal(g.personItem(slot,F.MODULE,F.CONDITION),amount)
  }
}
const trace=file('build/itemskills.bin')
let pos=0,seen=0
for(let kind=F.MOD_TICK;kind<=F.MOD_NOVA;kind++){
  const {actor,cell,from,ids}=moduleBattle(g,F,kind)
  const state=save()
  for(const id of ids){
    const end=trace.indexOf(10,pos)
    const [size,expectedActor,target,type]=trace.toString('ascii',pos,end).split(' ').map(Number)
    const before=trace.subarray(end+1,end+1+size),after=trace.subarray(end+1+size,end+1+2*size)
    pos=end+1+2*size
    assert.deepEqual([actor,id===F.WHIP_RETURN?from:cell,id],[expectedActor,target,type])
    assert.ok(state.equals(before),'native setup '+kind)
    restore(before)
    assert.equal(g.act(F.ATTACK_SKILL,actor,target,F.ACTION_COUNT),0)
    assert.equal(g.act(F.ATTACK_SKILL,actor,cell,F.CONTACT),0)
    g.prepareZone(actor,F.ATTACK_SKILL,id)
    for(let i=0;i<read(F.TILES);++i){
      const get=k=>g.readGame(F.TILE,i,k)
      if(!get(F.VISIBLE))assert.equal(get(F.ACTION_ZONE),0)
      else if(get(F.OCCUPANT)>=0)assert.equal(get(F.ACTION_ZONE),g.previewSkill(actor,i,id))
    }
    assert.ok(g.previewSkill(actor,target,id))
    for(const key of [F.VALUE,F.CHARGE_COST,F.ACTION_BONUS])assert.equal(g.actionInfo(key),g.readGame(F.ABILITY,id,key))
    assert.equal(g.actionInfo(F.EXTRA),g.perkInfo(actor,id,F.SKILL_FATIGUE))
    assert.ok(before.equals(save()))
    const chance=g.actionInfo(F.PROBABILITY)
    assert.ok(g.act(F.ATTACK_SKILL,actor,target,id))
    assert.equal(row(F.PROBABILITY),chance)
    assert.ok(after.equals(save()),'native result '+id)
    restore(after)
    if(id===F.CORE_LOCK){
      assert.equal(unit(read(F.BATTLE_LIMIT),F.STUN_TURNS),1)
      assert.equal(row(F.STUN_APPLIED),1)
    }
    if(id===F.WHIP_RETURN){
      assert.equal(unit(actor,F.DEFLECTING),1)
      assert.equal(g.act(F.ATTACK_SKILL,actor,target,id),0)
      assert.ok(after.equals(save()))
    }
    if(id===F.TICK_PUSH)assert.equal(row(F.PUSH_CELL),unit(read(F.BATTLE_LIMIT),F.CELL))
    finish(actor,id)
    seen++
  }
}
assert.equal(pos,trace.length)
assert.equal(seen,F.NOVA_FOCUS-F.TICK_TOUCH+1)
console.log('Module skills Wasm: 21 live choices with legal targets, costs, native results and',continuations,'restores through debrief OK')
