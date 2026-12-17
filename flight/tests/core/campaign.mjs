import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const states=readFileSync('build/campaign.snapshots')
const snapshot=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const act=(cmd,i=0,b=0)=>assert.equal(g.act(cmd,i,b,0),1)
let cursor=0,count=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(snapshot(),data)
}
function checkpoint(){
  const data=snapshot()
  assert.ok(data.equals(states.subarray(cursor,cursor+data.length)),'Native / Wasm mismatch at '+count)
  g.start(73,F.ORBIT)
  load(data)
  cursor+=data.length
  count++
  return data
}
g.start(42,F.CAMPAIGN)
const origin=checkpoint()
act(F.PAUSE_FLIGHT,1)
act(F.COURSE,1000000000,-1000000000)
act(F.PAUSE_FLIGHT,0)
act(F.COURSE,0,-30000)
act(F.ADVANCE,128)
checkpoint()
act(F.ADVANCE,172)
act(F.COURSE,45000,-46000)
act(F.ADVANCE,700)
act(F.INVESTIGATE,3)
act(F.ADVANCE,200)
checkpoint()
act(F.COURSE,412350,-715820)
act(F.ADVANCE,3600)
act(F.ADVANCE,3500)
checkpoint()
load(origin)
act(F.REORDER,0,2)
act(F.PREPARE,1,F.BACKUP)
checkpoint()
load(origin)
act(F.SELECT,0)
act(F.ADVANCE,3600)
act(F.PAUSE_FLIGHT,0)
act(F.ADVANCE,3600)
act(F.INTERCEPT)
checkpoint()
assert.equal(g.voyageAuto(),1)
checkpoint()
act(F.RETURN_CREW)
checkpoint()
act(F.PAUSE_FLIGHT,0)
act(F.ADVANCE,3600)
act(F.ADVANCE,2532)
checkpoint()
g.start(0xffffffff,F.CAMPAIGN)
checkpoint()
assert.equal(cursor,states.length)
console.log('Campaign: '+count+' C++ single-step / Wasm batched snapshots identical')
if(process.argv.includes('--stress')){
  const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
  let checks=0,fights=0
  const verify=()=>{load(snapshot());++checks}
  for(let seed=0;seed<80;seed++){
    g.start(seed,F.CAMPAIGN)
    for(let leg=0;leg<10&&read(F.ROSTER_COUNT);leg++){
      g.act(F.SELECT,(seed+leg)%read(F.TILES),0,0)
      for(let i=0;i<50;i++){
        verify()
        if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
          act(F.INTERCEPT)
          verify()
          assert.equal(g.voyageAuto(),1)
          fights++
          verify()
          act(F.RETURN_CREW)
          verify()
          if(!read(F.ROSTER_COUNT))break
        }else if(ship(F.PAUSED))act(F.PAUSE_FLIGHT,0)
        else if(ship(F.UNDERWAY))act(F.ADVANCE,180)
        else break
      }
      if(!read(F.ROSTER_COUNT))break
      verify()
      g.act(F.ADVANCE,350,0,0)
      verify()
    }
  }
  console.log('Campaign stress: 80 seeds, '+checks+' restores, '+fights+' battles')
}
