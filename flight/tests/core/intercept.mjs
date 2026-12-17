import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const expected=file('build/intercept.snapshots')
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const fleet=(k,i=-1)=>g.readGame(F.FLEET,i,k)
const act=(cmd,a=0,b=0)=>assert.equal(g.act(cmd,a,b,0),1,'command '+cmd)
let offset=0,count=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.ok(snapshot().equals(data))
}
function compare(){
  const data=snapshot()
  assert.ok(data.equals(expected.subarray(offset,offset+data.length)),'Native / Wasm mismatch at '+count)
  offset+=data.length
  count++
  load(data)
  return data
}
g.start(42,F.CAMPAIGN)
compare()
act(F.SELECT,0)
act(F.ADVANCE,3600)
assert.equal(read(F.WORLD_TICKS),107)
assert.equal(fleet(F.FLEET_PENDING),-1)
compare()
act(F.PURSUE,0)
act(F.COURSE)
act(F.PAUSE_FLIGHT)
act(F.ADVANCE,550)
assert.equal(fleet(F.FLEET_VISIBLE,0),0)
assert.equal(fleet(F.FLEET_BASE,0),1)
compare()

function trial(cmd,a,b,pursue,id,result){
  g.start(42,F.CAMPAIGN)
  act(cmd,a,b)
  for(let n=0;n<4&&fleet(F.FLEET_PENDING)<0;n++){
    act(F.ADVANCE,3600)
    assert.equal(ship(F.PAUSED),1)
    if(fleet(F.FLEET_PENDING)>=0)break
    if(pursue)act(F.PURSUE,id)
    compare()
    act(F.PAUSE_FLIGHT)
  }
  assert.equal(fleet(F.FLEET_PENDING),id)
  const n=fleet(F.FLEET_SIZE,id)
  compare()
  act(F.INTERCEPT)
  assert.equal(read(F.QUEUE_SIZE),3+n)
  compare()
  if(result===F.RETREATED){
    while(read(F.AUTOMATIC))act(F.AUTO_STEP,read(F.ACTIVE))
    act(F.RETREAT,read(F.ACTIVE))
    compare()
  }
  assert.equal(g.voyageAuto(),1)
  assert.equal(read(F.OUTCOME),result)
  const report=compare()
  act(F.RETURN_CREW)
  const final=compare()
  assert.equal(fleet(F.FLEET_RESULT,id),result)
  assert.equal(fleet(F.FLEET_PENDING),-1)
  load(report)
  act(F.RETURN_CREW)
  assert.ok(snapshot().equals(final))
  assert.equal(g.act(F.RETURN_CREW,0,0,0),0)
  assert.equal(g.act(F.INTERCEPT,0,0,0),0)
  if(read(F.CREW_COUNT)){
    act(F.PAUSE_FLIGHT)
    act(F.ADVANCE,300)
  }
  compare()
}
trial(F.SELECT,0,0,false,0,F.VICTORY)
trial(F.SELECT,0,0,true,0,F.VICTORY)
trial(F.SELECT,1,0,false,1,F.RETREATED)
trial(F.SELECT,2,0,false,2,F.VICTORY)
for(const [x,z,id] of [[-15,-13,3],[2,26,4],[30,-20,5],[-40,0,6],[11,-50,7]])
  trial(F.COURSE,x*1000,z*1000,false,id,F.DEFEAT)
assert.equal(offset,expected.length)
console.log('Interception Wasm:',count,'matches to single-tick C++ snapshots, automatic stops, resume and return OK')

// Cross several patrol phases before setting out. Half of the companies try
// to leave the field. The other half delegate the entire fight.
if(process.argv.includes('--stress')){
  let loads=0
  function check(){load(snapshot());loads++}
  for(let seed=0;seed<100;seed++){
    g.start(seed,F.CAMPAIGN)
    act(F.ADVANCE,1+seed*3)
    const id=seed%3
    act(F.SELECT,id)
    act(F.ADVANCE,500)
    assert.equal(ship(F.PAUSED),1)
    check()
    act(F.PURSUE,id)
    check()
    act(F.PAUSE_FLIGHT)
    for(let turn=0;turn<500&&!ship(F.PAUSED);turn++){act(F.ADVANCE,3);check()}
    assert.equal(fleet(F.FLEET_PENDING),id)
    act(F.INTERCEPT)
    check()
    if(seed%2){
      while(read(F.AUTOMATIC)){act(F.AUTO_STEP,read(F.ACTIVE));check()}
      act(F.RETREAT,read(F.ACTIVE))
      check()
    }
    assert.equal(g.voyageAuto(),1)
    check()
    act(F.RETURN_CREW)
    check()
    if(read(F.ROSTER_COUNT)){
      act(F.PAUSE_FLIGHT)
      act(F.ADVANCE,500)
      check()
      assert.notEqual(fleet(F.FLEET_PENDING),id)
    }
  }
  console.log('Interception Wasm: 100 patrol phases,',loads,'restored snapshots OK')
}
