import {dock31} from '../view/dock31.mjs'
// Browser Wasm only. Optional argument is a v22 game.wasm archive.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=instance('dist/game.wasm')
let g=current,loads=0
const all=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const get=(type,i,k)=>g.readGame(type,i,k),read=k=>get(F.GAME,0,k),ship=k=>get(F.SHIP,0,k)
const band=(id,k)=>get(F.FLEET,id,k),pending=()=>band(-1,F.FLEET_PENDING)
const act=(c,a=0,b=0,d=0)=>assert.equal(g.act(c,a,b,d),1,'command '+[c,a,b,d]+' seed '+read(F.WORLD_SEED))
const start=(seed,origin)=>assert.equal(g.startCampaign(seed,origin),1)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function load(data=save()){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(save(),data)
  ++loads
}
function tick(n=3600){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,n)
}
const origins=[F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]
const unit=(id,k)=>get(F.UNIT,id,k),tile=(id,k)=>get(F.TILE,id,k)
const hull=(k,id=-1)=>get(F.HULL,id,k)
const job=(k,i=-1)=>get(F.JOB,i,k)
const roster=()=>all(read(F.ROSTER_COUNT),id=>get(F.PERSON,id,F.PERSON_ID))
function meet(id,invite){
  act(F.COURSE,...[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>Math.round(1000*band(id,k))))
  for(let i=0;i<360&&pending()<0;++i){
    tick(invite?540:3600)
    if(pending()<0&&invite&&band(id,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
  }
  if(pending()!==id)return false
  assert.equal(band(id,F.FLEET_INVITED),+invite)
  return true
}
function clash(id,invite){
  const before=save()
  assert.equal(hull(F.HULL_DEFENDING),0)
  assert.equal(band(id,F.FLEET_BOARDING),0)
  assert.equal(g.act(F.INTERCEPT,0,0,0),0)
  assert.equal(g.act(F.IRT_CLASH,1,0,0),0)
  assert.deepEqual(save(),before)
  act(F.IRT_CLASH)
  const hold=save()
  assert.equal(band(id,F.FLEET_BOARDING),1)
  assert.equal(hull(F.HULL_DEFENDING),+!invite)
  for(const [cmd,a] of [[F.IRT_CLASH,0],[F.IRT_REPLY,0],[F.IRT_REPLY,1],[F.ADVANCE,1],[F.COURSE,0]])
    assert.equal(g.act(cmd,a,0,0),0)
  assert.deepEqual(save(),hold)
  load()
  const names=roster(),clock=read(F.WORLD_TICKS)
  dock31(g,F)
  assert.equal(read(F.SCENARIO),F.TACTICAL)
  assert.equal(read(F.SITE),F.DECK)
  const own=[F.DECK_VESPER,F.DECK_SWIFT,F.DECK_ARGOS][hull(F.HULL_ID)]
  assert.equal(read(F.DECK_MODEL),invite?(id===13?F.DECK_NEEDLE:F.DECK_MANTLE):own)
  assert.equal(read(F.INFILTRATION),0)
  assert.equal(read(F.BEACON_CELL),-1)
  assert.equal(read(F.ROUND),1)
  assert.equal(read(F.WORLD_TICKS),clock)
  assert.deepEqual(roster(),names)
  assert.equal(hull(F.HULL_DEFENDING),+!invite)
  load()
}
function site(){
  const cells=all(read(F.TILES),i=>i)
  const open=cells.filter(c=>tile(c,F.COVER)===F.OPEN)
  let fog=0
  for(const c of cells){
    assert.equal(tile(c,F.EXPOSURE),0)
    if(!tile(c,F.EXPLORED)){fog++;assert.equal(tile(c,F.OCCUPANT),-1)}
  }
  assert.ok(fog>500)
  const seen=new Set([unit(0,F.CELL)])
  for(const c of seen){
    for(let d=0;d<6;d++){
      const n=g.neighbor(c,d)
      if(n>=0&&tile(n,F.COVER)===F.OPEN&&g.contact(c,n))seen.add(n)
    }
  }
  assert.equal(seen.size,open.length,'all compartments reachable')
  for(const x of [0,38])assert.ok(open.some(c=>c%39===x))
  return {zones:new Set(open.map(c=>tile(c,F.DISTRICT_ZONE))),area:open.length,
    signature:cells.map(c=>[F.DISTRICT_ZONE,F.DISTRICT_PART,F.LEVEL].map(k=>tile(c,k)).join('')).join('/')}
}
// Fund the modules through local mail and archive jobs. The settlers also sell excess personal gear.
function port(id){
  if(read(F.PORT_OPEN))act(F.PORT)
  act(F.SELECT,id)
  for(let i=0;i<100;i++){
    if(pending()>=0)act(F.AVOID)
    if(!ship(F.UNDERWAY))break
    tick()
  }
  assert.equal(read(F.DOCKED),id)
  act(F.PORT,1)
}
function outfit(){
  port(0);act(F.PORT);act(F.DESCEND);port(1)
  if(hull(F.HULL_ID)===F.ARGOS){
    for(let i=2;i<read(F.ROSTER_COUNT);i++)for(const slot of [F.BACKUP,F.SPARE,F.HELMET,F.SUIT,F.MODULE]){
      const serial=g.personItem(i,slot,F.SERIAL)
      if(serial<0)continue
      act(F.STOW_ITEM,i,slot,serial)
      act(F.SELL_CARGO,read(F.CARGO_COUNT)-1,serial)
    }
  }
  for(let i=0;i<100&&read(F.CREDITS)<2030;++i){
    while(read(F.PROVISIONS)<2*read(F.FOOD_RATE)&&get(F.MARKET,F.FOOD_PACK,F.CAN_BUY)===1)
      act(F.BUY_CARGO,F.FOOD_PACK)
    const from=read(F.DOCKED),archive=job(F.JOB_ID,F.JOB_ARCHIVE)>0
    const kind=archive?F.JOB_ARCHIVE:F.JOB_DELIVERY
    if(job(F.JOB_ID,kind)<0){port(from===1?2:1);continue}
    const id=job(F.JOB_ID,kind)
    act(F.JOB_ORDER,F.JOB_ACCEPT,id)
    if(archive){port(0);act(F.JOB_ORDER,F.JOB_COLLECT,id);port(from)}
    else port(all(read(F.TOWNS),t=>get(F.TOWN,t,F.UID)).indexOf(job(F.JOB_TARGET)))
    act(F.JOB_ORDER,F.JOB_CLAIM,id)
  }
  if(read(F.DOCKED)!==0)port(0)
  assert.ok(read(F.CREDITS)>=2000)
  act(F.PORT);act(F.ASCEND)
}
const shapes=new Set()
for(const origin of origins){
  start(origin===F.START_SETTLERS?19:0,origin)
  outfit()
  const docked=save(),areas=[]
  for(let mods=0;mods<4;mods++){
    load(docked)
    assert.equal(hull(F.HULL_ID),origin)
    act(F.PORT,1)
    for(let n=0;n<2;n++)if(mods&(1<<n))act(F.INSTALL,n)
    act(F.PORT)
    assert.ok(meet(13,false))
    act(F.PLACE_MEMBER,0,0)
    clash(13,false)
    const layout=site()
    for(let i=0;i<read(F.CREW_COUNT);i++)assert.equal(unit(i,F.CELL),unit(i,F.ENTRY_CELL))
    for(const n of [0,1])assert.equal(layout.zones.has(n?F.BAY_MEDICAL:F.BAY_BUNKS),!!(mods&(1<<n)))
    assert.ok(!layout.zones.has(F.BAY_RESONATOR))
    shapes.add(layout.signature)
    areas.push(layout.area)
  }
  console.log('Player ship',origin,'walkable cells',areas)
}
assert.equal(shapes.size,12)
for(const id of [13,14]){
  start(id===13?2:7,F.START_FOUNDERS)
  assert.ok(meet(id,true));clash(id,true)
  const layout=site()
  assert.ok(layout.zones.has(F.BAY_RESONATOR)&&layout.zones.has(id===13?F.BAY_FORK:F.BAY_NURSERY))
  shapes.add(layout.signature)
  console.log('Irt hull',id,'walkable cells',layout.area)
}
assert.equal(shapes.size,14)
const crew=id=>all(6,i=>[F.FLEET_IRT_ID0,F.FLEET_IRT_ROLE0,F.FLEET_IRT_NAME0].map(k=>band(id,k+i)))
const living=()=>all(6,i=>unit(i+12,F.HP)>0?1<<i:0).reduce((a,b)=>a|b)
const names=[F.IRT_CHORD,F.IRT_SNARE,F.IRT_BASH]
function retreat(mask){
  // Fire from the starting lines, then withdraw when one enemy falls.
  for(let turn=0;turn<100&&!read(F.OUTCOME);turn++){
    const actor=read(F.ACTIVE)
    if(read(F.AUTOMATIC)){act(F.AUTO_STEP,actor);continue}
    if(living()!==mask){
      act(F.RETREAT,actor)
      load()
      return
    }
    const target=[12,13,14,15].map(i=>unit(i,F.CELL)).find(c=>c>=0&&g.previewAttack(actor,c))
    if(target!==undefined)act(F.ATTACK,actor,target)
    else act(F.END_TURN,actor)
  }
  assert.fail('Unable to force a partial loss')
}
function boarding(id,invite,count,withdraw=false){
  const before=crew(id),occupied=band(id,F.FLEET_MASK)
  assert.equal(new Set(before.map(row=>row[2]).filter(n=>n>=0)).size,band(id,F.FLEET_SIZE))
  load()
  clash(id,invite)
  assert.equal(living(),occupied)
  for(let seat=0;seat<6;seat++){
    const actor=12+seat,rank=unit(actor,F.FOE_ROLE)
    if(rank<0)continue
    const technique=names[before[seat][1]-F.IRT_VOICE]
    assert.equal(rank,F.CHOIR_VOICE+before[seat][1]-F.IRT_VOICE)
    assert.equal(Math.floor(unit(actor,F.AVAILABLE_ACTIONS)/2**technique)%2,1)
  }
  if(withdraw)retreat(occupied)
  assert.ok(g.voyageAuto())
  if(withdraw)assert.equal(read(F.OUTCOME),F.RETREATED)
  for(let row=0;row<read(F.ATTEMPTS);row++){
    const a=k=>get(F.ACTION,row,k)
    const type=a(F.ACTION_TYPE)
    if(!names.includes(type))continue
    const ix=names.indexOf(type)
    assert.equal(before[a(F.ACTOR)-12][1],F.IRT_VOICE+ix)
    ++count.attempts[ix]
    const effect=[a(F.CHORD_AFFECTED)>0,a(F.PUSH_CELL)>=0,a(F.STUN_APPLIED)>0][ix]
    if(!effect)continue
    assert.equal(a(F.HIT),1)
    if(type===F.IRT_CHORD)assert.equal(a(F.CHORD_AFFECTED)&(1<<a(F.VICTIM)),0)
    if(type===F.IRT_SNARE){
      assert.equal(a(F.DISTANCE),2)
      assert.ok(a(F.DEFENDER_FATIGUE)<=17)
      assert.ok(g.contact(a(F.FROM_CELL),a(F.PUSH_CELL)))
    }
    if(type===F.IRT_BASH)assert.ok(a(F.STUN_ROLL)>0&&a(F.STUN_ROLL)<=40)
    ++count.effects[ix]
  }
  const survivors=living(),hp=hull(F.HULL_AFTER),victory=read(F.OUTCOME)===F.VICTORY
  if(victory)count.won++
  if(invite)assert.equal(hp,hull(F.HULL_HP))
  else if(victory)assert.ok(hp>=80&&hp<=92)
  else assert.equal(hp,50)
  load();act(F.RETURN_CREW);load()
  assert.equal(pending(),-1)
  assert.equal(hull(F.HULL_HP),hp)
  assert.equal(hull(F.HULL_DEFENDING),0)
  assert.equal(band(id,F.FLEET_VISITS),1)
  assert.equal(band(id,F.FLEET_BOARDING),0)
  assert.equal(band(id,F.FLEET_PASS),0)
  if(!survivors){
    assert.equal(band(id,F.FLEET_VISIBLE),0)
    assert.equal(band(id,F.FLEET_RESULT),F.VICTORY)
    assert.equal(g.act(F.PURSUE,id,0,0),0)
    ++count.cleared
    return
  }
  assert.equal(band(id,F.FLEET_MASK),survivors)
  const expected=before.map((row,i)=>survivors&(1<<i)?row:[-1,-1,-1])
  assert.deepEqual(crew(id),expected)
  if(!read(F.ROSTER_COUNT)||survivors===occupied)return
  tick(1)
  assert.equal(pending(),-1)
  act(F.PURSUE,id)
  for(let i=0;i<20&&pending()<0;++i)tick(180)
  assert.equal(pending(),id)
  assert.deepEqual(crew(id),expected)
  clash(id,true)
  assert.equal(living(),survivors)
  assert.ok(g.voyageAuto())
  load();act(F.RETURN_CREW);load()
  assert.equal(band(id,F.FLEET_VISITS),2)
  assert.equal(hull(F.HULL_HP),hp)
  ++count.returned
}
for(const invite of [false,true]){
  const count={met:[0,0],won:0,cleared:0,returned:0,attempts:[0,0,0],effects:[0,0,0]}
  for(let seed=0;seed<32;seed++)for(const id of [13,14]){
    start(seed,origins[seed%3])
    if(!meet(id,invite))continue
    ++count.met[id-13]
    boarding(id,invite,count)
  }
  start(invite?0:1,F.START_SETTLERS)
  assert.ok(meet(13,invite))
  boarding(13,invite,count,true)
  console.log(invite?'Assault':'Defence',count)
  assert.ok(count.met.every(n=>n>8)&&count.cleared&&count.returned&&count.effects.every(n=>n>0))
}
// A forged call flag cannot reverse ownership, break an agreement or
// turn a radio save into an incoming boarding with no hull attachment.
function reject(data){
  const before=save()
  let checksum=2166136261
  for(const b of data.subarray(0,-4))checksum=Math.imul(checksum^b,16777619)>>>0
  data.writeUInt32LE(checksum,data.length-4)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),0)
  assert.deepEqual(save(),before)
}
start(2,F.START_FOUNDERS)
assert.ok(meet(13,false))
const radio=save(),record=radio.length-8-14*80
assert.equal(radio[4],46)
for(const call of [2,4,7]){
  const corrupt=Buffer.from(radio)
  corrupt.writeUInt32LE(call,record+76)
  reject(corrupt)
}
act(F.IRT_REPLY,1)
act(F.PURSUE,13)
tick()
assert.equal(pending(),13)
const passed=save()
assert.equal(band(13,F.FLEET_PASS),1)
assert.equal(g.act(F.IRT_CLASH,0,0,0),0)
assert.deepEqual(save(),passed)
const broken=Buffer.from(passed)
broken.writeUInt32LE(3,record+76)
reject(broken)
act(F.IRT_REPLY)
load()
if(process.argv[2]){
  const legacy=instance(process.argv[2])
  for(const invite of [false,true]){
    g=legacy
    start(2,F.START_FOUNDERS)
    assert.ok(meet(13,invite))
    const old=save()
    load(old)
    assert.equal(band(13,F.FLEET_BOARDING),0)
    act(F.IRT_REPLY,1)
    assert.equal(band(13,F.FLEET_PASS),1)
    load(old)
    clash(13,invite)
  }
  console.log('v22 radio saves continued for both directions and both resolutions')
}
console.log('Byte-exact campaign reloads',loads)
