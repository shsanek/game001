import {surfaceLeg30} from '../view/landing30.mjs'
// Run against the packed game. AI positions for topology checks are read
// from the actual save, not exposed by the UI before the party spots them.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gunzipSync} from 'node:zlib'
const legacy=JSON.parse(readFileSync(new URL('./urban28-saves.json',import.meta.url)))
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/game.wasm'))).exports
const read=k=>g.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),cell=id=>unit(id,F.CELL)
const tile=(i,k)=>g.readGame(F.TILE,i,k),floor=i=>tile(i,F.STOREY)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const W=29,H=13,B=W*H
function load(bytes,campaign){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  return campaign?g.restoreCampaign(bytes.length,F.GALAXY):g.restore(bytes.length)
}
function reload(voyage=false){
  const before=data()
  assert.equal(before.readUInt32LE(4),60)
  g.start(47,F.ORBIT)
  assert.equal(load(before,voyage),voyage?60:1)
  assert.deepEqual(data(),before)
}
function reject(change){
  const before=data(),bad=Buffer.from(before)
  change(bad)
  let sum=2166136261
  for(const n of bad.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  bad.writeUInt32LE(sum,bad.length-4)
  assert.equal(load(bad,false),0)
  assert.deepEqual(data(),before)
}
function launchSigned(seed){
  const original=gunzipSync(Buffer.from(legacy[seed===1?7:8],'base64'))
  assert.equal(load(original,true),original[4])
  assert.deepEqual(data(),original)
  act(F.PORT,1)
  assert.equal(job(F.JOB_KIND),F.JOB_URBAN)
  act(F.JOB_ORDER,F.JOB_LAND,job(F.JOB_ID))
  assert.equal(read(F.URBAN_KIND),7)
}
function launch(seed){
  assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
  act(F.SELECT,0)
  for(let n=0;n<20&&g.readGame(F.SHIP,0,F.UNDERWAY);n++)act(F.ADVANCE,3600)
  assert.equal(read(F.DOCKED),0)
  if(F.WAR_DISTRICTS!==undefined && !(tile(0,F.WAR_DISTRICTS)&(1<<7)))return -1
  act(F.PORT,1)
  const kind=[F.JOB_DOWNLOAD,F.JOB_SHUTTLE].find(i=>job(F.JOB_DISTRICT,i)===7)
  if(kind===undefined)return -1
  const id=job(F.JOB_ID,kind)
  act(F.JOB_ORDER,F.JOB_ACCEPT,id)
  assert.equal(job(F.JOB_DISTRICT),7)
  surfaceLeg30(g,F)
  act(F.JOB_ORDER,F.JOB_LAND,id)
  assert.equal(read(F.URBAN_KIND),7)
  return id
}
function flood(origin,blocked=-1){
  const depth=new Int32Array(read(F.TILES)).fill(-1),q=[origin]
  depth[origin]=0
  for(let p=0;p<q.length;p++)for(let d=0;d<7;d++){
    const v=g.neighbor(q[p],d)
    if(v<0||depth[v]!==-1||tile(v,F.COVER)!==F.OPEN||!g.contact(q[p],v))continue
    if(d===6&&(blocked===-2||blocked===v||blocked===q[p]))continue
    depth[v]=depth[q[p]]+1
    q.push(v)
  }
  return depth
}
const controls=new Set(),variants=new Set()
let longest=0,shortest=100,peak=0,total=0
for(let seed=0;seed<512;seed++){
  assert.equal(g.startUrban(seed,7,0),1,'seed '+seed)
  const n=read(F.TILES),start=cell(0),goal=read(F.URBAN_GOAL)
  assert.deepEqual([read(F.COLUMNS),read(F.ROWS),n,floor(goal),floor(start)],[W,H,3*B,2,0])
  assert.equal(tile(goal,F.DISTRICT_PART),F.LOT_HALL)
  assert.equal(tile(goal,F.DISTRICT_ZONE),6)
  assert.equal(tile(goal,F.VISIBLE),0)
  const d=flood(start),open=[0,0,0],up=[0,0,0],walls=[0,0,0]
  assert.equal(flood(start,-2)[goal],-1)
  let hash=1,pick=[start,-1,goal]
  for(let i=0;i<n;++i){
    const part=tile(i,F.DISTRICT_PART),f=floor(i)
    assert.equal(f,Math.floor(i/B))
    hash=Math.imul(hash^(part*256+tile(i,F.DISTRICT_ZONE)),16777619)
    if(tile(i,F.COVER)===F.OPEN){
      open[f]++
      assert.ok(d[i]>=0,'island '+i+' on '+seed)
      if(i>=B&&tile(i-B,F.COVER)===F.OPEN){
        assert.equal(g.sight(i,i-B),F.BLOCKED_LINE)
        assert.equal(g.sight(i-B,i),F.BLOCKED_LINE)
        assert.equal(g.contact(i-B,i),0)
      }
    }
    const other=tile(i,F.STAIR_TO)
    if(other>=0){
      assert.equal(g.neighbor(i,6),other)
      assert.equal(tile(other,F.STAIR_TO),i)
      assert.equal(g.contact(i,other),1)
      assert.equal(tile(i,F.COVER),F.OPEN)
      assert.equal(g.sight(i,other),F.CLEAR_LINE)
      assert.equal(g.sight(i-1,other+1),F.BLOCKED_LINE)
      if(other>i){
        up[f]++
        assert.equal(floor(other),f+1)
        assert.ok(flood(start,i)[goal]>0,'blocked stair '+seed+' '+i)
        if(f===0)pick[1]=other
      }
    }
    if(part===F.LOT_WALL){
      for(let k=0;k<3;k++){
        const a=g.neighbor(i,k),b=g.neighbor(i,k+3)
        if(a<0||b<0||tile(a,F.COVER)!==F.OPEN||tile(b,F.COVER)!==F.OPEN)continue
        assert.equal(g.sight(a,b),F.BLOCKED_LINE)
        walls[f]++
      }
    }
  }
  assert.ok(open.every(x=>x>=75)&&walls.every(x=>x>=3))
  assert.deepEqual(up,[2,2,0])
  const before=data()
  for(let actor=12;actor<18;actor++){
    const id=before.readInt32LE(1056+4*actor)
    assert.equal(floor(id),actor===13?1:2)
    assert.equal(cell(actor),-1)
    assert.equal(tile(id,F.OCCUPANT),-1)
  }
  variants.add(hash);controls.add(goal)
  longest=Math.max(longest,d[goal]);shortest=Math.min(shortest,d[goal])
  if(seed<16){
    for(let f=0;f<=2;f++){
      assert.equal(g.setCameraFloor(f),1)
      const id=pick[f]
      assert.equal(g.pick(tile(id,F.X),tile(id,F.Z)),id)
      assert.equal(g.hexAt(tile(id,F.Q),tile(id,F.R)),id)
      for(const angle of [0,.5,-.35,1.3,2.1,3.8,5.2]){
        for(const [w,h,zoom] of [[612,672,8],[1440,900,20],[1440,900,45],[612,672,68]]){
          const view=[w,h,tile(id,F.X),tile(id,F.Z),zoom,angle]
          const x=g.projectHex(id,F.X,...view),y=g.projectHex(id,F.Y,...view)
          assert.equal(g.pickScreen(x,y,...view),id)
          assert.equal(g.pickObject(x,y,...view),id)
          const count=g.draw(...view,1.7,-1,0,0,0,-1)
          assert.ok(count>=g.opaqueCount()&&count>4000&&count<319990,count)
          peak=Math.max(peak,count)
          total++
        }
      }
    }
    assert.equal(g.setCameraFloor(3),0)
    assert.deepEqual(data(),before)
  }
  reload()
}
console.log({layouts:variants.size,controls:controls.size,shortest,longest,total,peak})
assert.ok(variants.size>300&&controls.size>=6)
function turn(who){
  for(let n=0;n<60&&(active()!==who||read(F.AUTOMATIC));++n)
    act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
  assert.equal(active(),who)
}
function walk(target){
  const a=active()
  assert.ok(g.previewPath(a,target))
  act(F.MOVE,a,target)
  assert.equal(cell(a),target)
}
// A defender walks up and down a real flight. Reload with a selected
// landing and verify the occupied cells after both changes of level.
assert.ok(g.startUrban(10,7,0))
for(const id of [92,96]){
  turn(0)
  walk(id)
  act(F.END_TURN,0)
}
turn(0)
act(F.SELECT,474)
reload()
assert.equal(read(F.CAMERA_FLOOR),1)
for(const id of [474,96]){
  assert.ok(g.previewPath(0,id))
  assert.deepEqual([g.routeInfo(0,F.PATH_AP),g.routeInfo(0,F.PATH_FATIGUE)],[3,8])
  walk(id)
  reload()
}
reject(b=>b.writeUInt32LE(96,1056+3*4))
reject(b=>b.writeUInt32LE(2*B+6*W+13,1056))
reject(b=>b.writeUInt32LE(9,b.length-8))
// Real pulse from the lower run-out against an enemy on the top step.
assert.ok(g.startUrban(0,7,0))
for(const id of [267,270,-1]){
  turn(8)
  if(id>=0)walk(id)
  act(F.END_TURN,8)
}
turn(8)
assert.equal(cell(8),270)
assert.ok(g.previewAttack(8,649))
assert.equal(g.actionInfo(F.HEIGHT_BONUS),-20)
act(F.ATTACK,8,649)
reload()
console.log('landings, costs, shooting through open stairwell, rejected forged saves OK')
// Two withdrawal cases: enemy blocks the short way to the top pad on
// world 1, but on world 3 the same mercenary evacuates through the roof.
for(const [seed,route] of [[1,[93,474,477,858]],[3,[93,97,477,915]]]){
  launchSigned(seed)
  for(const id of route){
    turn(2)
    walk(id)
    reload(true)
    if(id<B*2)act(F.END_TURN,2)
  }
  assert.equal(floor(cell(2)),2)
  act(F.RETREAT,2)
  const via=new Set()
  let exit=-1
  for(let n=0;n<200&&!read(F.OUTCOME);n++){
    const actor=active()
    if(actor===2)via.add(floor(cell(2)))
    act(F.AUTO_STEP,actor)
    if(actor===2&&unit(2,F.EVACUATED))exit=read(F.SELECTED)
  }
  assert.equal(read(F.OUTCOME),F.RETREATED)
  assert.equal(unit(2,F.EVACUATED),1)
  assert.equal(via.size,seed===1?3:1)
  assert.equal(floor(exit),seed===1?0:2)
  assert.equal(tile(exit,F.DISTRICT_PART),F.LOT_DOCK)
  reload(true)
  act(F.RETURN_CREW)
  assert.equal(job(F.JOB_ID),-1)
  console.log('evacuation',seed,Array.from(via),exit)
}
let wins=0,sorties=0
for(let seed=1;seed<=4096&&sorties<36;++seed){
  const id=launch(seed)
  if(id<0)continue
  ++sorties
  assert.ok(g.voyageAuto(),'auto '+seed)
  reload(true)
  if(read(F.OUTCOME)===F.VICTORY){
    wins++
    if(job(F.JOB_KIND)===F.JOB_DOWNLOAD){
      const actor=job(F.DATA_HOLDER)
      assert.ok(actor>=0&&actor<12&&floor(cell(actor))===2)
    }else{
      assert.ok(job(F.SHUTTLE_CARRIER)>=0)
      assert.equal(floor(cell(job(F.SHUTTLE_CARRIER))),0)
    }
    act(F.RETURN_CREW)
    surfaceLeg30(g,F,true)
    act(F.PORT,1)
    act(F.JOB_ORDER,F.JOB_CLAIM,id)
    assert.equal(job(F.JOB_ID),-1)
  }
}
assert.equal(sorties,36)
assert.ok(wins>0)
console.log('first port',wins,'wins in 36 sorties')
// Occupation of one footprint by two crew, on different levels.
assert.ok(g.startUrban(10,7,0))
for(const [actor,target] of [[0,92],[2,181],[0,96],[2,126],[0,503]]){
  turn(actor)
  walk(target)
  if(target!==503)act(F.END_TURN,actor)
}
assert.equal(g.sight(126,503),F.BLOCKED_LINE)
assert.equal(tile(503,F.OTHER_FLOOR),126)
reload()
for(const id of [126,503]){
  assert.equal(tile(id,F.OCCUPANT),id===126?2:0)
  assert.ok(g.setCameraFloor(floor(id)))
  assert.equal(g.pick(tile(id,F.X),tile(id,F.Z)),id)
}
for(let seed=0;seed<36;seed++){
  assert.ok(g.startUrban(seed,7,0))
  assert.ok(g.exercise(), 'exercise '+seed)
  assert.equal(read(F.URBAN_KIND),7)
  assert.equal(read(F.SEED),seed+1)
}
console.log('stacked occupancy and 36 training battles OK')
for(const old of process.argv.slice(2)){
  const prior=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(old))).exports
  for(let seed=0;seed<40;seed++){
    assert.ok(prior.startUrban(seed,0,0))
    const before=Buffer.from(new Uint8Array(prior.memory.buffer,prior.savePtr(),prior.saveSize()))
    assert.equal(load(before,false),1)
    assert.deepEqual(data(),before)
  }
  console.log('40 v60 centre saves imported from',old)
}
const {loadPage}=await import('./packed.mjs')
launchSigned(1)
for(let i=0;read(F.AUTOMATIC)&&i<16;i++)act(F.AUTO_STEP,active())
for(const [w,h] of [[612,672],[1440,900]]){
  const storage=new Map([['astera.stellar',data().toString('base64')]])
  const page=loadPage(w,h,true,'',false,()=>1,storage)
  assert.equal(page.read(F.CAMERA_FLOOR),0)
  for(const [key,floor] of [['PageUp',1],['PageUp',2],['PageUp',2],['PageDown',1],['PageDown',0]]){
    page.key(key)
    assert.equal(page.read(F.CAMERA_FLOOR),floor)
  }
}
console.log('keyboard floor controls OK')
