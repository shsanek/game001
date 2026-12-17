import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
function restore(data,training=false){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  if(training)assert(g.restore(data.length))
  else assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(save(),data)
}
// Optional third argument is a previous release of game.wasm. Load its
// checkpoint at every step including the pending encounter and first order.
function route(sim,seed,origin,sites,legacy=false){
  const read=k=>sim.readGame(F.GAME,0,k),ship=k=>sim.readGame(F.SHIP,0,k),job=(id,k)=>sim.readGame(F.JOB,id,k),fleet=(id,k)=>sim.readGame(F.FLEET,id,k)
  function load(){
    const port=read(F.PORT_OPEN),data=Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
    restore(data)
    if(legacy)assert.equal(g.readGame(F.GAME,0,F.INFILTRATION),0)
    else if(port)assert.equal(g.act(F.PORT,1,0,0),1)
  }
  function step(cmd,a=0,b=0,c=0){
    assert.equal(sim.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
    load()
  }
  function advance(){
    if(ship(F.PAUSED))step(F.PAUSE_FLIGHT)
    step(F.ADVANCE,3600)
  }
  assert.equal(sim.startCampaign(seed,origin),1)
  for(const [index,site] of sites.entries()){
    step(F.SELECT,0)
    for(let i=0;i<50&&ship(F.UNDERWAY);i++)advance()
    step(F.PORT,1)
    if(index)step(F.JOB_ORDER,F.JOB_CLAIM,job(-1,F.JOB_ID))
    const target=job(F.JOB_HUNT,F.JOB_TARGET)&255
    const [x,z]=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(F.JOB_HUNT,k)*1e3))
    step(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_HUNT,F.JOB_ID))
    step(F.PORT)
    step(F.COURSE,x,z)
    for(let i=0;i<50&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(target,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==target)step(F.PURSUE,target)
      advance()
    }
    assert.equal(fleet(-1,F.FLEET_PENDING),target)
    const current=()=>[ship(F.SHIP_X),ship(F.SHIP_Z),read(F.WORLD_TICKS)]
    const before=current()
    assert.equal(fleet(-1,F.FLEET_SITE),site)
    if(!legacy)assert.equal(read(F.INFILTRATION),Number(site!==F.DECK))
    step(F.INTERCEPT)
    assert.equal(read(F.SITE),site)
    assert.deepEqual(current(),before)
    if(!index)assert.equal(read(F.CREW_COUNT),[3,2,12][origin])
    if(legacy){
      step(F.PLAN_ORDER,read(F.ACTIVE),F.MOVE)
      return
    }
    assert.equal(read(F.INFILTRATION),Number(site!==F.DECK))
    assert.equal(g.voyageAuto(),1)
    load()
    assert.equal(read(F.OUTCOME),F.VICTORY)
    step(F.RETURN_CREW)
    assert.equal(read(F.INFILTRATION),0)
    assert.equal(job(-1,F.JOB_RETURNING),1)
  }
}
route(g,58,F.START_SETTLERS,[F.SURFACE,F.ASTEROID])
route(g,42,F.START_COURIERS,[F.DECK])
route(g,13,F.START_FOUNDERS,[F.SURFACE])
if(process.argv[3])route(new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[3]))).exports,42,F.START_FOUNDERS,[F.DECK],true)
for(const [site,id] of [[F.SURFACE,0],[F.DECK,1],[F.ASTEROID,4]])for(let seed=0;seed<12;seed++){
  assert(g.startFormation(42,site,id))
  assert(g.restartApproach(seed,site,id))
  const data=save()
  assert.equal(read(F.INFILTRATION),1)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),0)
  restore(data,true)
  assert(g.exercise(),'exercise '+[site,seed])
  assert.equal(read(F.INFILTRATION),1)
}
console.log('Approach 18 Wasm: two successive commissions, three origins, 36 saved practice layouts'+(process.argv[3]?' and previous campaign checkpoints':''))
