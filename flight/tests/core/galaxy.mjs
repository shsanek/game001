import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const expected=readFileSync('build/galaxy.snapshots')
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const band=(i,k)=>g.readGame(F.FLEET,i,k),star=(i,k)=>g.readGame(F.SYSTEM,i,k)
const send=(command,a=0,b=0)=>assert.equal(g.act(command,a,b,0),1)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const resume=()=>send(F.PAUSE_FLIGHT,0)
const stop=()=>send(F.ADVANCE,3600)
let cursor=0,count=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.ok(save().equals(data))
}
function checkpoint(){
  const data=save()
  assert.ok(data.equals(expected.subarray(cursor,cursor+data.length)),'Native / Wasm mismatch at '+count)
  g.start(73,F.ORBIT)
  load(data)
  cursor+=data.length
  count++
  return data
}
function transfer(id){
  send(F.TRANSFER,id)
  if(ship(F.PAUSED))resume()
  stop()
  assert.equal(read(F.SYSTEM_ID),id)
  assert.equal(ship(F.PAUSED),1)
}
function resolve(){
  assert.equal(g.voyageAuto(),1)
  send(F.RETURN_CREW)
}
g.start(42,F.GALAXY)
checkpoint()
send(F.PAUSE_FLIGHT,1)
send(F.TRANSFER,1)
resume()
send(F.ADVANCE,97)
send(F.PAUSE_FLIGHT,1)
checkpoint()
resume()
send(F.ADVANCE,read(F.TRANSIT_TOTAL)-read(F.TRANSIT_TICKS)-1)
checkpoint()
stop()
const arrival=checkpoint()
send(F.SELECT,1);resume();stop();resume();stop()
send(F.INTERCEPT)
checkpoint()
resolve()
checkpoint()
transfer(0);transfer(1)
checkpoint()
load(arrival)
send(F.COURSE,3450,-39900);resume();stop()
send(F.INVESTIGATE,3);resume();stop()
send(F.INTERCEPT)
send(F.RETREAT,read(F.ACTIVE))
resolve()
checkpoint()
transfer(0);transfer(1)
checkpoint()
load(arrival)
send(F.COURSE,-30595,46139)
for(let i=0;i<8;i++){
  if(band(-1,F.FLEET_PENDING)>=0){
    send(F.INTERCEPT)
    if(read(F.SITE)===F.ASTEROID)break
    send(F.RETREAT,read(F.ACTIVE))
    resolve()
  }
  resume();stop()
}
checkpoint()
g.start(0xffffffff,F.GALAXY)
send(F.COURSE,1000000000,-1000000000)
send(F.ADVANCE,12);send(F.TRANSFER,6);send(F.ADVANCE,80)
checkpoint()
assert.equal(cursor,expected.length)
console.log('Galaxy: '+count+' C++ single-step / Wasm batched snapshots identical')
if(process.argv.includes('--stress')){
  let checks=0,fights=0,dockings=0,flights=0
  function verify(){load(save());checks++}
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    for(let id=1;id<=read(F.SYSTEMS)&&read(F.ROSTER_COUNT);id++){
      const target=id%read(F.SYSTEMS),duration=star(target,F.DURATION)
      const ticks=read(F.WORLD_TICKS)
      send(F.TRANSFER,target)
      if(ship(F.PAUSED))resume()
      send(F.ADVANCE,Math.floor(duration/2))
      verify();stop();verify()
      assert.equal(read(F.WORLD_TICKS),ticks+duration)
      assert.equal(read(F.SYSTEM_ID),target)
      flights++
      const port=(seed+id)%read(F.TILES)
      send(F.SELECT,port)
      for(let step=0;step<40&&read(F.ROSTER_COUNT);step++){
        if(band(-1,F.FLEET_PENDING)>=0){
          verify();send(F.INTERCEPT);verify();resolve();verify();fights++
        }else if(ship(F.PAUSED))resume()
        else if(ship(F.UNDERWAY))send(F.ADVANCE,180)
        else break
      }
      if(!read(F.ROSTER_COUNT))break
      assert.equal(read(F.DOCKED),port)
      send(F.PORT,1);send(F.PORT,0);verify();dockings++
    }
  }
  console.log('Galaxy stress: 64 seeds, '+flights+' transfers, '+dockings+' dockings, '+checks+' restores, '+fights+' battles')
}
