import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const expected=readFileSync('build/jobs.snapshots')
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const job=(key,id=-1)=>g.readGame(F.JOB,id,key)
const send=(command,a=0,b=0)=>assert.equal(g.act(command,a,b,0),1)
const order=(action,id=job(F.JOB_ID))=>send(F.JOB_ORDER,action,id)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
let count=0,cursor=0,loads=0
function load(data){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.ok(save().equals(data))
  loads++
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
function reject(action,id){
  const before=save()
  assert.equal(g.act(F.JOB_ORDER,action,id,0),0)
  assert.ok(save().equals(before))
}
function newGame(seed=42){
  g.start(seed,F.GALAXY)
  send(F.SELECT,0);send(F.ADVANCE,250);send(F.PORT,1)
}
newGame()
order(F.JOB_ACCEPT,1)
for(let i=0;i<3;i++)send(F.HIRE,i)
checkpoint()
send(F.COURSE,Math.round(job(F.JOB_X)*1000),Math.round(job(F.JOB_Z)*1000))
send(F.ADVANCE,3600);checkpoint()
send(F.PURSUE,0);send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600)
checkpoint();send(F.INTERCEPT)
const battle=checkpoint()
assert.equal(g.voyageAuto(),1);checkpoint()
send(F.RETURN_CREW);checkpoint()
send(F.SELECT,0);send(F.PAUSE_FLIGHT);send(F.ADVANCE,600);send(F.PORT,1)
checkpoint();send(F.PORT,1)
order(F.JOB_CLAIM)
checkpoint()
send(F.PORT,1);reject(F.JOB_CLAIM,1)
load(battle);send(F.RETREAT,read(F.ACTIVE));assert.equal(g.voyageAuto(),1)
send(F.RETURN_CREW);checkpoint()
newGame();order(F.JOB_ACCEPT,2);checkpoint()
send(F.SELECT,2);send(F.ADVANCE,300);send(F.PORT,1)
order(F.JOB_CLAIM);checkpoint()
newGame();order(F.JOB_DECLINE,1);order(F.JOB_MORE,2);order(F.JOB_EARLY,2)
checkpoint();send(F.PORT,1)
if(job(F.JOB_ID,1)>0)order(F.JOB_MORE,2)
order(F.JOB_ACCEPT,3);order(F.JOB_CANCEL)
checkpoint();send(F.CAMP);send(F.ADVANCE,3600);send(F.ADVANCE,2700)
send(F.PORT,1);checkpoint()
assert.equal(cursor,expected.length)
console.log('11A: '+count+' C++ and Wasm snapshots identical')

function passage(star){
  send(F.TRANSFER,star)
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,52);load(save())
  send(F.ADVANCE,3600)
  assert.equal(read(F.SYSTEM_ID),star)
}
function arrive(port){
  send(F.SELECT,port)
  for(let i=0;i<100;i++){
    if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
      send(F.INTERCEPT);assert.equal(g.voyageAuto(),1)
      send(F.RETURN_CREW)
    }else if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
    else if(ship(F.UNDERWAY))send(F.ADVANCE,75)
    else break
  }
  assert.equal(read(F.DOCKED),port)
  load(save())
  send(F.PORT,1)
}
newGame()
order(F.JOB_ACCEPT,3)
const remote=job(F.JOB_GOAL),value=job(F.JOB_TOTAL)
assert.ok((remote>>16)>0)
send(F.PORT,0)
passage(remote>>16)
arrive(remote&255)
assert.equal(job(F.JOB_ACTION),F.JOB_COLLECT)
reject(F.JOB_CLAIM,3)
const choice=save()
order(F.JOB_DONATE)
assert.equal(job(F.JOB_ID),-1)
assert.equal(job(F.JOB_RELATIONS),65)
assert.equal(job(F.JOB_RENOWN),-200)
load(choice)
send(F.PORT,1)
order(F.JOB_COLLECT)
assert.equal(job(F.JOB_GOAL),job(F.JOB_CLIENT))
reject(F.JOB_DONATE,3);reject(F.JOB_COLLECT,3);reject(F.JOB_CLAIM,3)
send(F.PORT,0)
passage(0);arrive(0)
order(F.JOB_CLAIM);reject(F.JOB_CLAIM,3)
assert.equal(read(F.REWARDS),value)
console.log('11A archive: remote dock, both outcomes, return and single payment OK')

const ratings=new Set(),results=new Set()
for(let seed=0;seed<(process.argv.includes('--stress')?512:24);seed++){
  newGame(seed)
  for(let i=0;i<=F.JOB_ARCHIVE;i++){
    const get=k=>job(k,i)
    const rating=get(F.JOB_RATING),danger=get(F.JOB_DIFFICULTY),pay=get(F.JOB_DANGER_PAY)
    ratings.add(rating)
    assert.ok(danger>=[0,.7,.95,1.05][rating] && danger<=[0,.85,1.05,1.35][rating])
    assert.ok(pay>=[0,.62,.93,1.19][rating] && pay<=[0,.82,1.07,1.48][rating])
    const price=Math.round(get(F.JOB_BASE)*get(F.JOB_RATE)*pay*get(F.JOB_FAME_PAY))
    assert.equal(get(F.JOB_TOTAL),price)
    const id=get(F.JOB_ID)
    for(let n=0;n<3 && get(F.JOB_ID)>0;n++){
      order(n%2?F.JOB_EARLY:F.JOB_MORE,id)
      results.add(job(F.JOB_EVENT,0))
      assert.equal(read(F.REWARDS),0)
      load(save())
      send(F.PORT,1)
    }
    reject(F.JOB_ACCEPT,id)
  }
}
assert.deepEqual([...ratings].sort(),[1,2,3])
assert.equal(results.size,3)
console.log('11A: all danger bands and negotiation outcomes, '+loads+' validated restores')

// Same group index, different UID. A victory in another system must never
// allow collection from the issuer of the current contract.
newGame()
order(F.JOB_ACCEPT,1)
const target=job(F.JOB_TARGET)
send(F.PORT,0)
passage(1)
arrive(1)
assert.equal(g.readGame(F.FLEET,0,F.FLEET_RESULT),F.VICTORY)
assert.equal(job(F.JOB_TARGET),target)
assert.equal(job(F.JOB_RETURNING),0)
reject(F.JOB_CLAIM,1)
order(F.JOB_CANCEL,1)
send(F.PORT,0)
passage(0)
assert.equal(g.readGame(F.FLEET,0,F.FLEET_CONTRACT),-1)
assert.equal(g.readGame(F.FLEET,0,F.FLEET_RESULT),F.ONGOING)
console.log('11A: remote patrol is independent, cancellation unbinds the correct vessel')
