import assert from 'node:assert/strict'
import {loadPage,store} from './packed.mjs'

// A whole district should change between worlds even for the same crop,
// while two ways into the same capital must agree down to the last triangle.
const plans=new Set(),halls=new Set(),layouts=new Set(),roofHeights=new Set()
let frames=0,peak=0
for(const seed of [42,1,2,3,4,5,6,7,8,9,10,12,108,149,3057,0xffffffff]){
  store.clear()
  const w=1240,h=760
  const {game,F,$,read,paint,click,snapshot}=loadPage(w,h,false,'',false,()=>seed)
  const scene=$('portView')
  Object.assign(scene,{clientWidth:w,clientHeight:h})
  click('firstPort')
  for(let i=0;i<100&&read(F.DOCKED)!==0;i++){
    if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)assert.ok(game.act(F.AVOID,0,0,0))
    if(game.readGame(F.SHIP,0,F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    assert.ok(game.act(F.ADVANCE,1800,0,0))
  }
  assert.equal(read(F.DOCKED),0)
  paint()
  function frame(){
    const before=snapshot()
    const n=game.drawPort(w,h)
    assert.ok(n<319990&&n>0&&n%3===0)
    const view=new Float32Array(game.memory.buffer,game.worldView(),48).slice()
    assert.equal(view[47],-1)
    assert.equal(view[13],0)
    let end=0
    const centers=[]
    for(let i=16;i<36;i+=4){
      const [x,y,a,b]=view.slice(i,i+4)
      assert.ok(Math.abs(x)<view[0]&&y>=-1&&y<9)
      assert.ok(a>=end&&a<b&&b<=game.opaqueCount()&&a%3===0&&b%3===0)
      end=b
      centers.push(x.toFixed(2),y.toFixed(2))
    }
    const a=game.mesh()
    const vertices=Buffer.from(new Uint8Array(game.memory.buffer,a,n*16))
    const hall=vertices.subarray(16*view[18],16*view[19])
    // Compare geometry alone. The key should vary the architecture
    // even if the market happens to have different prices or lighting.
    let checksum=0,top=0
    for(let j=0;j<hall.length;j+=16){
      const flat=(hall.readFloatLE(j+4)-view[5])*view[1]
      const depth=(.5-hall.readFloatLE(j+8))/.003
      const z=(flat*view[6]+depth*view[7])/(view[6]**2+view[7]**2)
      top=Math.max(top,z)
      checksum=Math.imul(checksum^Math.round(z*30),16777619)
    }
    roofHeights.add(top.toFixed(2))
    plans.add(view[36]);halls.add(checksum);layouts.add(centers.join('/'))
    assert.deepEqual(snapshot(),before)
    peak=Math.max(peak,n);frames++
    return {centers,vertices,view}
  }
  click('dock')
  const orbit=frame()
  click('leavePort');click('descend');click('dock')
  const ground=frame()
  assert.deepEqual(orbit.view,ground.view)
  assert.ok(orbit.vertices.equals(ground.vertices),'capital changed on descent '+seed)
  const quote=k=>game.readGame(F.TRADE,16,k)
  assert.equal(ground.view[40],quote(F.STOCK))
  const prior=scene.frame
  assert.ok(game.act(F.BUY_CARGO,64,quote(F.BUY_PRICE),quote(F.STOCK)))
  paint()
  const bought=frame()
  assert.notEqual(scene.frame,prior,'stale stock')
  assert.equal(bought.view[40],ground.view[40]-1)
  assert.deepEqual(ground.centers,bought.centers)
  const market=state=>state.vertices.subarray(state.view[26]*16,state.view[27]*16)
  assert.ok(market(ground).length>market(bought).length,'missing local shipment')
  click('leavePort')
}
assert.equal(plans.size,4)
assert.ok(halls.size>=8&&layouts.size>=8&&roofHeights.size>=2)
console.log('Cities:',frames,'frames,',plans.size,'street patterns,',layouts.size,'layouts,',halls.size,'farm meshes,',roofHeights.size,'roof heights, peak',peak)
