import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const compiled=new WebAssembly.Module(readFileSync(process.argv[2]))
const engine=()=>new WebAssembly.Instance(compiled).exports
const live=engine(),resumed=engine()
const bytes=g=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function load(g,data,scenario=F.GALAXY){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  return g.restoreCampaign(data.length,scenario)
}
const trace=readFileSync('build/save15.trace')
let count=0,orders=0
for(let offset=0;offset<trace.length;){
  const next=trace.indexOf(10,offset)
  const [cmd,a,b,c,ok,size]=trace.toString('utf8',offset,next).split(' ').map(Number)
  offset=next+1+size
  const native=trace.subarray(next+1,offset)
  for(const g of [live,resumed]){
    assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok)
    assert.ok(bytes(g).equals(native),'different state at command '+count)
  }
  const port=live.readGame(F.GAME,0,F.PORT_OPEN)
  resumed.start(123,F.TACTICAL)
  assert.equal(load(resumed,native),native[4])
  assert.ok(bytes(resumed).equals(native))
  if(port)assert.equal(resumed.act(F.PORT,1,0,0),1)
  if(native[4]===39){
    assert.equal(resumed.readGame(F.GAME,0,F.PLANNED_ACTION),F.TICK_PUSH)
    const broken=Buffer.from(native)
    broken[12]^=1
    assert.equal(load(resumed,broken),0)
    assert.equal(load(resumed,native,F.CAMPAIGN),0)
    assert.ok(bytes(resumed).equals(native))
    orders++
  }
  count++
}
assert.ok(orders&&count>100)

// Unmodified snapshots from three earlier Wasm builds. GALAXY seed 42,
// SELECT 0, ADVANCE 250. For v27 and v28 continue via DESCEND, PURSUE 0,
// PAUSE_FLIGHT 0, ADVANCE 3600 and (v28 only) INTERCEPT.
const old=JSON.parse(gunzipSync(readFileSync('tests/core/save15-legacy.json.gz')))
for(const [version,data] of Object.entries(old)){
  const g=engine()
  assert.equal(load(g,Buffer.from(data,'base64')),+version)
  assert.equal(g.readGame(F.GAME,0,F.WORLD_TICKS),version>=27?366:250)
  const upgraded=bytes(g)
  assert.equal(upgraded[4],version>=27?+version+2:25)
  assert.equal(load(resumed,upgraded),upgraded[4])
  assert.ok(bytes(resumed).equals(upgraded))
  if(version==='27')assert.equal(resumed.act(F.INTERCEPT,0,0,0),1)
  if(version==='28'){
    assert.equal(resumed.voyageAuto(),1)
    assert.equal(resumed.act(F.RETURN_CREW,0,0,0),1)
    assert.equal(resumed.act(F.RETURN_CREW,0,0,0),0)
  }
}
console.log('15A: '+count+' C++ snapshots match continuous and restored Wasm, v39 orders and v'+Object.keys(old).join('/v')+' upgrades OK')
