// Exercise the packaged Wasm. An optional earlier Wasm supplies real
// campaigns mid-transfer, including the original stellar coordinates,
// orbital identities, roads and settlements on each destination world.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=file=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports
const g=instance('dist/game.wasm'),old=process.argv[2]&&instance(process.argv[2])
const row=(e,s,i,keys)=>keys.map(k=>e.readGame(s,i,k))
const game=(e,k)=>e.readGame(F.GAME,0,k)
const stars=(e,i)=>row(e,F.SYSTEM,i,[F.X,F.Z,F.RADIUS,F.STAR_TYPE,F.VARIANT])
const ports=(e,i)=>row(e,F.TILE,i,[F.X,F.Z,F.RADIUS,F.VARIANT,F.STATION,F.UID,F.STAR_ORBIT])
const road=(e,i)=>row(e,F.LANE,i,[F.UID,F.PORT_A,F.PORT_B,F.MAIN_ROAD])
const town=(e,i)=>row(e,F.TOWN,i,[F.UID,F.X,F.Y,F.Z,F.RADIUS,F.VARIANT,F.NEIGHBORS])
const condition=(s,i)=>row(g,s,i,[F.WAR_STATE,F.WAR_DAMAGE,F.WAR_DISTRICTS])
const snapshot=e=>Buffer.from(new Uint8Array(e.memory.buffer,e.savePtr(),e.saveSize()))
const act=(e,...command)=>assert.equal(e.act(...command),1,'command '+command)
const uid=(s,b,t=0)=>s<<16|(t?F.TOWN:F.TILE)<<8|(t<4?t?b*4+t:b:64+5*b+t-4)
const range=n=>Array.from({length:n},(_,i)=>i)
function restore(bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes.readUInt32LE(4))
}
function state(damage){
  assert.ok(damage>=0&&damage<=100)
  return damage===0?0:damage<40?1:damage<70?2:3
}
const seeds=[...range(510),0x80000000,0xffffffff]
const totals=[0,0,0,0],townStates=[0,0,0,0]
let covered=0,diverse=0,travel=0,frames=0,peak=0,priorTowns=0
for(const seed of seeds){
  assert.equal(g.startCampaign(seed,seed%3),1)
  const before=snapshot(g)
  const [x,z]=stars(g,0)
  const atlas=range(7).map(id=>{
    const [u,v]=stars(g,id),[s,d]=condition(F.SYSTEM,id)
    assert.equal(s,state(d))
    ++totals[s]
    return {id,s,d,dist:Math.hypot(u-x,v-z)}
  }).sort((a,b)=>a.dist-b.dist)
  assert.equal(atlas[0].id,0)
  assert.deepEqual(atlas.slice(0,4).map(a=>a.s),[0,0,1,1])
  assert.equal(atlas[4].s,2)
  assert.equal(atlas[6].s,3)
  for(let i=1;i<7;i++)assert.ok(atlas[i].d>=atlas[i-1].d)
  let area=0,capitals=0
  for(const {id,s} of atlas){
    for(const body of [0,1,3,4,5,7]){
      const districts=new Set()
      for(let t=0;t<9;t++){
        const key=uid(id,body,t),[status,damage,mask]=condition(F.TOWN,key)
        if(g.readGame(F.TOWN,key,F.UID)<0){
          assert.deepEqual([status,damage,mask],[-1,-1,-1])
          continue
        }
        ++townStates[status]
        districts.add(damage)
        assert.equal(status,state(damage))
        assert.ok(mask>0&&mask<=255)
        if(!s){
          assert.equal(damage,0)
          assert.equal(mask&0b01001110,0,'intact town must not have ruins, closed blocks, slums or Irt relays')
        }
        if(status>=F.WAR_RAVAGED){
          assert.equal(mask&14,14)
          assert.equal(mask&129,0)
        }
        if(!t)capitals|=mask
        area|=mask
      }
      if(districts.size>1)++diverse
    }
  }
  assert.equal(area,255,'all eight districts in world '+seed)
  assert.equal(capitals,255,'all eight districts among capitals '+seed)
  assert.deepEqual(snapshot(g),before)
  ++covered
}
for(const seed of [0,1,42,0xffffffff])for(const origin of range(3)){
  for(const destination of range(7)){
    const source=old||g
    assert.ok(source.startCampaign(seed,origin))
    if(destination){
      act(source,F.TRANSFER,destination)
      act(source,F.ADVANCE,500)
    }
    const prior=snapshot(source)
    if(!old)g.start(811,F.ORBIT)
    restore(prior)
    assert.equal(game(g,F.WORLD_SEED),seed)
    assert.equal(game(g,F.CAMPAIGN_ORIGIN),origin)
    const profile=range(7).map(i=>condition(F.SYSTEM,i))
    const local=range(9).map(i=>condition(F.TOWN,uid(destination,0,i)))
    for(const e of old?[g,old]:[g]){
      for(let n=0;n<40&&game(e,F.DESTINATION)>=0;n++)act(e,F.ADVANCE,3600)
      assert.equal(game(e,F.SYSTEM_ID),destination)
    }
    if(destination)assert.ok(game(g,F.WORLD_DAY)>1)
    assert.deepEqual(range(7).map(i=>condition(F.SYSTEM,i)),profile)
    assert.deepEqual(range(9).map(i=>condition(F.TOWN,uid(destination,0,i))),local)
    for(const i of range(9)){
      const detail=condition(F.TILE,i)
      if(g.readGame(F.TILE,i,F.STATION))assert.equal(detail[2],0)
      else assert.deepEqual(detail,condition(F.TOWN,uid(destination,i)))
      if(old)assert.deepEqual(ports(g,i),ports(old,i))
    }
    if(old){
      for(const i of range(7))assert.deepEqual(stars(g,i),stars(old,i))
      assert.equal(game(g,F.LANES),game(old,F.LANES))
      for(const i of range(game(g,F.LANES)))assert.deepEqual(road(g,i),road(old,i))
      for(const b of [0,1,3,4,5,7])for(const i of range(9)){
        const key=uid(destination,b,i)
        assert.deepEqual(town(g,key),town(old,key))
        if(g.readGame(F.TOWN,key,F.UID)>=0)++priorTowns
      }
    }
    ++travel
    if(origin!==F.START_COURIERS)continue
    act(g,F.SELECT,0)
    if(g.readGame(F.SHIP,0,F.PAUSED))act(g,F.PAUSE_FLIGHT,0)
    for(let i=0;i<30&&game(g,F.DOCKED)!==0;i++)act(g,F.ADVANCE,1800)
    assert.equal(game(g,F.DOCKED),0)
    act(g,F.PORT,1)
    const before=snapshot(g)
    for(const [w,h] of [[612,672],[1440,900]]){
      const n=g.drawPort(w,h)
      assert.ok(n>g.opaqueCount()&&n%3===0&&n<319990)
      const view=new Float32Array(g.memory.buffer,g.worldView(),48)
      assert.equal(view[42],local[0][0])
      assert.equal(view[43],local[0][1])
      const mesh=new Float32Array(g.memory.buffer,g.mesh(),4*n)
      for(let i=0;i<mesh.length;i+=4)
        assert.ok(Number.isFinite(mesh[i])&&Number.isFinite(mesh[i+1])&&mesh[i+2]>=0&&mesh[i+2]<=1)
      peak=Math.max(peak,n)
      ++frames
    }
    assert.deepEqual(snapshot(g),before)
    act(g,F.PORT,0)
    act(g,F.DESCEND)
    for(const i of range(game(g,F.TOWNS)))assert.deepEqual(condition(F.TOWN,i),local[i])
    const landed=snapshot(g)
    restore(landed)
    assert.deepEqual(snapshot(g),landed)
    for(const i of range(game(g,F.TOWNS)))assert.deepEqual(condition(F.TOWN,i),local[i])
  }
}
assert.deepEqual(condition(F.TILE,9),[-1,-1,-1])
assert.deepEqual(condition(F.TOWN,uid(7,0)),[-1,-1,-1])
assert.deepEqual(condition(F.SYSTEM,7),[-1,-1,-1])
console.log('Aftermath', {covered,totals,townStates,diverse,travel,frames,peak,priorTowns})
