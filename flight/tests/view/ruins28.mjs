import {surfaceLeg30} from '../view/landing30.mjs'
// Exercise the packaged WebAssembly via its public commands. Check the
// actual contact graph, the sight line over a crater and save/import
// during the first mission of each district.
import assert from 'node:assert/strict'
import {dispatchPort} from './dispatch28.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/game.wasm'))).exports
const read=k=>g.readGame(F.GAME,0,k)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const city=()=>job(F.JOB_DISTRICT,F.JOB_DOWNLOAD)>=0?F.JOB_DOWNLOAD:F.JOB_SHUTTLE
const offer=()=>job(F.JOB_DISTRICT,city())<0?-1:job(F.JOB_ID,city())
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const rejected=(...args)=>{
  const was=data()
  assert.equal(g.act(...args),0)
  assert.deepEqual(data(),was)
}
function restore(bytes,voyage){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  return voyage?g.restoreCampaign(bytes.length,F.GALAXY):g.restore(bytes.length)
}
function reload(voyage=true){
  const before=data(),version=before.readUInt32LE(4)
  g.start(47,F.ORBIT)
  if(!voyage)assert.equal(restore(before,true),0)
  assert.equal(restore(before,voyage),voyage?version:1)
  assert.deepEqual(data(),before)
}
function rejectOtherDistrict(to){
  const before=data(),changed=Buffer.from(before)
  changed.writeUInt32LE(to,changed.length-8)
  let sum=2166136261
  for(const n of changed.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  changed.writeUInt32LE(sum,changed.length-4)
  assert.equal(restore(changed,true),0)
  assert.deepEqual(data(),before)
}
function launch(kind=job(F.JOB_DISTRICT,city())){
  const id=offer(),count=job(F.JOB_SIZE,city())
  assert.ok(id>0&&count>0)
  const payroll=read(F.PAYROLL),day=read(F.WORLD_DAY)
  const before=read(F.CREDITS),reward=job(F.JOB_TOTAL,city())
  rejected(F.JOB_ORDER,F.JOB_ACCEPT,id,8)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(job(F.JOB_DISTRICT),kind)
  assert.equal(job(F.JOB_TOTAL),reward)
  assert.equal(read(F.CREDITS),before+job(F.JOB_ADVANCE))
  reload()
  assert.equal(job(F.JOB_ACTION),F.JOB_NONE)
  surfaceLeg30(g,F)
  assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND),kind)
  assert.equal(data()[4],60)
  reload()
  rejectOtherDistrict((kind+1)%8)
  rejectOtherDistrict(8)
  return {id,before,reward,payroll,day}
}
function finish({id,before,reward,payroll,day}){
  assert.equal(g.voyageAuto(),1)
  const success=read(F.OUTCOME)===F.VICTORY
  reload()
  const transfer=job(F.JOB_KIND)===F.JOB_DOWNLOAD
  if(success){
    if(transfer)assert.equal(job(F.DATA_PROGRESS),job(F.JOB_DURATION))
    else{
      assert.ok(job(F.SHUTTLE_CARRIER)>=0)
      assert.equal(job(F.SHUTTLE_INSIDE),job(F.SHUTTLE_PRESENT))
    }
  }
  act(F.RETURN_CREW)
  assert.equal(read(F.URBAN_KIND),-1)
  reload()
  if(success){
    surfaceLeg30(g,F,true)
    act(F.PORT,1)
    assert.equal(job(F.JOB_EVENT,0),transfer?F.JOB_COPIED:F.JOB_EXTRACTED)
    assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
    act(F.JOB_ORDER,F.JOB_CLAIM,id)
    assert.equal(read(F.CREDITS),before+reward-(read(F.PAYROLL)-payroll))
    rejected(F.JOB_ORDER,F.JOB_CLAIM,id)
    if(day===read(F.WORLD_DAY))assert.equal(offer(),-1)
    reload()
  }
  return success
}
function flood(origin,block=-1,outside=0){
  const depth=new Int32Array(read(F.TILES)).fill(-1),q=[origin]
  depth[origin]=0
  for(let p=0;p<q.length;p++){
    for(let d=0;d<7;d++){
      const v=g.neighbor(q[p],d)
      if(v<0||depth[v]!==-1||tile(v,F.COVER)!==F.OPEN||!g.contact(q[p],v))continue
      if(outside&&tile(v,F.DISTRICT_PART)===F.LOT_HALL&&tile(v,F.DISTRICT_ZONE)!==outside)continue
      if(block>=0&&g.hexDistance(v,block)<=1)continue
      depth[v]=depth[q[p]]+1
      q.push(v)
    }
  }
  return depth
}
const neighbors=id=>Array.from({length:6},(_,d)=>g.neighbor(id,d)).filter(v=>v>=0)
const zoneOf=id=>tile(id,F.DISTRICT_ZONE)
const cellSet=(goal,z)=>neighbors(goal).some(v=>zoneOf(v)===z)
for(let kind=1;kind<=3;kind++){
  const controls=new Set(),variants=new Set()
  let longest=0,shortest=100,peak=0,total=0,minWall=2000,maxWall=0,maxOpaque=0,routes=0,mean=0
  for(let seed=0;seed<512;seed++){
    assert.equal(g.startUrban(seed,kind,0),1,'seed '+seed)
    const n=read(F.TILES),start=unit(0,F.CELL),goal=read(F.URBAN_GOAL)
    assert.equal(n,39*29)
    assert.equal(tile(goal,F.DISTRICT_ZONE),[0,2,4,32][kind])
    assert.ok(cellSet(goal,[0,19,26,33][kind]))
    assert.equal(tile(goal,F.PROP_KIND),F.PROP_NONE)
    const d=flood(start)
    const street=flood(start,-1,kind===3?8:tile(goal,F.DISTRICT_ZONE))
    assert.ok(street[goal]>0,'outside access '+kind+' '+seed)
    assert.ok(neighbors(goal).filter(v=>d[v]>=0).length>=2)
    const counts=new Map()
    let walls=0,open=0,doors=0,drums=0,hash=1,screened=0
    for(let i=0;i<n;++i){
      const part=tile(i,F.DISTRICT_PART),prop=tile(i,F.PROP_KIND)
      const zone=tile(i,F.DISTRICT_ZONE)
      counts.set(zone,(counts.get(zone)||0)+1)
      if(part===F.LOT_WALL)walls++
      if(part===F.LOT_GATE){
        const around=neighbors(i)
        assert.ok(around.some(v=>tile(v,F.DISTRICT_PART)===F.LOT_WALL))
        assert.ok(around.some(v=>tile(v,F.DISTRICT_PART)===F.LOT_HALL))
        assert.ok(around.filter(v=>d[v]>=0).length>=2)
      }
      if(kind===1&&zone===43&&Math.floor(i/39)===14){
        assert.ok(tile(i,F.LEVEL)<0)
        assert.equal(tile(i-3,F.COVER),F.OPEN)
        assert.equal(tile(i+3,F.COVER),F.OPEN)
        assert.equal(g.sight(i-3,i+3),F.CLEAR_LINE)
        assert.equal(d[i],-1)
      }
      hash=Math.imul(hash^(part*256+tile(i,F.DISTRICT_ZONE)),16777619)
      if(tile(i,F.COVER)===F.OPEN){
        open++
        assert.ok(d[i]>=0,'island '+i+' on '+seed)
      }
      // A wall that separates two open cells denies the shot between
      // them even though orbital observations supply the full street plan.
      if(part===F.LOT_WALL){
        for(let k=0;k<3;k++){
          const a=g.neighbor(i,k),b=g.neighbor(i,k+3)
          if(a<0||b<0||tile(a,F.COVER)!==F.OPEN||tile(b,F.COVER)!==F.OPEN)continue
          if(g.hexDistance(a,b)===2&&g.sight(a,b)===F.BLOCKED_LINE)screened++
        }
      }
      if(prop===F.DOOR_SHUT){
        const panel=tile(i,F.PROP_LINK),axis=tile(i,F.PROP_AXIS)
        assert.equal(tile(panel,F.PROP_LINK),i)
        assert.equal(tile(panel,F.PROP_KIND),F.CONTROL_PANEL)
        assert.equal(g.neighbor(i,axis),panel)
        assert.equal(tile(i,F.COVER),F.HIGH_COVER)
        for(const delta of [1,5])assert.ok(d[g.neighbor(i,(axis+delta)%6)]>=0,'door face '+kind+' '+seed)
        doors++
      }
      if(prop===F.PULSE_DRUM){
        assert.ok(neighbors(i).some(v=>tile(v,F.DISTRICT_PART)===F.LOT_CRATE))
        drums++
      }
    }
    assert.ok(open>650&&drums===3&&doors===[0,1,2,0][kind]&&screened>=20)
    if(kind===1){
      assert.equal(counts.get(17),5)
      assert.ok(counts.get(13)>30&&counts.get(12)>5&&counts.get(14)>35)
    }
    if(kind===2){
      assert.equal(counts.get(29),1)
      assert.equal(counts.get(24),6)
      assert.equal(counts.get(25),9)
    }
    if(kind===3){
      assert.equal(counts.get(33),1)
      assert.equal(counts.get(34),1)
      assert.equal(counts.get(36),7)
      assert.ok(counts.get(31)>48)
    }
    minWall=Math.min(minWall,walls)
    maxWall=Math.max(maxWall,walls)
    mean+=d[goal]
    controls.add(goal)
    variants.add(hash)
    longest=Math.max(longest,d[goal])
    shortest=Math.min(shortest,d[goal])
    // Temporarily block the middle seven hexes of one shortest route.
    let middle=goal
    while(d[middle]>d[goal]/2){
      let prev=middle
      for(let k=0;k<6;k++){
        const v=g.neighbor(middle,k)
        if(d[v]===d[middle]-1){middle=v;break}
      }
      assert.notEqual(prev,middle)
    }
    if(flood(start,middle)[goal]>0)routes++
    if(seed<16){
      reload(false)
      for(const angle of [0,.5,-.35,1.3,2.1,3.8,5.2]){
        for(const [w,h,zoom] of [[612,672,8],[1440,900,20],[1440,900,45],[612,672,68]]){
          const view=[w,h,tile(goal,F.X),tile(goal,F.Z),zoom,angle]
          const x=g.projectHex(goal,F.X,...view),y=g.projectHex(goal,F.Y,...view)
          assert.equal(g.pickScreen(x,y,...view),goal)
          assert.equal(g.pickObject(x,y,...view),goal)
          const n=g.draw(...view,1.7,-1,0,0,0,-1)
          assert.ok(n>g.opaqueCount()&&n<319990,n)
          peak=Math.max(peak,n)
          maxOpaque=Math.max(maxOpaque,g.opaqueCount())
          total++
        }
      }
    }
  }
  console.log({kind,layouts:variants.size,controls:controls.size,shortest,longest,mean:mean/512,routes,minWall,maxWall,total,peak,maxOpaque})
  assert.ok(variants.size>400&&controls.size>=8)
  assert.equal(routes,512)
  let wins=0
  for(let seed=1;seed<=15;seed++){
    dispatchPort(g,F,seed,kind)
    if(finish(launch(kind)))wins++
  }
  console.log('Campaign victories',wins,'/ 15')
  assert.ok(wins)
}
