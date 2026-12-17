import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const instance=file=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports
let g=instance(process.argv[2])
const expected=readFileSync('build/risk17.snapshots')
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(k,id=-1)=>g.readGame(F.JOB,id,k),fleet=(k,id=-1)=>g.readGame(F.FLEET,id,k)
const pending=()=>fleet(F.FLEET_PENDING)
const send=(command,a=0,b=0)=>assert.equal(g.act(command,a,b,0),1,'command '+[command,a,b]+' @'+read(F.WORLD_TICKS))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const restore=bytes=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restore(bytes.length),1)
}
let points=0,offset=0
function checkpoint(){
  const data=save()
  assert.ok(expected.subarray(offset,offset+data.length).equals(data),'native snapshot '+points)
  offset+=data.length
  points++
  g.start(73,F.ORBIT)
  restore(data)
  assert.ok(save().equals(data))
}
function run(onPause=()=>{}){
  for(let n=0;n<100;n++){
    if(!ship(F.UNDERWAY)||pending()>=0)return
    if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
    send(F.ADVANCE,3600)
    if(ship(F.PAUSED))onPause()
  }
  assert.fail('course stalled')
}
function sail(target,onPause){
  send(F.SELECT,target)
  run(onPause)
}
for (const seed of [5,42,43]) {
  assert.ok(g.startCampaign(seed,F.START_SETTLERS))
  sail(0)
  assert.equal(read(F.DOCKED),0)
  const before=save()
  send(F.PORT,1)
  const id=job(F.JOB_ID,F.JOB_DELIVERY),target=job(F.JOB_TARGET,F.JOB_DELIVERY)&255
  const risk=seed===42?1:3
  assert.equal(job(F.JOB_RATING,F.JOB_DELIVERY),risk)
  assert.equal(g.readGame(F.FORECAST,target,F.ROUTE_RISK),risk)
  assert.ok(save().equals(before))
  assert.equal(fleet(F.FLEET_VISIBLE,5),0)
  assert.equal(fleet(F.FLEET_X,5),-1)
  assert.equal(fleet(F.FLEET_BASE_X,5),-1)
  send(F.JOB_ORDER,F.JOB_ACCEPT,id)
  send(F.PORT,0)
  assert.equal(job(F.JOB_ROUTE_GRADED),1)
  const money=job(F.JOB_TOTAL)
  checkpoint()
  const pauses=[]
  let warningSave
  sail(target,()=>{
    if(pending()<0 && ship(F.UNDERWAY))warningSave=save()
    pauses.push(read(F.WORLD_TICKS))
    checkpoint()
  })
  const contact=pending(),end=read(F.WORLD_TICKS)
  assert.equal(job(F.JOB_RATING),risk)
  assert.equal(job(F.JOB_TOTAL),money)
  if(seed===42)assert.equal(contact,-1)
  else {
    assert.equal(contact,5)
    assert.equal(fleet(F.FLEET_SIZE,5),seed===5?2:6)
    assert.ok(pauses[0]<end)
    send(F.INTERCEPT)
    assert.ok(g.voyageAuto())
    assert.equal(read(F.OUTCOME),F.VICTORY)
    send(F.RETURN_CREW)
    checkpoint()
    assert.equal(fleet(F.FLEET_RESULT,5),F.VICTORY)
    if(seed===43){
      restore(warningSave)
      assert.equal(read(F.WORLD_TICKS),13213)
      send(F.COURSE,-18000,-18000)
      run()
      assert.equal(pending(),-1)
      sail(target)
      assert.equal(pending(),-1)
      assert.equal(read(F.DOCKED),target)
      assert.equal(read(F.WORLD_TICKS),23223)
      assert.equal(job(F.JOB_TOTAL),money)
      send(F.PORT,1)
      send(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.REWARDS),money)
    }
    if(seed===5){
      run()
      assert.equal(read(F.DOCKED),target)
      assert.equal(job(F.JOB_TOTAL),money)
      send(F.PORT,1)
      send(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.REWARDS),money)
      send(F.PORT,0)
      for(let d=0;d<7;d++){
        send(F.CAMP)
        while(read(F.CAMP_TICKS)>0)send(F.ADVANCE,3600)
        assert.equal(pending(),-1)
        if(d<3)assert.equal(fleet(F.FLEET_RESULT,5),F.VICTORY)
        const data=save()
        restore(data)
        assert.ok(save().equals(data))
      }
      assert.equal(fleet(F.FLEET_RESULT,5),F.ONGOING)
    }
  }
  // An ordinary traveller taking the identical course sees the same ship
  // on the same tick, even though no parcel has been loaded.
  restore(before)
  const plain=[]
  sail(target,()=>plain.push(read(F.WORLD_TICKS)))
  assert.deepEqual(plain,pauses)
  assert.equal(pending(),contact)
  assert.equal(read(F.WORLD_TICKS),end)
}
assert.equal(offset,expected.length)
g.start(10,F.GALAXY)
sail(0)
send(F.DESCEND)
sail(1)
assert.equal(read(F.DOCKED),1)
send(F.PORT,1)
assert.equal(job(F.JOB_RATING,F.JOB_DELIVERY),3)
send(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID,F.JOB_DELIVERY))
const total=job(F.JOB_TOTAL)
send(F.PORT,0)
let warning=false
sail(5,()=>{if(pending()<0&&ship(F.UNDERWAY))warning=true})
assert.ok(warning)
assert.equal(pending(),4)
send(F.AVOID)
run()
assert.equal(read(F.DOCKED),5)
send(F.PORT,1)
send(F.JOB_ORDER,F.JOB_CLAIM,job(F.JOB_ID))
assert.equal(read(F.REWARDS),total)
if(process.argv[3]){
  const current=g
  g=instance(process.argv[3])
  g.start(3,F.GALAXY)
  send(F.SELECT,0)
  send(F.ADVANCE,250)
  send(F.PORT,1)
  send(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID,F.JOB_DELIVERY))
  const old=save(),tariff=job(F.JOB_TOTAL)
  g=current
  restore(old)
  assert.equal(job(F.JOB_ROUTE_GRADED),0)
  assert.equal(job(F.JOB_RATING),3)
  assert.equal(job(F.JOB_TOTAL),tariff)
  sail(2)
  send(F.PORT,1)
  send(F.JOB_ORDER,F.JOB_CLAIM,job(F.JOB_ID))
  assert.equal(read(F.REWARDS),tariff)
  console.log('legacy delivery paid',tariff)
}
console.log('17 risk: '+points+' native snapshots, unsigned control, encounters, wildlife, settlement and base recovery')
