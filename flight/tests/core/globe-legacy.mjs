// Feed real snapshots produced by the pre-globe Wasm through the public
// import path. The earlier binary is optional, never part of the bundle.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync(process.env.ABI_OUTPUT||'build/test-abi.js','utf8')+';F')
const load=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=load(process.argv[2]),old=load(process.argv[3])
const save=g=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=(g,k)=>g.readGame(F.GAME,0,k),ship=(g,k)=>g.readGame(F.SHIP,0,k),job=(g,k)=>g.readGame(F.JOB,-1,k)
const restore=(g,bytes)=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length),'restore version '+bytes[4]+' at '+read(old,F.WORLD_TICKS))
}
let maps=0,battles=0,local=0
function check(data){
  restore(old,data)
  restore(g,data)
  const after=save(g)
  if(data[4]<=26){assert.ok(data.equals(after));return}
  if(data[4]===27)maps++
  else if(data[4]===28)battles++
  else assert.fail('Expected a v27 or v28 save')
  assert.equal(after[4],data[4]+2)
  for(const key of [F.WORLD_TICKS,F.CREDITS,F.GROUND_PLANET,F.DOCKED,F.GROUND_SEED,F.OUTCOME,F.MEDICINE,F.SEED,F.ROSTER_COUNT]){
    assert.equal(read(g,key),read(old,key),'game key '+key)
  }
  for(const key of [F.UNDERWAY,F.GOAL_ID,F.PAUSED])assert.equal(ship(g,key),ship(old,key),'ship key '+key)
  for(const key of [F.JOB_ID,F.JOB_CLIENT,F.JOB_TARGET,F.JOB_TOTAL,F.JOB_ADVANCE,F.JOB_DUE,F.JOB_RELATIONS,F.JOB_GOAL]){
    assert.equal(job(g,key),job(old,key),'job key '+key)
  }
  if(job(g,F.JOB_ID)>300000000)local++
  if(read(g,F.GROUND_PLANET)>=0){
    for(let i=0;i<4;i++)for(const key of [F.UID,F.VISITED,F.VARIANT])
      assert.equal(g.readGame(F.TOWN,i,key),old.readGame(F.TOWN,i,key))
    for(let i=-1;i<8;i++)for(const key of [F.FLEET_PENDING,F.FLEET_SEED,F.FLEET_TRACK,F.FLEET_SPECIES,F.FLEET_MASK,F.FLEET_RESULT,F.FLEET_KIND0,F.FLEET_KIND5])
      assert.equal(g.readGame(F.FLEET,i,key),old.readGame(F.FLEET,i,key))
  }
  restore(g,after)
  assert.ok(save(g).equals(after))
}
function send(core,cmd,a=0,b=0,c=0){
  assert.equal(core.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
}
function flight(core,town){
  send(core,F.SELECT,town)
  for(let n=0;n<16;n++){
    if(core.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)send(core,F.AVOID)
    if(!ship(core,F.UNDERWAY))break
    if(ship(core,F.PAUSED))send(core,F.PAUSE_FLIGHT)
    send(core,F.ADVANCE,3600)
  }
  assert.equal(read(core,F.DOCKED),town)
}
// Sign on the old chart, then dock and settle the original contract on the
// new sphere. This also runs without a saved command tape or battle trace.
old.start(42,F.GALAXY)
send(old,F.SELECT,0);send(old,F.ADVANCE,250);send(old,F.DESCEND)
const home=save(old)
flight(old,1)
send(old,F.PORT,1)
const id=old.readGame(F.JOB,F.JOB_DELIVERY,F.JOB_ID)
send(old,F.JOB_ORDER,F.JOB_ACCEPT,id)
check(save(old))
assert.equal(read(g,F.CREDITS),2489)
assert.equal(job(g,F.JOB_DUE),269)
flight(g,3)
send(g,F.PORT,1)
send(g,F.JOB_ORDER,F.JOB_CLAIM,id)
assert.equal(read(g,F.CREDITS),2758)
for(let i=0;i<8;i++){
  restore(old,home)
  send(old,F.PURSUE,i)
  send(old,F.PAUSE_FLIGHT)
  send(old,F.ADVANCE,30)
  check(save(old))
  if(!ship(old,F.PAUSED))send(old,F.ADVANCE,3600)
  send(old,F.INTERCEPT)
  check(save(old))
  assert.equal(g.voyageAuto(),1)
  assert.equal(old.voyageAuto(),1)
  assert.equal(read(g,F.OUTCOME),read(old,F.OUTCOME))
  assert.equal(read(g,F.SAMPLE_YIELD),read(old,F.SAMPLE_YIELD))
  send(g,F.RETURN_CREW)
  send(old,F.RETURN_CREW)
  assert.equal(read(g,F.MEDICINE),read(old,F.MEDICINE))
}
if(process.argv[4])for(const line of readFileSync(process.argv[4],'utf8').trim().split('\n')){
  const [cmd,a,b,ok]=line.split(' ').map(Number)
  if(cmd===-2)old.start(a,F.GALAXY)
  else assert.equal(cmd===-1?old.voyageAuto():old.act(cmd,a,b,0),ok)
  const port=read(old,F.PORT_OPEN)
  check(save(old))
  if(port)send(old,F.PORT,1)
}
if(process.argv[5]){
  const trace=readFileSync(process.argv[5])
  for(let pos=0;pos<trace.length;){
    const end=trace.indexOf(10,pos)
    const size=+trace.toString('utf8',pos,end).split(' ').at(-1)
    check(trace.subarray(end+1,end+1+size))
    pos=end+1+size
  }
}
assert.ok(maps&&battles&&local)
console.log('Globe migration: '+maps+' v27 maps, '+battles+' v28 battles, '+local+' signed local terms, exact v29/30 re-save')
