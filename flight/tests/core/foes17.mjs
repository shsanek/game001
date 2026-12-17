import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]||'dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
function reload(data){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(data,save())
}
// Reference 17A, all settlers, round two, manual MOVE in progress.
// v39 = world 5, patrol 5. v40 = world 43, delivery, patrol 5.
// v41 = world 3, flight briefing, first planet pack 7. Last field is
// the checksum after RETURN_CREW computed by the original build.
const old=JSON.parse(gunzipSync(file('tests/core/foes17-legacy.json.gz')))
for(const [v,rounds,trophies,cargo,crew,expected] of [
  [39,5,4,4,12,2467219043],[40,16,17,23,11,2819735127],[41,5,0,0,12,2116226844]
]){
  const data=Buffer.from(old[v],'base64')
  assert.equal(data[4],v)
  reload(data)
  assert.equal(read(F.UNITS),18)
  assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
  assert.equal(g.act(F.PLAN_ORDER,read(F.ACTIVE),-1,0),1)
  assert.equal(g.voyageAuto(),1)
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(read(F.ROUND),rounds)
  assert.equal(read(F.TROPHIES),trophies)
  reload(save())
  assert.equal(g.act(F.RETURN_CREW,0,0,0),1)
  assert.equal(read(F.ROSTER_COUNT),crew)
  assert.equal(read(F.CARGO_COUNT),cargo)
  const result=save()
  assert.equal(result.readUInt32LE(result.length-4),expected)
  reload(result)
}
const trace=file('build/foes17.trace','utf8').trim().split('\n')
for(const [i,row] of trace.entries()){
  const [cmd,a,b,hash]=row.split(' ').map(Number)
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,0),1,'command '+i)
  const saved=save(),port=read(F.PORT_OPEN)
  assert.equal(saved.readUInt32LE(saved.length-4),hash,'C++ vs Wasm step '+i)
  reload(saved)
  if(port)assert.equal(g.act(F.PORT,1,0,0),1)
}
console.log('Foes 17 Wasm: 3 original 17A battles, '+trace.length+' native snapshots through reload')
