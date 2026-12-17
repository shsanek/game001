import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const tape=readFileSync('build/hull.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const hull=(key,id=-1)=>g.readGame(F.HULL,id,key)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let held=false,full=false
g.start(42,F.GALAXY)
for(const [step,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  assert.equal(cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command at '+step)
  if(ok&&cmd===F.DIALOGUE)held=!!a
  const data=save(),port=read(F.PORT_OPEN)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+step)
  g.start(73,F.ORBIT)
  assert.equal(g.restore(data.length),1,'restore at '+step)
  assert.deepEqual(save(),data)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
  if(held)assert.equal(g.act(F.DIALOGUE,1,0,0),1)
  assert.equal(read(F.ROSTER_COUNT)+hull(F.HULL_FREE),read(F.ROSTER_LIMIT))
  if(data[4]===36&&read(F.ROSTER_COUNT)===24){
    assert.equal(read(F.CREW_COUNT),12)
    assert.equal(g.readGame(F.PERSON,0,F.PERSON_ID),23)
    assert.equal(g.readGame(F.STUDIES,23,F.STUDY_KNOWN),1)
    assert.equal(hull(F.MODULE_INSTALLED,F.QUARTERS),1)
    full=true
  }
}
assert.ok(full)
assert.equal(hull(F.HULL_SPENT),120)
assert.equal(hull(F.MODULE_INSTALLED,F.INFIRMARY),0)
console.log('13A Wasm: '+tape.length+' snapshots match C++ with purchases, payroll, 24 seats, order and battle')

// Same route with and without quarters. Until a new seat is used, only
// the roster capacity, cash, outlay, module mask and fitting total differ.
if(process.argv.includes('--stress')){
  const twin=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  let checks=0,fights=0,deaths=0,ships=0
  const compare=()=>{
    const bytes=save(),control=Buffer.from(new Uint8Array(twin.memory.buffer,twin.savePtr(),twin.saveSize()))
    assert.equal(bytes.length,control.length)
    const changes=[]
    for(let i=0;i<bytes.length-4;i+=4){
      const diff=bytes.readInt32LE(i)-control.readInt32LE(i)
      if(diff)changes.push(diff)
    }
    assert.deepEqual(changes,[4,-120,120,1,120])
    g.start(73,F.ORBIT)
    assert.equal(g.restore(bytes.length),1)
    assert.deepEqual(save(),bytes)
    checks++
  }
  function both(cmd,a=0,b=0,c=0){
    const apply=x=>cmd===-1?x.voyageAuto():x.act(cmd,a,b,c)
    const result=apply(g)
    assert.equal(result,apply(twin))
    return result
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
    g.start(seed,F.GALAXY)
    twin.start(seed,F.GALAXY)
    if(!go(0,false))continue
    assert.ok(both(F.PORT,1))
    assert.ok(g.act(F.INSTALL,F.QUARTERS,0,0))
    assert.ok(both(F.PORT));compare()
    ships++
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
  console.log('13A paired ships: '+ships+' installations in 64 worlds, '+checks+' restores, '+fights+' battles, '+deaths+' losses, only 5 words changed')
}
