// The generated centre can move entire precincts. Test placement relative
// to their actual entrances and cross streets, including both mirrorings.
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'
const {F,game:g,snapshot,read}=loadPage()
const zone={control:2,market:3,ramp:35,shuttle:36,overhaul:37,clinic:41,fan:42,cargo:43,hoist:44,lift:45}
const tile=(i,k)=>g.readGame(F.TILE,i,k)
const clear=i=>tile(i,F.COVER)===F.OPEN
const at=i=>tile(i,F.DISTRICT_ZONE)
const sides=new Set(),pads=new Set()
let frames=0,peak=0,checks=0
function draw(view,t){
  const n=g.draw(...view,t,-1,0,0,0,-1)
  assert.ok(n>g.opaqueCount()&&n<319990&&!(n%3))
  peak=Math.max(peak,n)
  frames++
}
// Sample a top corner of the actual clamp, in the opaque mesh. Its empty
// return must not move any collision geometry or the state of the turn.
function unload(id){
  const before=snapshot()
  const w=612,h=672,zoom=68
  const camera=[w,h,tile(id,F.X),tile(id,F.Z),zoom,0]
  const x=.913,y=.4455
  const shaft=2*Math.sqrt(3)
  for(const [t,u,z] of [[0,x,1.862],[2.5,x,2.872],[4,(x+shaft)/2,2.872],
                         [5.5,shaft,2.872],[7,shaft,1.862],[8.5,shaft,2.872],[12,x,1.862]]){
    draw(camera,t)
    const points=new Float32Array(g.memory.buffer,g.mesh(),4*g.opaqueCount())
    const px=(u+.37)*2*zoom/w,py=.025+2*zoom*(z*.626-y*.78)/h
    let found=false
    for(let i=0;i<points.length;i+=4){
      if(Math.abs(points[i]-px)<.0001&&Math.abs(points[i+1]-py)<.0001){found=true;break}
    }
    assert.ok(found,'hoist at '+t)
    checks++
  }
  assert.deepEqual(snapshot(),before)
}
for(let seed=0;seed<512;++seed){
  assert.ok(g.startUrban(seed,0,0))
  const ids=Array.from({length:read(F.TILES)},(_,i)=>i)
  const width=read(F.COLUMNS)
  const inZone=z=>ids.filter(i=>at(i)===z)
  for(const [name,n] of Object.entries({shuttle:5,clinic:3,fan:8,ramp:1,cargo:3,hoist:1,overhaul:3,lift:2})){
    const list=inZone(zone[name])
    assert.equal(list.length,n,name+' on '+seed)
    for(const id of list){
      assert.equal(tile(id,F.COVER),name==='ramp'?F.LOW_COVER:F.HIGH_COVER)
      assert.equal(tile(id,F.PROP_KIND),F.PROP_NONE)
    }
  }
  const [ramp]=inZone(zone.ramp),pax=inZone(zone.shuttle)[2]
  const side=Math.sign(ramp-pax),gate=ramp+side*width*4
  sides.add(side)
  assert.equal(g.hexDistance(pax,ramp),1)
  assert.equal(at(gate),zone.control)
  assert.equal(tile(gate,F.DISTRICT_PART),F.LOT_GATE)
  assert.ok(Math.abs(tile(gate,F.X)-tile(ramp,F.X))<.001)
  for(let row=1;row<=4;++row)assert.ok(clear(ramp+row*side*width))
  for(const [body,span] of [[pax,2],[inZone(zone.clinic)[1],1]]){
    for(const d of [-1,1]){
      const row=body+width*d
      assert.equal(at(row-span),zone.fan)
      assert.equal(at(row+span-1),zone.fan)
      for(let x=-span;x<=span;++x)assert.ok(clear(row+width*d+x))
      assert.ok(clear(body+d*(span+1)))
    }
  }
  const cargo=inZone(zone.cargo)[1],shaft=inZone(zone.hoist)[0]
  assert.equal(shaft,cargo+2)
  pads.add([pax,cargo,side].join())
  assert.ok(inZone(zone.market).some(i=>tile(i,F.DISTRICT_PART)===F.LOT_GATE&&
    g.hexDistance(i,shaft)<=7&&Math.sign(i-shaft)===-side))
  for(const id of inZone(zone.lift)){
    const drum=[id-1,id+1].find(i=>tile(i,F.PROP_KIND)===F.PULSE_DRUM)
    assert.ok(drum!==undefined)
    assert.equal(tile(id,F.DISTRICT_PART),F.LOT_CRATE)
    assert.ok(clear(id+width*Math.sign(id-pax)))
  }
  if(seed===0)unload(cargo)
  if(seed<16){
    for(const id of [pax,cargo,ramp,shaft,...inZone(zone.lift)]){
      for(const [w,h,zoom] of [[612,672,8],[612,672,65],[1440,900,17],[1440,900,87]]){
        for(const yaw of [-.61,.71,2.76]){
          const view=[w,h,tile(id,F.X),tile(id,F.Z),zoom,yaw]
          const u=g.projectHex(id,F.X,...view),v=g.projectHex(id,F.Y,...view)
          assert.equal(g.pickScreen(u,v,...view),id)
          draw(view,4.1)
        }
      }
    }
  }
}
assert.equal(sides.size,2)
assert.ok(pads.size>5)
console.log({districts:512,pads:pads.size,frames,peak,checks})
