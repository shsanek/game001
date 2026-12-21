import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const game=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/game.wasm'))).exports
const saved=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const read=(key,id=0,g=0)=>game.readNaval(id,g,key)
const order=(id,a)=>assert.equal(game.navalOrder(id,a,0),1)
const step=ms=>assert.equal(game.navalStep(ms),1)
let peak=0
function frame(yaw=0,pitch=.27,scale=1,group=-1,w=1440,h=900){
  const n=game.drawNaval(w,h,yaw,pitch,scale,group,0)
  const opaque=game.opaqueCount()
  peak=Math.max(peak,n)
  assert.ok(opaque>3000&&opaque<n&&n<320000&&n%3===0)
  const values=new Float32Array(game.memory.buffer,game.mesh(),n*4)
  const data=new Uint8Array(game.memory.buffer,game.mesh(),n*16)
  const actors=[0,0]
  for(let i=0;i<n;i++){
    if(!Number.isFinite(values[4*i]+values[4*i+1]+values[4*i+2]))assert.fail('nonfinite vertex')
    if(i<opaque){
      const actor=data[16*i+15]-1
      if(actor<0||actor>3)assert.fail('invalid surface')
      if(actor<2)actors[actor]++
    }
  }
  assert.ok(actors[0]>3000&&actors[1]>3000)
  const view=new Float32Array(game.memory.buffer,game.worldView(),48).slice()
  assert.equal(view[47],31)
  for(const ship of [0,1]){
    assert.ok(Math.abs(view[16+4*ship]-read(F.NAV_X,ship))<.001)
    assert.ok(Math.abs(view[17+4*ship]-read(F.NAV_Z,ship))<.001)
    assert.equal(view[19+4*ship],read(F.NAV_LENGTH,ship))
    assert.ok(Math.abs(view[27+4*ship]-game.readPower(ship,0,F.PW_HULL)/game.readPower(ship,0,F.PW_HULL_MAX))<1e-6)
  }
  return {view,opaque,n,hulls:actors[0]+actors[1]}
}
assert.equal(game.drawNaval(1440,900,0,0,1,-1,0),0)
game.start(42,F.GALAXY)
const original=saved()
for(let hull=0;hull<F.NAV_HULLS;hull++){
  assert.equal(game.startNaval(31,hull,hull),1)
  const heading=read(F.NAV_HEADING)
  const normal=frame()
  const solids=Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),16*normal.hulls))
  const zoom=frame(0,.27,1.56)
  assert.ok(Math.abs(zoom.view[2]*1.56-normal.view[2])<.001)
  assert.ok(Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),16*zoom.hulls)).equals(solids))
  const effects=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.mesh()+16*normal.opaque,16*(normal.n-normal.opaque)))
  frame()
  const balanced=effects()
  order(F.NAV_FOCUS,1)
  frame()
  assert.ok(!effects().equals(balanced))
  order(F.NAV_FOCUS,0)
  assert.ok(frame(0,.27,1,-2).n<normal.n)
  assert.deepEqual(frame().view,normal.view)
  for(let i=-6;i<=6;i++)frame(i*.5236,i*.242,i<0?.28:1.69,i%4,612,672)
  assert.equal(read(F.NAV_SECONDS),0)
  assert.equal(read(F.NAV_HEADING),heading)
}
assert.equal(game.startNaval(31,F.NAV_VESPER,F.NAV_MANTLE),1)
order(F.NAV_AUTOFIRE,0)
order(F.NAV_FIRE,F.NAV_BOW)
order(F.NAV_TRACK,F.NAV_RIGHT)
order(F.NAV_PAUSE,0)
step(1000)
step(620)
order(F.NAV_FIRE,F.NAV_RIGHT)
step(100)
assert.equal(read(F.NAV_SALVO_FLYING,0,1),1)
assert.ok(read(F.NAV_SHOTS,0,0)&&read(F.NAV_SHOTS,0,1))
frame(.38,.31)
step(820)
assert.ok(read(F.NAV_HIT_SHIELD,1,3)>0)
const shield=frame(-.39,.38).view
assert.equal(shield[40],read(F.NAV_HIT_SECTOR,1,3))
assert.equal(shield[40],F.NAV_RIGHT)
assert.equal(shield[42],-1)
for(let i=0;i<3;i++)step(1000)
assert.ok(read(F.NAV_HIT_HULL,1,3)>0)
assert.equal(frame(-.69,.55).view[42],F.NAV_RIGHT)
assert.ok(saved().equals(original))
console.log('Naval meshes, camera, shield and damage, campaign isolation OK. Peak vertices',peak)
