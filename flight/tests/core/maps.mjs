import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const read=k=>g.readGame(F.GAME,0,k)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=a=>a.reduce((h,v)=>Math.imul(h^v,16777619)>>>0,2166136261)
const rows=file('build/maps.txt','utf8').trim().split('\n')
const patterns=new Set()
for(const line of rows){
  const [seed,site,id,digest,moved]=line.split(' ').map(Number)
  assert.equal(g.startEncounter(seed,site,id),1)
  assert.equal(read(F.SITE),site)
  assert.equal(read(F.LOCATION),id)
  const grid=[]
  for(let i=0;i<read(F.TILES);i++)
    for(const k of [F.LEVEL,F.TERRAIN,F.COVER,F.DEPLOYMENT,F.OCCUPANT,F.VISIBLE])
      grid.push(g.readGame(F.TILE,i,k))
  assert.equal(hash(grid),digest)
  if(seed===42)patterns.add(digest)
  const dest=g.neighbor(read(F.SELECTED),0)
  assert.equal(g.previewPath(0,dest),1)
  assert.equal(g.act(F.MOVE,0,dest,0),1)
  const bytes=save()
  assert.equal(hash(bytes),moved)
  g.start(0,F.ORBIT)
  assert.equal(g.restore(bytes.length),1)
  assert.deepEqual(save(),bytes)
  for(const [kind,bad] of [[F.SURFACE,-1],[F.SURFACE,2],[F.SURFACE,6],[F.SURFACE,8],[F.SURFACE,9],
      [F.DECK,0x40000000],[F.DECK,-1],[F.REEF,1],[F.ASTEROID,0],[F.ASTEROID,3],[F.ASTEROID,-1],[F.ASTEROID,8],[4,4]]){
    assert.equal(g.startEncounter(42,kind,bad),0)
    assert.deepEqual(save(),bytes)
  }
}
assert.equal(patterns.size,14)
for(const site of [F.SURFACE,F.DECK,F.ASTEROID]){
  assert.equal(g.startEncounter(42,site,site===F.ASTEROID?4:0),1)
  assert.equal(g.act(F.RETREAT,read(F.ACTIVE),0,0),1)
  for(let steps=0;read(F.OUTCOME)===F.ONGOING;steps++){
    assert.ok(steps<500)
    assert.ok(g.act(F.AUTO_STEP,read(F.ACTIVE),0,0))
    assert.ok(g.restore(save().length))
    assert.equal(read(F.SITE),site)
  }
  assert.equal(read(F.OUTCOME),F.RETREATED)
}
console.log('Map generation: '+rows.length+' C++ / Wasm grids and saves match, player and pirate starts, movement, exits and invalid sites OK')
