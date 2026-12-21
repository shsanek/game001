import {loadPage} from './packed.mjs'
import {dock31} from './dock31.mjs'
import assert from 'node:assert/strict'

// Sample all six climates, high zoom, overview, cube edges, both poles and
// very wide viewports. No geometry may clip the fixed WebAssembly buffer.
const {F,game,read,snapshot}=loadPage()
const kinds=new Set()
let frames=0,peak=0
for(const seed of [42,1,7,0xffffffff]){
  for(const id of [0,1,3,4,5,7]){
    game.start(seed,F.GALAXY)
    game.act(F.SELECT,id,0,0)
    for(let i=0;i<8&&!read(F.CAN_DESCEND);i++){
      game.act(F.PAUSE_FLIGHT,0,0,0)
      game.act(F.ADVANCE,3000,0,0)
      if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
        dock31(game,F)
        assert.ok(game.voyageAuto())
        assert.ok(game.act(F.RETURN_CREW,0,0,0))
      }
    }
    if(!game.act(F.DESCEND,0,0,0))continue
    kinds.add(read(F.GROUND_KIND))
    const before=snapshot()
    for(const [w,h] of [[612,672],[1440,900],[3840,2160],[3900,620]]){
      for(const zoom of [2.4,6,10.1,14,19.1,28,47,83,120]){
        const city=[F.X,F.Y,F.Z].map(k=>game.readGame(F.TOWN,0,k))
        const dir=zoom<10?city:zoom===28?[0,-1,0]:zoom===47?[0,1,0]:
          zoom>70?[1,1,-1]:[0,0,-1]
        const [x,y,z]=dir.map(v=>v/Math.hypot(...dir))
        const a=id*.47+seed%73
        const n=game.draw(w,h,x,y,zoom,0,.8,1,z,Math.cos(a),Math.sin(a),0)
        const solid=game.opaqueCount()
        assert.ok(n%3===0&&n<319990&&solid>0&&solid<n)
        const data=new DataView(game.memory.buffer,game.mesh(),16*n)
        for(let i=0;i<n;i+=107){
          assert.ok(Number.isFinite(data.getFloat32(i*16,true)))
          assert.ok(Number.isFinite(data.getFloat32(i*16+4,true)))
          const d=data.getFloat32(i*16+8,true)
          assert.ok(d>=0&&d<=1)
        }
        const hit=game.groundRay(0,0,0,1)
        assert.ok(hit>0,'Missing centre ray '+[seed,id,zoom,w,h,x,y,z])
        assert.equal(new Float32Array(game.memory.buffer,game.worldView(),48)[47],2)
        peak=Math.max(peak,n)
        frames++
      }
    }
    assert.deepEqual(snapshot(),before)
  }
}
assert.equal(kinds.size,6)
console.log('Ground mesh:',frames,'frames,',kinds.size,'climates, peak',peak,'vertices')
