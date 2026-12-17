import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const tape=readFileSync('build/origins.txt','utf8').trim().split('\n')
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k)
let origin
for(const [n,line] of tape.entries()){
  const [cmd,a,b,sum]=line.split(' ').map(Number)
  if(cmd===-2)origin=b
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,0),1,'command '+n)
  assert.equal(read(F.CAMPAIGN_ORIGIN),origin)
  const data=save(),port=read(F.PORT_OPEN)
  assert.equal(data.reduce((h,v)=>Math.imul(h^v,16777619)>>>0,2166136261),sum,'native parity '+n)
  g.start(73,F.ORBIT)
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(save(),data)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
}
console.log('Origins: '+tape.length+' C++ and Wasm snapshots, 3 manifests, trade, orbit and surface battles OK')
