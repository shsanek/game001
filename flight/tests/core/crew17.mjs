import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]||'dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const tape=file('build/crew17.trace','utf8').trim().split('\n')
for(const [i,row] of tape.entries()){
  const [cmd,a,b,ok,hash]=row.split(' ').map(Number)
  const before=save()
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,0),ok,'command '+i)
  const saved=save(),port=read(F.PORT_OPEN)
  if(!ok)assert.deepEqual(saved,before)
  assert.equal(saved.reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261),hash,'C++ vs Wasm step '+i)
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(saved)
  assert.equal(g.restoreCampaign(saved.length,F.GALAXY),saved[4])
  assert.deepEqual(saved,save())
  if(port)assert.ok(g.act(F.PORT,1,0,0))
}
console.log('Crew 17 Wasm: '+tape.length+' C++ snapshots matched after command and reload')
