// Test the release Wasm through the public gameplay and render buffers.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/game.wasm'))).exports
const board=k=>g.readGame(F.GAME,0,k),tile=(id,k)=>g.readGame(F.TILE,id,k)
const picture=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const geometries=new Set()
let frames=0,worst={},peak=0
for(const [site,place] of [[F.DECK,101],...[0,1,2,3,4,5].map(id=>[F.DECK,id]),[F.SURFACE,0],[F.SURFACE,4],[F.ASTEROID,4],[F.ASTEROID,7]]){
  for(const seed of [0,42,45661756,4294967295]){
    assert.equal(g.startFormation(seed,site,place),1)
    if(seed!==0)assert.equal(g.restartApproach(seed,site,place),1)
    assert.equal(board(F.DISTRICT_LAYOUT),19)
    const snapshot=picture()
    const active=g.readGame(F.UNIT,board(F.ACTIVE),F.CELL)
    const left=tile(active,F.X),depth=tile(active,F.Z)
    g.prepareZone(board(F.ACTIVE),F.MOVE,0)
    const seen=Array.from({length:board(F.TILES)},(_,i)=>tile(i,F.VISIBLE)?255:tile(i,F.EXPLORED)?127:0)
    for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
      for(const [index,scale] of [6,12,21,30,35,43,51,59,68,70,76.1,83,98,120,164].entries()){
        for(const t of [0,1.15]){
          const a=index*.7+t,x=left-(t>0?7:0)
          const n=g.draw(w,h,x,depth,scale,a,1.23,-1,0,0,t)
          if(n>peak){peak=n;worst={site,place,seed,w,h,a,x,depth,scale,t}}
          ++frames
          assert.ok(n>6&&n<319990&&n%3===0&&n>g.opaqueCount(),JSON.stringify({peak,worst}))
          const camera=new Float32Array(g.memory.buffer,g.worldView(),48)
          assert.deepEqual([camera[46],camera[47]],[19,1])
          assert.ok(Number.isFinite(camera[9])&&Math.abs(camera[9])<22)
          assert.ok(camera[37]>0&&camera[38]<0)
          if(index===3){
            assert.deepEqual([...new Uint8Array(g.memory.buffer,camera[8],seen.length)],seen)
            const f=new Float32Array(g.memory.buffer,g.mesh(),4*n)
            for(let i=0;i<f.length;i+=4){
              assert.ok(Number.isFinite(f[i]+f[i+1]+f[i+2]))
              assert.ok(f[i+2]>=0&&f[i+2]<=1)
            }
            if(t===0&&w===1440)geometries.add(n)
          }
        }
      }
    }
    assert.deepEqual(picture(),snapshot)
  }
}
assert.ok(geometries.size>=20)
console.log('district19', {frames,peak,worst})
