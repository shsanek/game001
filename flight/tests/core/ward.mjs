import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const module=new WebAssembly.Module(readFileSync(process.argv[2]))
const g=new WebAssembly.Instance(module).exports
const tape=readFileSync('build/ward.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const info=(id,key)=>g.readGame(F.WARD,id,key)
const save=(x=g)=>Buffer.from(new Uint8Array(x.memory.buffer,x.savePtr(),x.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let held=false,tail,corrupt=0
g.start(42,F.GALAXY)
for(const [step,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  const before=save()
  assert.equal(cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command at '+step)
  if(ok&&cmd===F.DIALOGUE)held=!!a
  const data=save(),port=read(F.PORT_OPEN)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+step)
  if(!tail&&cmd===F.BERTH&&ok){
    const base=before.findIndex((byte,i)=>byte!==data[i])
    assert.equal(before.readInt32LE(base),-1)
    assert.equal(data.readInt32LE(base),4)
    tail=data.length-base
    // Empty marker must be -1. Reject missing or healthy patients, and
    // duplicate assignments even if the outer checksum is consistent.
    for(const [offset,value] of [[0,-2],[0,99],[0,0],[4,4],[4,1]]){
      const copy=Buffer.from(data)
      copy.writeInt32LE(value,base+offset)
      copy.writeUInt32LE(copy.subarray(0,-4).reduce(hash,2166136261),copy.length-4)
      new Uint8Array(g.memory.buffer,g.savePtr(),copy.length).set(copy)
      assert.equal(g.restore(copy.length),0)
      assert.deepEqual(save(),data)
      corrupt++
    }
  }
  g.start(73,F.ORBIT)
  assert.equal(g.restore(data.length),1,'restore at '+step)
  assert.deepEqual(save(),data)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
  if(held)assert.equal(g.act(F.DIALOGUE,1,0,0),1)
}
assert.equal(corrupt,5)
assert.equal(info(4,F.WARD_BED),-1)
assert.equal(read(F.MEDICINE_USED),3)
assert.equal(read(F.CARE_DUE),0)
assert.equal(g.readGame(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED),1)
console.log('13B Wasm: '+tape.length+' snapshots match C++, '+corrupt+' invalid assignments rejected')

// Run identical voyages with and without occupied beds. With the optional
// module absent, only the bed assignments and checksum may ever differ.
if(process.argv.includes('--stress')){
  const twin=new WebAssembly.Instance(module).exports
  const count=info(-1,F.WARD_BEDS)
  let checks=0,fights=0,deaths=0,assignments=0
  function both(cmd,a=0,b=0,c=0){
    const apply=x=>cmd===-1?x.voyageAuto():x.act(cmd,a,b,c)
    const result=apply(g)
    assert.equal(result,apply(twin))
    return result
  }
  function compare(){
    const snapshot=save(),control=save(twin)
    const offset=snapshot.length-tail
    for(let i=0;i<count;i++)snapshot.writeInt32LE(-1,offset+4*i)
    assert.ok(control.subarray(0,-4).equals(snapshot.subarray(0,-4)))
    const original=save()
    g.start(73,F.ORBIT)
    assert.equal(g.restore(original.length),1)
    assert.deepEqual(save(),original)
    checks++
  }
  function admit(){
    for(let i=0;i<read(F.ROSTER_COUNT);i++){
      const id=g.readGame(F.PERSON,i,F.PERSON_ID)
      if(!info(id,F.WARD_ELIGIBLE)||info(id,F.WARD_BED)>=0)continue
      for(let j=0;j<count;j++)if(info(j,F.WARD_PATIENT)<0){
        assert.ok(g.act(F.BERTH,id,j,0))
        assignments++
        break
      }
    }
  }
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    twin.start(seed,F.GALAXY)
    for(let leg=0;leg<6&&read(F.ROSTER_COUNT);leg++){
      admit()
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
          const n=read(F.ROSTER_COUNT)
          assert.ok(both(F.INTERCEPT));compare()
          assert.ok(both(-1));compare()
          assert.ok(both(F.RETURN_CREW));compare()
          fights++
          deaths+=n-read(F.ROSTER_COUNT)
          admit()
        }else if(read(F.DOCKED)>=0)break
        else if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(both(F.PAUSE_FLIGHT))
        else {assert.ok(both(F.ADVANCE,180));compare()}
      }
      if(!read(F.ROSTER_COUNT))break
      assert.ok(both(F.PORT,1))
      both(F.HIRE,leg)
      assert.ok(both(F.PORT))
      compare()
    }
  }
  assert.ok(assignments>0)
  console.log('13B baseline: 64 paired worlds, '+checks+' restores, '+assignments+' admissions, '+fights+' battles, '+deaths+' losses, no other differences')
}
