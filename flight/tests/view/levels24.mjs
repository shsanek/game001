// Drive the public Wasm commands. No fixture positions or simulated rolls.
// Pass earlier browser Wasm files as arguments to check v44 migration.
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance('dist/game.wasm')
const read=k=>g.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE)
const unit=(id,k)=>g.readGame(F.UNIT,id,k),cell=id=>unit(id,F.CELL)
const tile=(i,k)=>g.readGame(F.TILE,i,k)
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
const save=(sim=g)=>Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
const first=39*29,foot=id=>g.hexAt(tile(id,F.Q),tile(id,F.R))
const survey=()=>Array.from({length:read(F.TILES)},(_,i)=>tile(i,F.VISIBLE)+tile(i,F.EXPLORED))
function load(data,campaign){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  return campaign?g.restoreCampaign(data.length,F.GALAXY):g.restore(data.length)
}
function reload(campaign=false,version=58,bytes=save()){
  assert.equal(bytes.readUInt32LE(4),version)
  g.start(73,F.ORBIT)
  if(!campaign)assert.equal(load(bytes,true),0)
  assert.equal(load(bytes,campaign),campaign?version:1)
  assert.deepEqual(save(),bytes)
}
function reject(change){
  const before=save(),data=Buffer.from(before)
  change(data)
  let sum=2166136261
  for(const n of data.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  data.writeUInt32LE(sum,data.length-4)
  assert.equal(load(data,false),0)
  assert.deepEqual(save(),before)
}
function move(id,ap,fatigue){
  const actor=active(),old=unit(actor,F.AP),strain=unit(actor,F.FATIGUE)
  g.prepareZone(actor,F.MOVE,0)
  assert.equal(tile(id,F.ACTION_ZONE),1)
  assert.equal(g.previewPath(actor,id),1)
  assert.deepEqual([g.routeInfo(0,F.PATH_AP),g.routeInfo(0,F.PATH_FATIGUE)],[ap,fatigue])
  act(F.MOVE,actor,id)
  assert.equal(cell(actor),id)
  assert.deepEqual([old-unit(actor,F.AP),unit(actor,F.FATIGUE)-strain],[ap,fatigue])
}
function picks(){
  const data=save()
  for(const level of [0,1]){
    assert.equal(g.setCameraFloor(level),1)
    const id=level?first:foot(first)
    for(const angle of [0,-.8,1.3,2.1,3.8,5.2]){
      for(const width of [612,1440]){
        const view=[width,width===612?672:900,tile(id,F.X)+1,tile(id,F.Z),width/14,angle]
        const x=g.projectHex(id,F.X,...view),y=g.projectHex(id,F.Y,...view)
        assert.equal(g.pickObject(x,y,...view),id)
        assert.equal(g.pickScreen(x,y,...view),id)
        if(!level){
          const x2=g.projectHex(first,F.X,...view),y2=g.projectHex(first,F.Y,...view)
          assert.notEqual(g.pickObject(x2,y2,...view),first)
        }
        const n=g.draw(...view,1.7,-1,0,0,0,-1)
        assert.ok(n>g.opaqueCount()&&n<319990)
      }
    }
  }
  assert.deepEqual(save(),data)
}
function trip(seed,group,sim=g){
  const fleet=(i,k)=>sim.readGame(F.FLEET,i,k)
  assert.ok(sim.startCampaign(seed,F.START_SETTLERS))
  const route=[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>fleet(group,k))
  assert.ok(sim.act(F.COURSE,...route.map(x=>Math.round(x*1e3))))
  for(let n=0;n<64&&fleet(-1,F.FLEET_PENDING)<0;n++){
    if(fleet(group,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==group)assert.ok(sim.act(F.PURSUE,group))
    if(sim.readGame(F.SHIP,0,F.PAUSED))assert.ok(sim.act(F.PAUSE_FLIGHT))
    assert.ok(sim.act(F.ADVANCE,3600))
  }
  assert.equal(fleet(-1,F.FLEET_PENDING),group)
  assert.ok(sim.act(F.INTERCEPT))
  assert.equal(sim.readGame(F.GAME,0,F.SITE),F.ASTEROID)
}
let layouts=new Set(),firstMoves=0,barriers=0
for(const site of [5,6])for(let seed=0;seed<1000;seed++){
  assert.ok(g.startFormation(seed,F.ASTEROID,site))
  const last=read(F.TILES)-1
  assert.ok(last>=first+2&&last<=first+5)
  let passable=0,crossing=false
  const entries=save()
  const reserved=new Set(Array.from({length:read(F.UNITS)},(_,i)=>entries.readInt32LE(1056+i*4)))
  layouts.add(foot(first)+':'+last)
  for(let id=first;id<=last;id++){
    const below=foot(id)
    assert.equal(tile(id,F.STOREY),1)
    assert.equal(tile(below,F.STOREY),0)
    assert.equal(tile(id,F.COVER),F.OPEN)
    assert.ok(!reserved.has(below),'initially occupied footprint')
    if(tile(below,F.COVER)===F.OPEN){
      passable++
      if(id>first&&id<last)crossing||=[1,2].some(d=>[d,d+3].every(dir=>{
        const v=g.neighbor(below,dir)
        return v>=0&&tile(v,F.COVER)===F.OPEN&&g.contact(v,below)
      }))
    }
    assert.equal(g.contact(id,below),0)
    assert.equal(g.sight(id,below),F.BLOCKED_LINE)
    assert.equal(g.sight(below,id),F.BLOCKED_LINE)
    if(id===first||id===last){
      const stair=below+(id===first?-1:1)
      const known=tile(stair,F.EXPLORED)&&tile(id,F.EXPLORED)
      assert.ok(!reserved.has(stair))
      assert.equal(tile(below,F.COVER),F.OPEN)
      assert.equal(g.contact(stair,below),1)
      assert.ok(Array.from({length:6},(_,d)=>g.neighbor(stair,d)).some(v=>
        v>=0&&v!==below&&tile(v,F.COVER)===F.OPEN&&!reserved.has(v)&&g.contact(v,stair)))
      assert.ok(stair>=0&&tile(stair,F.COVER)===F.OPEN)
      assert.equal(g.neighbor(id,6),known?stair:-1)
      assert.equal(g.neighbor(stair,6),known?id:-1)
      assert.equal(g.contact(stair,id),1)
      assert.equal(g.contact(id,stair),1)
      assert.equal(g.sight(stair,id),F.CLEAR_LINE)
    }else assert.equal(g.neighbor(id,6),-1)
    if(id<last){
      assert.equal(g.neighbor(id,0),id+1)
      assert.equal(g.neighbor(id+1,3),id)
      assert.equal(g.contact(id,id+1),1)
      assert.equal(g.sight(id,foot(id+1)),F.BLOCKED_LINE)
    }
  }
  assert.ok(passable>=3)
  if(passable<last-first+1)barriers++
  else assert.ok(crossing,'missing lower crossing')
  firstMoves+=g.previewPath(active(),first)
  if(seed%100===0)reload()
}
assert.ok(layouts.size>150&&firstMoves>1800)
console.log('2000 mines',barriers,'over barriers,',2000-barriers,'over a cross-lane,',layouts.size,'distinct spans, first turn climbs',firstMoves)
assert.ok(g.startFormation(42,F.SURFACE,0))
assert.ok(g.restartApproach(1,F.ASTEROID,5))
const last=read(F.TILES)-1
const under=foot(first)
assert.equal(tile(last,F.EXPLORED),0)
assert.equal(tile(last,F.STAIR_TO),-1)
assert.equal(g.previewPath(active(),last),0)
assert.equal(g.routeInfo(0,F.PATH_STEPS),0)
assert.equal(g.act(F.SELECT,last),0)
assert.equal(g.act(F.MOVE,active(),last),0)
move(first,5,12)
assert.equal(tile(last,F.EXPLORED),1)
assert.equal(tile(last,F.STAIR_TO),560)
step()
move(under,6,12)
assert.deepEqual([cell(0),cell(3)],[first,under])
const discovered=survey()
picks()
reload()
assert.deepEqual(survey(),discovered)
assert.deepEqual([tile(first,F.OCCUPANT),tile(under,F.OCCUPANT)],[0,3])
reject(b=>b.writeUInt32LE(first,1056+3*4))
reject(b=>b.writeUInt32LE(44,4))
reject(b=>b[b.length-5]|=128)
reject(b=>b[b.length-7]&=~8)
for(let i=0;i<38&&active()!==0;i++)step()
assert.equal(active(),0)
move(first+4,8,16)
assert.equal(cell(3),under)
step()
for(let i=0;i<48&&active()!==0;i++)step()
assert.equal(active(),0)
move(last,2,4)
move(560,3,8)
reload()
console.log('Climb, cutaway, double occupancy, full crossing, descent, forged saves OK')
trip(8,7)
assert.equal(read(F.LOCATION),5)
// Follow the active floor with the same six cursor keys as on a flat map.
// Reload the uncommitted climb, then walk back down by the same stairs.
if(existsSync('dist/index.html')){
  const {loadPage}=await import('./packed.mjs')
  for(const [w,h] of [[612,672],[1440,900]]){
    const storage=new Map([['astera.stellar',save().toString('base64')]])
    const resume=()=>loadPage(w,h,true,'',false,()=>8,storage)
    const p=resume(),actor=active(),stair=tile(first,F.STAIR_TO)
    p.key('Digit0')
    p.key('KeyE',false,true)
    assert.equal(p.read(F.SELECTED),stair)
    p.key('PageDown')
    p.key('KeyD',false,true)
    assert.equal(p.read(F.SELECTED),foot(first))
    p.key('KeyA',false,true)
    p.key('PageUp')
    p.key('KeyD',false,true)
    assert.equal(p.read(F.SELECTED),first)
    assert.match(p.$('details').innerHTML,/Подъём/)
    const restored=resume()
    assert.deepEqual(restored.snapshot(),p.snapshot())
    assert.equal(restored.read(F.CAMERA_FLOOR),1)
    restored.key('Enter')
    assert.equal(restored.game.readGame(F.UNIT,actor,F.CELL),first)
    restored.key('KeyA',false,true)
    assert.equal(restored.read(F.SELECTED),stair)
    assert.match(restored.$('details').innerHTML,/Спуск/)
    restored.key('Enter')
    assert.equal(restored.game.readGame(F.UNIT,actor,F.CELL),stair)
  }
  console.log('Keyboard selection on both floors, reload, climb and return OK')
}
move(first,5,12)
step()
move(foot(first),6,12)
act(F.PLAN_ORDER,active(),F.MOVE)
reload(true)
assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
assert.deepEqual([cell(8),cell(2)],[first,foot(first)])
assert.ok(g.voyageAuto()&&read(F.OUTCOME))
reload(true)
act(F.RETURN_CREW)
assert.equal(read(F.CAMERA_FLOOR),-1)
trip(1,8)
assert.equal(read(F.LOCATION),6)
reload(true)
trip(3,7)
let hidden=false,attack=false,returned=false
for(let n=0;n<140&&!read(F.OUTCOME);n++){
  const actor=active(),enemy=read(F.AUTOMATIC)
  if(!enemy&&cell(17)>=first&&g.previewAttack(actor,cell(17))){
    assert.equal(g.actionInfo(F.HEIGHT_BONUS),-20)
    act(F.ATTACK,actor,cell(17))
    returned=true
    reload(true)
    break
  }
  const pos=cell(actor)
  step()
  if(!enemy)continue
  const actual=save().readInt32LE(1056+4*actor)
  if(actual>=first&&cell(actor)<0){
    hidden=true
    assert.equal(tile(actual,F.VISIBLE),0)
    assert.equal(tile(actual,F.OCCUPANT),-1)
    assert.equal(g.previewAttack(actor,cell(0)),0)
    reload(true)
  }
  if(pos>=first&&g.readGame(F.ACTION,0,F.ACTOR)===actor&&g.readGame(F.ACTION,0,F.SEQUENCE)===read(F.REVISION)){
    if(g.readGame(F.ACTION,0,F.HEIGHT_BONUS)===10)attack=true
    reload(true)
  }
}
assert.ok(hidden&&attack&&returned)
console.log('Voyage, planned order, hidden AI climbing, high and low shots, victory or defeat, return OK')
for(const old of process.argv.slice(2)){
  const prior=instance(old)
  assert.ok(prior.startFormation(8,F.ASTEROID,5))
  assert.ok(prior.restartApproach(1,F.ASTEROID,5))
  reload(false,44,save(prior))
  assert.equal(read(F.TILES),first)
  assert.equal(g.setCameraFloor(1),0)
  trip(8,7,prior)
  reload(true,44,save(prior))
  assert.equal(read(F.TILES),first)
  assert.ok(g.voyageAuto())
  reload(true,44)
  act(F.RETURN_CREW)
  console.log('v44 exercise and campaign OK',old)
}
