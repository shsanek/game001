import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const tape=readFileSync('build/stories17.trace','utf8').trim().split('\n')
for(const [i,line] of tape.entries()){
  const [cmd,a,b,c,ok,hash]=line.split(' ').map(Number)
  const before=save()
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command '+i)
  const data=save()
  if(!ok)assert.deepEqual(data,before)
  assert.equal(data.reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261),hash,'C++ checksum at '+i)
  const port=read(F.PORT_OPEN)===1
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4],'restore '+i)
  assert.ok(save().equals(data))
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
}
console.log('Story17 Wasm: '+tape.length+' C++ snapshots matched, including stale commands and all nine endings')
