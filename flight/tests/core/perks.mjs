import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const snapshots=readFileSync('build/perks.snapshots')
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const perk=(id,k)=>g.perkInfo(0,id,k)
assert.equal(g.startCrew(42,F.TRAINING),1)
assert.equal(F.PERK_COUNT,36)
const n=g.saveSize()
let cursor=0,count=0,activated=new Set()
while(cursor<snapshots.length){
  const [cmd,a,b,c]=[0,4,8,12].map(offset=>snapshots.readInt32LE(cursor+offset))
  cursor+=16
  const expected=snapshots.subarray(cursor,cursor+n)
  if(cmd<0){
    new Uint8Array(g.memory.buffer,g.savePtr(),n).set(expected)
    assert.equal(g.restore(n),1)
    assert.equal(g.readGame(F.PERSON,0,F.PERK_POINTS),10)
    assert.equal(g.act(F.LEARN_PERK,0,F.PERK_DREAD,0),0)
    assert.equal(g.act(F.LEARN_PERK,0,F.PERK_COUNT,0),0)
    for(let i=0;i<F.PERK_COUNT;i++)assert.equal(perk(i,F.PERK_READY),+(perk(i,F.PERK_ROW)===1))
  }else{
    if(cmd===F.USE_PERK){
      assert.equal(perk(b,F.PERK_REASON),F.READY)
      activated.add(b)
    }
    assert.equal(g.act(cmd,a,b,c),1)
    if(cmd===F.LEARN_PERK){
      assert.equal(perk(b,F.PERK_KNOWN),1)
      assert.equal(perk(b,F.PERK_READY),0)
      assert.equal(g.act(cmd,a,b,c),0)
      if(b===F.PERK_ARCHIVE){
        assert.equal(perk(b,F.PERK_RETURNED),1)
        assert.equal(perk(b,F.PERK_XP),100)
      }
      if(b===F.PERK_SURGE)assert.equal(perk(b,F.PERK_MASK),c)
    }
    if(cmd===F.USE_PERK){
      assert.equal(g.readGame(F.LOG,0,F.EVENT),F.ACTIVATED_PERK)
      assert.equal(g.readGame(F.LOG,0,F.ITEM_SLOT),b)
      assert.equal(g.readGame(F.LOG,0,F.VALUE),perk(b,F.PERK_AP))
      assert.equal(g.readGame(F.LOG,0,F.EXTRA),perk(b,F.PERK_FATIGUE))
    }
  }
  assert.ok(expected.equals(snapshot()),'perks replay mismatch at '+count)
  assert.equal(g.restore(n),1)
  assert.ok(expected.equals(snapshot()))
  cursor+=n
  count++
}
assert.equal(activated.size,5)
assert.equal(cursor,snapshots.length)
assert.equal(read(F.CAN_REORDER),0)
console.log('Perks Wasm: 5 activations, round trips and '+count+' C++ snapshots match')

// Optional mixed-build stress test using the same training fixture and the
// public Wasm commands. No unattended campaigns or modified in-game grants.
if(process.argv.includes('--stress')){
  const fresh=snapshots.subarray(16,16+n)
  const unit=(id,key)=>g.readGame(F.UNIT,id,key)
  const seen=new Set(),used=new Set()
  let moves=0
  for(let seed=0;seed<16;seed++){
    new Uint8Array(g.memory.buffer,g.savePtr(),n).set(fresh)
    assert.equal(g.restore(n),1)
    for(let i=0;i<12;i++){
      const options=[...Array(F.PERK_COUNT).keys()]
      for(let j=0;j<10;j++){
        const ready=options.filter(id=>g.perkInfo(i,id,F.PERK_READY))
        const id=ready[(seed+i*3+j*5)%ready.length]
        assert.equal(g.act(F.LEARN_PERK,i,id,id===F.PERK_SURGE?7:0),1)
        seen.add(id)
      }
    }
    assert.equal(g.restartEncounter(seed,seed%3,seed%3===F.DECK?seed:0),1)
    while(!read(F.OUTCOME)){
      assert.ok(read(F.REVISION)<1200)
      let id=read(F.ACTIVE),done=false
      if(read(F.AUTOMATIC)){
        assert.equal(g.act(F.AUTO_STEP,id,0,0),1)
      }else{
        const activate=k=>{
          if(g.perkInfo(id,k,F.PERK_REASON)!==F.READY)return false
          assert.equal(g.act(F.USE_PERK,id,k,0),1)
          used.add(k)
          return true
        }
        if(!(moves%3))done=activate(F.PERK_RALLY)||activate(F.PERK_IGNITION)||activate(F.PERK_AEGIS)
        for(let i=12;!done&&i<18;i++){
          const cell=unit(i,F.CELL)
          if(cell<0||!g.previewAttack(id,cell))continue
          assert.equal(g.act(F.ATTACK,id,cell,0),1)
          done=true
        }
        if(!done&&moves%4===0)done=!!g.act(F.WAIT,id,0,0)
        if(!done)done=activate(F.PERK_REST)
        if(!done)assert.equal(g.act(F.END_TURN,id,0,0),1)
      }
      const data=snapshot()
      assert.equal(g.restore(n),1,'seed '+seed+', command '+read(F.REVISION))
      assert.ok(data.equals(snapshot()))
      moves++
    }
  }
  assert.equal(seen.size,F.PERK_COUNT)
  console.log('Mixed perks: '+seen.size+' learned, '+moves+' commands, active ids '+[...used])
}

