import {surfaceLeg30} from '../view/landing30.mjs'
// Public Wasm only. Verify routes with closed doors, access to the
// fixtures, attached spans, sampled geometry and entire first contracts.
import assert from 'node:assert/strict'
import {dispatchPort} from './dispatch28.mjs'
import {loadPage} from './packed.mjs'
const {F,game:g,snapshot,read}=loadPage()
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const zone=i=>tile(i,F.DISTRICT_ZONE),part=i=>tile(i,F.DISTRICT_PART)
const open=i=>tile(i,F.COVER)===F.OPEN
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const start=()=>unit(0,F.CELL)
const base=39*29
let frames=0,peak=0,lifts=0,climbs=0
function reload(campaign=false){
  const before=snapshot()
  g.start(47,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),before.length).set(before)
  if(campaign)assert.equal(g.restoreCampaign(before.length,F.GALAXY),before.readUInt32LE(4))
  else assert.ok(g.restore(before.length))
  assert.deepEqual(snapshot(),before)
}
function routes(start,block=-1){
  const depth=new Int32Array(read(F.TILES)).fill(-1),q=[start],parent=[]
  depth[start]=0
  for(const a of q){
    for(let d=0;d<7;d++){
      const b=g.neighbor(a,d)
      if(b<0||depth[b]>=0||!open(b)||!g.contact(a,b))continue
      if(block>=0&&g.hexDistance(b,block)<=1)continue
      depth[b]=depth[a]+1
      parent[b]=a
      q.push(b)
    }
  }
  return {depth,parent}
}
function draw(i,w,h,zoom,yaw,t=4.5){
  const view=[w,h,tile(i,F.X),tile(i,F.Z),zoom,yaw]
  const x=g.projectHex(i,F.X,...view),y=g.projectHex(i,F.Y,...view)
  assert.equal(g.pickScreen(x,y,...view),i)
  const n=g.draw(...view,t,-1,0,0,0,-1)
  assert.ok(g.opaqueCount()>1000&&n>=g.opaqueCount()&&n<319990&&!(n%3),JSON.stringify({n,opaque:g.opaqueCount(),i,w,h,zoom,yaw}))
  peak=Math.max(peak,n)
  frames++
}
function crane(id){
  // Track the actual clamp and top edge of the windowed panel through the
  // feed, lift, delivery, release and empty return in an unrotated camera.
  const before=snapshot(),pitch=Math.sqrt(3),w=1440,h=900,zoom=59
  const feed=-2*pitch,receive=3*pitch,mid=pitch/2
  for(const [t,x,z,load] of [[0,feed,2.596,true],[3,feed,6.66,true],[4.5,mid,6.66,true],
      [6,receive,6.66,true],[8.5,receive,2.596,true],[10,receive,6.66,false],
      [11.5,mid,6.66,false],[14,feed,2.596,true]]){
    draw(id,w,h,zoom,0,t)
    const points=new Float32Array(g.memory.buffer,g.mesh(),4*g.opaqueCount())
    function found(u,v,height){
      const x=u*2*zoom/w,y=.025+2*zoom*(height*.626-v*.78)/h
      for(let j=0;j<points.length;j+=4)
        if(Math.abs(points[j]-x)<.0001&&Math.abs(points[j+1]-y)<.0001)return true
      return false
    }
    assert.ok(found(x+1.7395,.2045,z+.188),'clamp '+t)
    assert.equal(found(x+2.157,.0745,z),load,'load '+t)
    if(t===4.5)assert.ok(z-2.044>3.62+.498,'clearance above pier')
    lifts++
  }
  assert.deepEqual(snapshot(),before)
}
function farm(ids,at){
  assert.equal(at(12).length,3)
  assert.equal(at(13).length,4)
  assert.equal(at(14).length,6)
  assert.equal(at(18).length,2)
  assert.equal(at(19).length,2)
  assert.equal(at(15).length,4)
  assert.equal(at(10).length,5)
  const centre=at(12)[1]
  for(const s of [-1,1]){
    for(const fan of [centre+s*39-1,centre+s*39]){
      assert.equal(zone(fan),13)
      assert.equal(tile(fan,F.COVER),F.HIGH_COVER)
      assert.equal(g.hexDistance(centre,fan),1)
    }
    assert.equal(zone(centre+3+s*39),14)
    assert.ok(open(centre+s*2))
  }
  assert.equal(ids.filter(i=>zone(i)===3&&part(i)===F.LOT_GATE).length,16)
}
function works(ids,at,seed){
  assert.equal(ids.length,base+6)
  for(const [z,n] of [[25,1],[26,3],[27,3]])assert.equal(at(z).length,n)
  const [hoist]=at(25)
  for(let i=hoist-3;i<=hoist+5;++i){
    assert.equal(tile(i,F.COVER),F.HIGH_COVER)
    assert.equal(tile(i,F.PROP_KIND),F.PROP_NONE)
  }
  for(const i of [hoist+1,hoist+5])assert.equal(zone(i),30)
  assert.equal(at(30).length+at(31).length,31)
  for(let i=base;i<base+6;++i){
    const lower=g.hexAt(tile(i,F.Q),tile(i,F.R))
    assert.equal(tile(i,F.STOREY),1)
    assert.ok(open(i))
    if(i===base||i===base+5){
      const step=lower+(i===base?-1:1)
      assert.equal(g.neighbor(step,6),i)
      assert.equal(g.neighbor(i,6),step)
      assert.ok(open(step)&&open(lower)&&g.contact(i,step))
    }
  }
  if(seed===0)crane(hoist)
  if(seed<16){
    assert.ok(g.setCameraFloor(1))
    draw(base+2,1440,900,59,.57)
    assert.ok(g.setCameraFloor(0))
  }
}
function harbour(ids,at){
  assert.equal(at(45).length,35)
  assert.equal(at(48).length,1)
  assert.ok(at(42).length>120)
  assert.equal(ids.filter(i=>part(i)===F.LOT_CRATE).length,0)
  for(const i of at(45)){
    assert.equal(part(i),F.LOT_MACHINE)
    assert.equal(tile(i,F.COVER),F.HIGH_COVER)
  }
}
for(let kind=4;kind<=6;++kind){
  const layouts=new Set(),controls=new Set()
  let shortest=100,longest=0,minSight=999,alternate=0
  for(let seed=0;seed<512;++seed){
    assert.equal(g.startUrban(seed,kind,0),1,'district '+kind+' key '+seed)
    const ids=Array.from({length:read(F.TILES)},(_,i)=>i),goal=read(F.URBAN_GOAL)
    const at=z=>ids.filter(i=>zone(i)===z)
    assert.equal(part(goal),F.LOT_HALL)
    assert.equal(zone(goal),[4,24,44][kind-4])
    assert.equal(g.hexDistance(goal,at([6,34,48][kind-4])[0]),1)
    assert.equal(tile(goal,F.PROP_KIND),F.PROP_NONE)
    const {depth,parent}=routes(start())
    let hash=1,sight=0
    for(const i of ids){
      hash=Math.imul(hash^(part(i)*256+zone(i)),16777619)
      if(open(i))assert.ok(depth[i]>=0,'island '+i+' on '+seed)
      if(part(i)===F.LOT_GATE){
        const flanks=Array.from({length:6},(_,d)=>g.neighbor(i,d))
        assert.ok(flanks.some(b=>part(b)===F.LOT_HALL))
        assert.ok(flanks.some((v,j)=>open(v)&&[2,3,4].some(k=>open(flanks[(j+k)%6]))),
          'blind passage '+kind+' '+seed+' '+i)
      }
      if(part(i)===F.LOT_WALL){
        for(let d=0;d<3;d++){
          const a=g.neighbor(i,d),b=g.neighbor(i,d+3)
          if(a>=0&&b>=0&&open(a)&&open(b)&&g.sight(a,b)===F.BLOCKED_LINE)sight++
        }
      }
      if(tile(i,F.PROP_KIND)===F.DOOR_SHUT){
        const panel=tile(i,F.PROP_LINK),axis=tile(i,F.PROP_AXIS)
        assert.equal(g.neighbor(i,axis),panel)
        assert.equal(tile(panel,F.PROP_KIND),F.CONTROL_PANEL)
        assert.ok(open(g.neighbor(i,(axis+1)%6))&&open(g.neighbor(i,(axis+5)%6)))
      }
    }
    minSight=Math.min(minSight,sight)
    controls.add(goal)
    layouts.add(hash)
    longest=Math.max(longest,depth[goal])
    shortest=Math.min(shortest,depth[goal])
    let middle=goal
    while(depth[middle]>depth[goal]/2)middle=parent[middle]
    if(routes(start(),middle).depth[goal]>0)alternate++
    ;[farm,works,harbour][kind-4](ids,at,seed)
    if(seed<16){
      reload()
      const before=snapshot()
      for(const id of [goal,14*39+19,start()]){
        for(const [w,h,zoom] of [[612,672,8],[1440,900,20],[1440,900,45],[612,672,68]])
          for(const angle of [0,.5,-.35,1.3,2.1,3.8,5.2])draw(id,w,h,zoom,angle)
      }
      assert.deepEqual(snapshot(),before)
      if(seed===0)assert.ok(g.exercise())
    }
  }
  console.log({kind,plans:layouts.size,controls:controls.size,shortest,longest,minSight,alternate})
  assert.equal(alternate,512)
  assert.ok(layouts.size>450&&controls.size>=10&&minSight>12)
}
// Travel to a matching district. Training above remains unrestricted.
for(let kind=4;kind<=6;++kind){
  let wins=0
  for(let seed=1;seed<=36;++seed){
    const order=dispatchPort(g,F,seed,kind).kind
    const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
    const id=job(F.JOB_ID,order),total=job(F.JOB_TOTAL,order)
    const credits=read(F.CREDITS),payroll=read(F.PAYROLL)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id)
    surfaceLeg30(g,F)
    act(F.JOB_ORDER,F.JOB_LAND,id)
    assert.equal(read(F.URBAN_KIND),kind)
    reload(true)
    if(kind===5&&!climbs){
      for(let n=0;n<15&&read(F.AUTOMATIC);n++)act(F.AUTO_STEP,read(F.ACTIVE))
      const actor=read(F.ACTIVE)
      g.previewPath(actor,base)
      if(g.routeInfo(0,F.PATH_AP)>0&&g.routeInfo(0,F.PATH_AP)<=unit(actor,F.AP)){
        act(F.MOVE,actor,base)
        assert.equal(unit(actor,F.CELL),base)
        reload(true)
        climbs++
      }
    }
    assert.ok(g.voyageAuto())
    const success=read(F.OUTCOME)===F.VICTORY
    if(success){
      if(order===F.JOB_DOWNLOAD)assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
      else assert.equal(job(F.SHUTTLE_INSIDE),job(F.SHUTTLE_PRESENT))
    }
    reload(true)
    act(F.RETURN_CREW)
    if(success){
      surfaceLeg30(g,F,true)
      act(F.PORT,1)
      act(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.CREDITS),credits+total-(read(F.PAYROLL)-payroll))
      assert.ok(!g.act(F.JOB_ORDER,F.JOB_CLAIM,id))
      wins++
    }
  }
  assert.ok(wins)
  console.log({kind,wins,orders:36})
}
assert.ok(climbs)
console.log({frames,peak,lifts,climbs})
