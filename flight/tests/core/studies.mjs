import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const tape=readFileSync('build/studies.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const study=(id,key)=>g.readGame(F.STUDIES,id,key)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let held=false
for(const [step,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  if(cmd===-2){g.start(42,F.GALAXY);held=false}
  else assert.equal(cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command at '+step)
  if(ok&&cmd===F.DIALOGUE)held=!!a
  const data=save(),port=read(F.PORT_OPEN)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+step)
  g.start(73,F.ORBIT)
  assert.equal(g.restore(data.length),1,'restore at '+step)
  assert.deepEqual(save(),data)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
  if(held)assert.equal(g.act(F.DIALOGUE,1,0,0),1)
}
assert.equal(read(F.ROSTER_COUNT),20)
assert.equal(g.readGame(F.PERSON,19,F.PERSON_ID),0)
assert.equal(study(0,F.STUDY_KNOWN),3)
assert.equal(study(19,F.STUDY_KNOWN),1)
assert.equal(g.readGame(F.WORKSHOP,-1,F.CRAFT_SPEED),10)

// A forged identity, duplicate record or impossible active course must
// reject the entire snapshot even with a recomputed outer checksum.
g.start(42,F.GALAXY)
const empty=save()
assert.equal(g.act(F.STUDY,0,0,0),1)
const first=save()
const base=first.findIndex((byte,i)=>byte!==empty[i])
assert.ok(base>0&&base%4===0)
assert.equal(g.act(F.STUDY,1,0,0),1)
const current=save()
const stride=4*(F.STUDY_COUNT+2)
assert.equal(current.readInt32LE(base+stride),1)
const corrupt=[[0,77],[0,1],[4,F.STUDY_COUNT],[4,F.STUDY_ASSEMBLY],[8,-10],[8,18000],[12,100],[stride*2+8,1]]
for(const [offset,value] of corrupt){
  const copy=Buffer.from(current)
  copy.writeInt32LE(value,base+offset)
  copy.writeUInt32LE(copy.subarray(0,-4).reduce(hash,2166136261),copy.length-4)
  new Uint8Array(g.memory.buffer,g.savePtr(),copy.length).set(copy)
  assert.equal(g.restore(copy.length),0)
  assert.deepEqual(save(),current)
}
console.log('12B Wasm: '+tape.length+' snapshots match C++, '+corrupt.length+' corrupt records rejected')

// Compare the entire world to a twin with no lessons. With no workshop
// jobs the only permitted differences are the school and outer checksum.
if(process.argv.includes('--stress')){
  const twin=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
  const tail=current.length-base,n=read(F.ROSTER_LIMIT)*stride
  let checks=0,fights=0,deaths=0,lessons=0
  const both=(cmd,a=0,b=0,c=0)=>{
    const call=x=>cmd===-1?x.voyageAuto():x.act(cmd,a,b,c)
    const result=call(g)
    assert.equal(result,call(twin))
    return result
  }
  function compare(){
    const snapshot=save(),control=Buffer.from(new Uint8Array(twin.memory.buffer,twin.savePtr(),twin.saveSize()))
    const school=snapshot.length-tail
    assert.ok(control.subarray(0,school).equals(snapshot.subarray(0,school)))
    assert.ok(control.subarray(school+n,-4).equals(snapshot.subarray(school+n,-4)))
    g.start(73,F.ORBIT)
    assert.equal(g.restore(snapshot.length),1)
    assert.deepEqual(save(),snapshot)
    checks++
  }
  function enroll(){
    for(let i=0;i<read(F.ROSTER_COUNT);i++){
      const id=g.readGame(F.PERSON,i,F.PERSON_ID)
      if(study(id,F.STUDY_ACTIVE)!==-1)continue
      const available=study(id,F.STUDY_AVAILABLE)
      if(!available)continue
      const options=Array.from({length:F.STUDY_COUNT},(_,j)=>j).filter(j=>available&1<<j)
      assert.ok(g.act(F.STUDY,id,options[id%options.length],0))
      lessons++
    }
  }
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    twin.start(seed,F.GALAXY)
    for(let leg=0;leg<6&&read(F.ROSTER_COUNT);leg++){
      enroll()
      if(read(F.ROSTER_COUNT)>1)assert.ok(both(F.REORDER,0,read(F.ROSTER_COUNT)-1))
      if(leg%3===0){
        assert.ok(both(F.TRANSFER,(read(F.SYSTEM_ID)+1)%7))
        if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(both(F.PAUSE_FLIGHT))
        assert.ok(both(F.ADVANCE,3600))
        compare()
      }
      assert.ok(both(F.SELECT,(seed+leg*5)%9))
      for(let i=0;i<40&&read(F.ROSTER_COUNT);i++){
        if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
          const count=read(F.ROSTER_COUNT)
          assert.ok(both(F.INTERCEPT));compare()
          assert.ok(both(-1));compare()
          assert.ok(both(F.RETURN_CREW));compare()
          fights++
          deaths+=count-read(F.ROSTER_COUNT)
        }else if(read(F.DOCKED)>=0)break
        else if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(both(F.PAUSE_FLIGHT))
        else {
          enroll()
          assert.ok(both(F.ADVANCE,180))
          compare()
        }
      }
      if(!read(F.ROSTER_COUNT))break
      assert.ok(both(F.PORT,1))
      both(F.HIRE,leg)
      assert.ok(both(F.PORT))
      compare()
    }
  }
  console.log('12B paired runs: 64 worlds, '+checks+' restores, '+lessons+' courses, '+fights+' battles, '+deaths+' losses, no other differences')
}