const campaign=readFileSync('build/tree.snapshots')
g.start(42,F.GALAXY)
new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()).set(campaign.subarray(0,g.saveSize()))
assert.ok(g.restore(g.saveSize()))
let at=0
function check(){
  const data=snapshot()
  assert.ok(campaign.subarray(at,at+data.length).equals(data),'Campaign divergence at '+at)
  assert.ok(g.restore(data.length))
  assert.ok(snapshot().equals(data))
  at+=data.length
}
const send=(cmd,a=0,b=0,c=0)=>assert.ok(g.act(cmd,a,b,c))
check()
for(let slot=0;slot<3;slot++){
  for(const id of [F.PERK_REBIRTH,F.PERK_FAULT,F.PERK_LIFT,F.PERK_TAUNT,F.PERK_PRESSURE,F.PERK_SURGE])
    send(F.LEARN_PERK,slot,id,id===F.PERK_SURGE?(1<<F.HEALTH)|(1<<F.SPEED)|(1<<F.CLOSE_DEFENSE):0)
  assert.equal(g.readGame(F.PERSON,slot,F.PERK_POINTS),4)
}
check()
send(F.REORDER,0,2)
const serial=g.personItem(2,F.HELMET,F.SERIAL)
const after=g.fitInfo(F.PERSON,-1,2,F.HELMET,F.LOAD_AFTER)
send(F.STOW_ITEM,2,F.HELMET,serial)
assert.equal(g.readGame(F.PERSON,2,F.LOAD),after)
check()
send(F.FIT_CARGO,2,F.HELMET,serial)
send(F.SELECT,0);send(F.ADVANCE,3600);send(F.ADVANCE,3600);send(F.PORT,1)
send(F.JOB_ORDER,F.JOB_ACCEPT,1);send(F.PORT)
const goal=k=>Math.round(g.readGame(F.JOB,-1,k)*1000)
send(F.COURSE,goal(F.JOB_X),goal(F.JOB_Z))
const patrol=g.readGame(F.JOB,-1,F.JOB_GOAL)&255
for(let guard=0;guard<12&&g.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;guard++){
  if(g.readGame(F.FLEET,patrol,F.FLEET_VISIBLE)&&g.readGame(F.FLEET,-1,F.FLEET_TRACK)<0)send(F.PURSUE,patrol)
  if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,3600)
}
assert.equal(g.readGame(F.FLEET,-1,F.FLEET_PENDING),patrol)
send(F.INTERCEPT);check()
assert.ok(g.voyageAuto());check()
send(F.RETURN_CREW);check()
assert.equal(at,campaign.length)
for(let slot=0;slot<read(F.ROSTER_COUNT);slot++){
  assert.equal(g.perkInfo(slot,F.PERK_REBIRTH,F.PERK_KNOWN),1)
  assert.equal(g.perkInfo(slot,F.PERK_SURGE,F.PERK_MASK),73)
}
console.log('Tree in campaign: 36-bit mask, load, contracts, ship cargo, battle and return, 6 snapshots match')
