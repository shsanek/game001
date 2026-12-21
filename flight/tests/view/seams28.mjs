import {signedJob31} from '../view/demand31.mjs'
// Probe the actual packed mesh. Reconstruct the ground plane from clip
// space and depth, including the game's approximate camera sine/cosine.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/game.wasm'))).exports
const read=k=>g.readGame(F.GAME,0,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const xy=i=>[tile(i,F.X),tile(i,F.Z)]
const lerp=(a,b,t)=>a.map((v,k)=>v+(b[k]-v)*t)
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
let peak=0,frames=0,probes=0
function frame(width,height,x,z,zoom,angle){
  const n=g.draw(width,height,x,z,zoom,angle,2,-1,0,0,0,-1)
  assert.ok(n>g.opaqueCount()&&n<319990&&n%3===0)
  peak=Math.max(peak,n)
  frames++
  const [u,v,c,s]=new Float32Array(g.memory.buffer,g.worldView(),4)
  const data=new Float32Array(g.memory.buffer,g.mesh(),4*n),colors=new Uint32Array(data.buffer,data.byteOffset,data.length)
  function vertex(i){
    const lateral=data[i]*u,screen=(data[i+1]-.025)*v,depth=(.5-data[i+2])/.003
    const f=(.626*depth-.78*screen)/(.78**2+.626**2)
    const h=(.78*depth+.626*screen)/(.78**2+.626**2)
    return [x+c*lateral+s*f,z+c*f-s*lateral,h]
  }
  const surfaces=[]
  for(let i=0;i<4*g.opaqueCount();i+=12){
    if(colors[i+3]>>>24!==243)continue
    const a=vertex(i),b=vertex(i+4),d=vertex(i+8)
    assert.ok(Number.isFinite(a[2]+b[2]+d[2]))
    if(Math.max(Math.abs(a[2]-b[2]),Math.abs(a[2]-d[2]))>.0001||Math.abs(cross(a,b,d))<.00001)continue
    surfaces.push([a,b,d])
  }
  return (pt,height)=>{
    ++probes
    return surfaces.some(([a,b,d])=>{
      if(Math.abs(height-a[2])>.0001)return false
      const x=cross(a,b,pt),y=cross(b,d,pt),w=cross(d,a,pt)
      return Math.min(x,y,w)>-.0001||Math.max(x,y,w)<.0001
    })
  }
}

// A real wreck has two distinct doorways between three shield sections,
// a duct beside the entry, and the same zigzag as the reported corner.
assert.ok(g.startCampaign(1,F.START_FOUNDERS))
assert.ok(g.act(F.SELECT,0))
for(let i=0;i<20&&g.readGame(F.SHIP,0,F.UNDERWAY);i++)assert.ok(g.act(F.ADVANCE,3600))
assert.ok(g.act(F.PORT,1))
const offer=signedJob31(g,F,F.JOB_SALVAGE)
assert.ok(g.act(F.JOB_ORDER,F.JOB_LAND,offer))
const width=read(F.COLUMNS),before=save()
const openings=[12*width+20,12*width+23],hatch=11*width+5
assert.ok(tile(hatch,F.PIPE_END)>=0)
for(const i of openings){
  assert.equal(tile(i,F.DISTRICT_PART),F.LOT_GATE)
  assert.equal(tile(i,F.COVER),F.OPEN)
  assert.ok(g.contact(i,g.neighbor(i,2))||g.contact(i,g.neighbor(i,1)))
}
const walls=[],footprints=[]
let shadow=0
for(let i=0;i<width*read(F.ROWS);i++){
  if(tile(i,F.DISTRICT_PART)!==F.LOT_WALL||tile(i,F.PROP_KIND)>0)continue
  if(tile(i,F.COVER)===F.LOW_COVER)continue
  walls.push(i)
  for(let k=0;k<6;k++){
    const j=g.neighbor(i,k),other=g.neighbor(i,k+3)
    if(j<0||tile(j,F.DISTRICT_PART)<=F.LOT_BENCH)continue
    if(other>=0&&tile(other,F.DISTRICT_PART)>F.LOT_BENCH&&g.sight(other,j)===F.BLOCKED_LINE)shadow++
    if(!tile(j,F.VISIBLE))assert.equal(tile(j,F.OCCUPANT),-1)
    footprints.push(lerp(xy(i),xy(j),.5))
    // At the outer boundary an exposed face ends exactly at the
    // midpoint. Probe its interior only between two adjacent triangles.
    if(g.neighbor(i,(k+5)%6)>=0&&g.neighbor(i,(k+1)%6)>=0)
      footprints.push(lerp(xy(i),xy(j),.32))
  }
}
assert.ok(shadow>0&&footprints.length>100)
for(const angle of [0,.28,-1.27,1.31,2.24,Math.PI,4.54,5.75]){
  const hit=frame(1440,900,0,0,11,angle)
  // Six contiguous low sections beside the medical bay including both
  // bends. The cap remains at rail height in every camera orientation.
  const rail=[593,594,595,634,673,712]
  for(const [index,i] of rail.entries()){
    assert.equal(tile(i,F.COVER),F.LOW_COVER)
    if(index)for(let s=0;s<=32;s++){
      const centre=lerp(xy(rail[index-1]),xy(i),s/32)
      assert.ok(hit(centre,.644),'broken screen '+i+' '+angle)
      assert.ok(!hit(centre,.735),'bulkhead over rail '+i+' '+angle)
    }
  }
  for(const p of footprints)assert.ok(hit(p,.46),'missing footing '+p+' '+angle)
  for(const id of [...openings,hatch]){
    assert.ok(!hit(xy(id),.46))
    assert.ok(!hit(xy(id),.735))
  }
  if(angle===0||angle===-1.27){
    const upper=frame(612,672,...xy(21*width+10),62,angle)
    const points=footprints.filter(([x,z])=>Math.abs(x-xy(21*width+10)[0])<2.9&&Math.abs(z-10.5)<2.5)
    assert.ok(points.length>=8)
    for(const p of points)assert.ok(upper(p,.735),'corner '+p+' '+angle)
  }
  if(angle===0){
    const hit=frame(1440,900,...xy(12*width+21),84,0)
    for(const x of [18,21,24]){
      const a=xy(12*width+x),b=xy(12*width+x+1)
      for(let j=0;j<=32;j++)for(const dz of [-.51,0,.51]){
        const [u,v]=lerp(a,b,j/32)
        assert.ok(hit([u,v+dz],.735),'split top '+[u,v+dz])
      }
    }
  }
}
assert.deepEqual(save(),before)
for(const [seed,id] of [[28,707],[247,909],[101,127]]){
  assert.ok(g.startFormation(seed,F.ASTEROID,4))
  const before=save()
  for(const angle of [0,.24,-1.17,3.8]){
    const hit=frame(612,672,...xy(id),60,angle)
    let count=0
    for(let k=0;k<6;k++){
      const other=g.neighbor(id,k)
      if(!tile(other,F.EXPLORED)||tile(other,F.DISTRICT_PART)!==F.LOT_BENCH||tile(other,F.Y)!==tile(id,F.Y))continue
      count++
      for(let n=0;n<=32;n++)assert.ok(hit(lerp(xy(id),xy(other),n/32),tile(id,F.Y)+.644),'guard '+[seed,id,other,n])
    }
    assert.ok(count>=2)
  }
  assert.deepEqual(save(),before)
}
console.log({frames,peak,probes,walls:walls.length,blocked:shadow})
