// Browser Wasm only. The optional module is the build before port demand.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
let g=current,loads=0,stale=0,legacy=0
const job=(key,id=-1)=>g.readGame(F.JOB,id,key)
const story=(key,id=-1)=>g.readGame(F.STORY,id,key)
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args+' in '+read(F.WORLD_SEED))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const deny=(...args)=>{
  const raw=save()
  assert.equal(g.act(...args),0)
  assert.deepEqual(save(),raw)
  stale++
}
function load(raw=save()){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(raw)
  assert.equal(g.restoreCampaign(raw.length,F.GALAXY),raw[4])
  assert.deepEqual(save(),raw)
  send(F.PORT,1)
  ++loads
}
function tick(){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,3600)
}
function sail(port){
  send(F.SELECT,port)
  for(let n=0;n<40&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(F.DOCKED),port)
  send(F.PORT,1)
}
function start(seed,origin=0,port=0,system=0){
  assert.ok(g.startCampaign(seed,origin))
  if(system){
    send(F.TRANSFER,system)
    for(let n=0;n<40&&read(F.DESTINATION)>=0;n++)tick()
    assert.equal(read(F.SYSTEM_ID),system)
  }
  sail(port)
}
function camp(){
  send(F.PORT);send(F.CAMP)
  while(read(F.CAMP_TICKS))tick()
  send(F.PORT,1)
}
const all=[0,1,2,3,4,5,6]
const offers=()=>all.filter(i=>job(F.JOB_ID,i)>0)
const quote=i=>[F.JOB_ID,F.JOB_KIND,F.JOB_CLIENT,F.JOB_TARGET,F.JOB_DISTRICT,F.JOB_TOTAL,F.JOB_DUE,F.JOB_ADVANCE,F.JOB_RATING].map(k=>job(k,i))
const board=()=>[...offers().map(i=>[job(F.JOB_NEED,i),...quote(i)]),job(F.JOB_TIP_PORT),job(F.JOB_TIP_KIND)]
const counts=all.map(()=>0)
for(const seed of [...Array.from({length:128},(_,i)=>i),0x80000000,0xffffffff]){
  let first
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    start(seed,origin)
    const raw=save(),row=board(),available=offers()
    assert.deepEqual(save(),raw)
    assert.ok(available.length>0&&available.length<=2)
    if(first)assert.deepEqual(available,first)
    first=available
    for(const i of available){
      assert.ok(job(F.JOB_TOTAL,i)>0&&job(F.JOB_NEED,i)>0)
      assert.equal(g.readGame(F.REPUTATION,i,F.REP_ACCESS),1)
      if(!i)assert.ok(job(F.JOB_HUNT_TICKS,i)>0&&job(F.JOB_HUNT_DISTANCE,i)<=14)
      counts[i]++
    }
    load(raw)
    assert.deepEqual(board(),row)
    assert.deepEqual(raw,save())
    for(const [kind,id] of [1,2,3,1500000001,1700000001,1850000001,2000000001,2070000001].entries()){
      if(available.includes(kind))continue
      assert.equal(job(F.JOB_NEED,kind),-1)
      for(const action of [F.JOB_ACCEPT,F.JOB_MORE,F.JOB_DECLINE])deny(F.JOB_ORDER,action,id)
    }
    for(const kind of available.slice().reverse()){
      const id=job(F.JOB_ID,kind)
      send(F.JOB_ORDER,F.JOB_DECLINE,id)
      deny(F.JOB_ORDER,F.JOB_ACCEPT,id)
      assert.ok(offers().every(i=>available.includes(i)&&i!==kind))
    }
    assert.deepEqual(offers(),[])
  }
}
assert.ok(counts.every(Boolean))
console.log('390 starts by kind',counts)
for(const [kind,seed,lead] of [[0,11,0],[1,15,1],[2,30,5],[3,1,2],[4,7,4],[5,4,3],[6,17,5]]){
  start(seed)
  const id=job(F.JOB_ID,kind)
  assert.ok(id>0)
  assert.equal(play(g,F,lead,kind),id)
  assert.equal(story(F.STORY_OFFERED,lead),1)
  assert.equal(story(F.STORY_SOURCE,lead),id)
  deny(F.JOB_ORDER,F.JOB_CLAIM,id)
  load()
  for(let day=0;day<3;day++){
    if(kind>=F.JOB_DOWNLOAD)assert.equal(job(F.JOB_ID,kind),-1)
    assert.equal(story(F.STORY_OFFERED,lead),1)
    assert.equal(story(F.STORY_SOURCE,lead),id)
    camp()
  }
  load()
  assert.equal(story(F.STORY_OFFERED,lead),1)
  console.log('paid',seed,kind,lead,'day',read(F.WORLD_DAY),'credits',read(F.CREDITS))
}
start(1,0,4)
assert.deepEqual(offers(),[])
assert.equal(job(F.JOB_TIP_PORT),F.TILE<<8|1)
assert.equal(job(F.JOB_TIP_KIND),F.JOB_DELIVERY)
const tip=board()
load()
assert.deepEqual(board(),tip)
// Follow the lead in real time. The neighbor still needs a carrier on
// arrival. Its quote belongs to the new day, not the port we left.
send(F.PORT)
sail(tip[0]&255)
const pickup=job(F.JOB_ID,tip[1])
assert.ok(pickup>0)
assert.equal(job(F.JOB_TOTAL,tip[1]),279)
assert.equal(job(F.JOB_TARGET,tip[1]),F.TILE<<8)
send(F.JOB_ORDER,F.JOB_ACCEPT,pickup)
send(F.PORT)
sail(0)
send(F.JOB_ORDER,F.JOB_CLAIM,pickup)
assert.equal(read(F.REWARDS),279)
deny(F.JOB_ORDER,F.JOB_CLAIM,pickup)
console.log('lead paid',read(F.REWARDS),'day',read(F.WORLD_DAY))
// A buyer's need cannot supply an exhausted batch.
start(15)
const kind=job(F.JOB_PRODUCT,F.JOB_DELIVERY)
assert.equal(kind,F.PHYTOGEL)
const shipment=job(F.JOB_ID,F.JOB_DELIVERY)
const trade=k=>g.readGame(F.TRADE,16*(kind+1),k)
while(trade(F.STOCK)>0){
  send(F.BUY_CARGO,64+kind,trade(F.BUY_PRICE),trade(F.STOCK))
  send(F.SELL_CARGO,0,g.readGame(F.CARGO,0,F.SERIAL))
}
assert.equal(job(F.JOB_ID,F.JOB_DELIVERY),-1)
deny(F.JOB_ORDER,F.JOB_ACCEPT,shipment)
load()
assert.equal(job(F.JOB_ID,F.JOB_DELIVERY),-1)
if(process.argv[2]){
  const old=instance(process.argv[2])
  for(const origin of [0,1,2])for(const kind of all){
    g=old
    start(17,origin)
    const terms=quote(kind)
    assert.ok(terms[0]>0)
    send(F.JOB_ORDER,F.JOB_ACCEPT,terms[0])
    const bytes=save()
    load(bytes)
    assert.deepEqual(quote(-1),terms)
    assert.equal(job(F.JOB_TIP_PORT),-1)
    deny(F.JOB_ORDER,F.JOB_ACCEPT,terms[0])
    camp()
    load()
    assert.deepEqual(quote(-1),terms)
    send(F.JOB_ORDER,F.JOB_CANCEL,terms[0])
    deny(F.JOB_ORDER,F.JOB_ACCEPT,terms[0])
    legacy++
  }
}
console.log({loads,stale,legacy})
