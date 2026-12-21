// Geometry from the packaged Wasm. Exercise both PC aspect ratios, the
// extended camera block, all four actors and independently struck hulls.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const u=new WebAssembly.Instance(new WebAssembly.Module(file('dist/game.wasm'))).exports
const n=(key,ship=0,g=0)=>u.readNaval(ship,g,key)
const p=(key,ship=0)=>u.readPower(ship,0,key)
const order=(code,a=0)=>assert.equal(u.navalOrder(code,a,0),1)
const near=(x,y)=>assert.ok(Math.abs(x-y)<.001,[x,y].join(' ≠ '))
const ids=[0,1,2,3],tags=[1,2,5,6],impact=[40,43,60,76]
let peak=0,frames=0
function frame(turn=0){
  const [w,h]=turn%2?[1440,900]:[1280,800]
  const count=u.drawNaval(w,h,.3927*turn,.16*turn,.28,0,100),solid=u.opaqueCount()
  assert.ok(count>solid&&solid>0&&count%3===0&&count<320000)
  const data=new Float32Array(u.memory.buffer,u.worldView(),80).slice()
  const mesh=new Float32Array(u.memory.buffer,u.mesh(),count*4)
  const rgba=new Uint8Array(u.memory.buffer,u.mesh(),count*16)
  const actors=Array(7).fill(0)
  for(let i=0;i<count;i++){
    if(!Number.isFinite(mesh[4*i]+mesh[4*i+1]+mesh[4*i+2]))assert.fail('nonfinite vertex')
    if(i>=solid)continue
    const tag=rgba[i*16+15]
    if(!tag||tag>=actors.length)assert.fail('unexpected surface')
    actors[tag]++
  }
  assert.equal(data[47],31)
  assert.equal(data[46],n(F.NAV_OPPONENTS))
  for(const id of ids){
    if(id>n(F.NAV_OPPONENTS)||!p(F.PW_HULL,id)){
      assert.equal(actors[tags[id]],0)
      continue
    }
    const base=[16,20,48,64][id],stride=id<2?8:4
    near(data[base],n(F.NAV_X,id))
    near(data[base+1],n(F.NAV_Z,id))
    near(data[base+3],n(F.NAV_LENGTH,id))
    near(data[base+stride+3],p(F.PW_HULL,id)/p(F.PW_HULL_MAX,id))
    assert.ok(actors[tags[id]]>3000)
  }
  peak=Math.max(peak,count)
  frames++
  return data
}
for(let hull=0;hull<F.NAV_HULLS;hull++){
  assert.ok(u.startNavalGroup(31,hull,3,hull,hull,hull))
  for(let i=-8;i<=8;i++)frame(i)
  assert.equal(n(F.NAV_SECONDS),0)
}
assert.ok(u.startNavalGroup(31,0,3,1,3,0))
order(F.NAV_AUTOFIRE,0)
order(F.NAV_FIRE,0)
order(F.NAV_TARGET,2)
order(F.NAV_FIRE,3)
order(F.NAV_TARGET,3)
order(F.NAV_PAUSE)
assert.ok(u.navalStep(1000))
const hits=frame()
for(const [target,gun] of [[1,0],[2,3]]){
  near(hits[impact[target]+1],n(F.NAV_HIT_AGE,0,gun))
  assert.equal(hits[impact[target]],n(F.NAV_HIT_SECTOR,0,gun))
}
assert.equal(hits[impact[3]+1],999)
assert.ok(u.startNavalGroup(31,0,2,1,3,0))
order(F.NAV_AUTOFIRE,0)
frame()
order(F.NAV_THROTTLE,0)
order(F.NAV_RUDDER,-1)
order(F.NAV_PAUSE)
for(let i=0;i<88;i++){
  const first=n(F.NAV_SELECTED)
  for(const id of [1,2]){
    order(F.NAV_TARGET,id)
    for(const g of [3,1,0,2])if(n(F.NAV_AIM_TARGET,0,g)===id&&!n(F.NAV_REASON,0,g))order(F.NAV_FIRE,g)
  }
  order(F.NAV_TARGET,first)
  assert.ok(u.navalStep(200))
  if(i%4===0)frame()
}
assert.equal(p(F.PW_HULL,1),0)
assert.equal(n(F.NAV_SELECTED),2)
frame()
console.log('Group frames OK',frames,'peak vertices',peak)
