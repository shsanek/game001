import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const module=new WebAssembly.Module(readFileSync(process.argv[2]))
const g=new WebAssembly.Instance(module).exports
const tape=readFileSync('build/yard.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const hull=()=>g.readGame(F.HULL,-1,F.HULL_ID)
const yard=(id,key)=>g.readGame(F.YARD,id,key)
const save=(x=g)=>Buffer.from(new Uint8Array(x.memory.buffer,x.savePtr(),x.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
const resume=data=>{
  g.start(73,F.ORBIT)
  assert.ok(g.restore(data.length))
  assert.deepEqual(save(),data)
}
let held=false,deals=0
for(const [step,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  if(cmd===-2){g.start(a,F.GALAXY);held=false}
  const before=save()
  const cash=yard(a,F.YARD_BALANCE),room=yard(a,F.YARD_CAPACITY)
  if(cmd===F.BUY_HULL&&ok){
    assert.equal(yard(a,F.YARD_BLOCK),F.YARD_READY)
    assert.equal(yard(a,F.YARD_SERIAL),b)
    assert.equal(cash,read(F.CREDITS)-yard(a,F.YARD_COST)-yard(a,F.YARD_DEBT))
  }
  assert.equal(cmd===-2?1:cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command at '+step)
  if(ok&&cmd===F.DIALOGUE)held=!!a
  const data=save(),port=read(F.PORT_OPEN)
  if(!ok)assert.deepEqual(data,before)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+step)
  resume(data)
  if(port)send(F.PORT,1)
  if(held)send(F.DIALOGUE,1)
  if(cmd===F.BUY_HULL&&ok){
    assert.equal(hull(),a)
    assert.equal(yard(a,F.YARD_SERIAL),b+1)
    assert.equal(read(F.ROSTER_LIMIT),room)
    assert.equal(read(F.CREDITS),cash)
    deals++
  }
}
assert.equal(deals,3)
assert.equal(hull(),F.ARGOS)
assert.equal(read(F.ROSTER_COUNT),28)
assert.equal(read(F.CREW_COUNT),12)
assert.equal(read(F.CREDITS),59)

// Two injured founders, two occupied beds, a queued repair and both
// installed modules. Nothing about the exchange may discharge a patient.
g.start(3,F.GALAXY)
send(F.TRANSFER,1);send(F.ADVANCE,3600);send(F.SELECT,1)
for(let i=0;i<2;i++){send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600)}
send(F.INTERCEPT);assert.ok(g.voyageAuto());send(F.RETURN_CREW)
const patients=[]
for(let i=0;i<read(F.ROSTER_COUNT)&&patients.length<2;i++){
  const id=g.readGame(F.PERSON,i,F.PERSON_ID)
  if(g.readGame(F.WARD,id,F.WARD_ELIGIBLE)){
    send(F.BERTH,id,patients.length)
    patients.push(id)
  }
}
assert.equal(patients.length,2)
const serial=g.readGame(F.CARGO,0,F.SERIAL),wear=g.readGame(F.CARGO,0,F.CONDITION)
send(F.REPAIR_CARGO,serial)
send(F.PORT,1);send(F.INSTALL,F.INFIRMARY);send(F.INSTALL,F.QUARTERS)
send(F.BUY_HULL,F.SWIFT)
resume(save())
for(const [bed,id] of patients.entries()){
  assert.equal(g.readGame(F.WARD,bed,F.WARD_PATIENT),id)
  assert.equal(g.readGame(F.WARD,id,F.WARD_EXTRA),1)
}
assert.equal(read(F.ROSTER_LIMIT),16)
assert.equal(g.readGame(F.CARGO,0,F.SERIAL),serial)
assert.equal(g.readGame(F.CARGO,0,F.IN_REPAIR),1)
assert.equal(g.readGame(F.CARGO,0,F.CONDITION),wear)
send(F.TRANSFER,0)
if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
send(F.ADVANCE,3600)
assert.equal(g.readGame(F.CARGO,0,F.CONDITION),wear+3)
assert.equal(g.readGame(F.CARGO,0,F.IN_REPAIR),0)
console.log('14A Wasm: '+tape.length+' snapshots match C++, 28 aboard, two occupied beds on the new hull')

// Identical campaigns, only one of them switches hulls. Detect even a
// single extra RNG draw, item, tick or course increment across reloads.
if(process.argv.includes('--stress')){
  const control=new WebAssembly.Instance(module).exports
  let checks=0,fights=0,deaths=0,trades=0
  function both(cmd,a=0,b=0,c=0){
    const apply=x=>cmd===-1?x.voyageAuto():x.act(cmd,a,b,c)
    const result=apply(g)
    assert.equal(result,apply(control))
    return result
  }
  function compare(){
    const snapshot=save(),baseline=save(control)
    assert.equal(snapshot.length,baseline.length)
    const diff=[]
    for(let i=0;i<snapshot.length-4;i+=4){
      const delta=snapshot.readInt32LE(i)-baseline.readInt32LE(i)
      if(delta)diff.push(delta)
    }
    assert.deepEqual(diff,[-8,200,1000,800,1,1])
    resume(snapshot)
    checks++
  }
  function go(port,ready){
    assert.ok(both(F.SELECT,port))
    for(let attempt=0;attempt<48&&read(F.ROSTER_COUNT);attempt++){
      if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
        const n=read(F.ROSTER_COUNT)
        assert.ok(both(F.INTERCEPT));if(ready)compare()
        assert.ok(both(-1));if(ready)compare()
        assert.ok(both(F.RETURN_CREW));if(ready)compare()
        if(ready){fights++;deaths+=n-read(F.ROSTER_COUNT)}
      }else if(read(F.DOCKED)>=0)return true
      else if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(both(F.PAUSE_FLIGHT))
      else {assert.ok(both(F.ADVANCE,250));if(ready)compare()}
    }
    return false
  }
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY);control.start(seed,F.GALAXY)
    if(!go(0,false))continue
    assert.ok(both(F.PORT,1))
    assert.ok(both(F.INSTALL,F.QUARTERS))
    assert.ok(both(F.INSTALL,F.INFIRMARY))
    assert.ok(both(F.JOB_ORDER,F.JOB_ACCEPT,1))
    assert.ok(both(F.DIALOGUE,1))
    assert.ok(both(F.CRAFT,F.CRAFT_CELL,-1))
    assert.ok(both(F.STUDY,g.readGame(F.PERSON,0,F.PERSON_ID)))
    send(F.BUY_HULL,F.SWIFT)
    assert.ok(both(F.DIALOGUE));assert.ok(both(F.PORT));compare()
    trades++
    for(let leg=0;leg<5&&read(F.ROSTER_COUNT);leg++){
      assert.ok(both(F.PORT,1))
      both(F.HIRE,leg)
      assert.ok(both(F.PORT))
      both(F.STUDY,g.readGame(F.PERSON,0,F.PERSON_ID))
      both(F.REORDER,0,read(F.ROSTER_COUNT)-1)
      if(leg%2===0){
        assert.ok(both(F.TRANSFER,(read(F.SYSTEM_ID)+1)%7))
        if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(both(F.PAUSE_FLIGHT))
        assert.ok(both(F.ADVANCE,3600));compare()
      }
      if(!go((seed+leg*5)%9,true))break
    }
  }
  console.log('14A paired worlds: '+trades+' exchanges, '+checks+' restores, '+fights+' battles, '+deaths+' losses, only 6 words changed')
}
