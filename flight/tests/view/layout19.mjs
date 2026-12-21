import {signedHunt31} from './patrol31.mjs'
// Browser module, including the actual wire records for positions that
// the UI must not expose. Never inject actors or replace the generator.
import {dock31} from './dock31.mjs'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createHash} from 'node:crypto'

const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance('dist/game.wasm')
const all=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const read=k=>g.readGame(F.GAME,0,k),unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const save=(sim=g)=>Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
const positions=()=>{const data=save();return all(read(F.UNITS),i=>data.readInt32LE(1056+i*4))}
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
function load(data,campaign=false){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  return campaign?g.restoreCampaign(data.length,F.GALAXY):g.restore(data.length)
}
const screened=()=>[F.DECK_ARGOS,F.DECK_VESPER,F.DECK_WRECK,F.DECK_STATION].includes(read(F.DECK_MODEL))
const format=()=>read(F.DISTRICT_WILD)?44:screened()?63:58
function reload(campaign=false,version=format(),data=save()){
  if(campaign&&g.readGame(F.ENCOUNTER,0,F.EN_LAST_RESULT)===F.NAV_BOARDED&&version!==65){
    assert.equal(data.readUInt32LE(4),65)
    assert.equal(data.readUInt32LE(data.length-44),version)
    version=65
  }
  assert.equal(data.readUInt32LE(4),version)
  g.start(73,F.ORBIT)
  if(!campaign)assert.equal(load(data,true),0)
  assert.equal(load(data,campaign),campaign?version:1)
  assert.deepEqual(save(),data)
}
function hide(){
  const p=positions()
  for(let i=12;i<p.length;++i)if(p[i]>=0&&!tile(p[i],F.VISIBLE)){
    assert.equal(unit(i,F.CELL),-1)
    assert.equal(unit(i,F.ENTRY_CELL),-1)
    assert.equal(tile(p[i],F.OCCUPANT),-1)
    assert.equal(g.previewPath(i,p[i]),0)
    assert.equal(g.previewAttack(i,p[0]),0)
    assert.equal(g.actionInfo(F.AIM_CELL),-1)
  }
}
function survey(){
  const n=read(F.TILES)
  return all(n,i=>2*tile(i,F.EXPLORED)+tile(i,F.VISIBLE))
}
function fog(){
  hide()
  if(read(F.AUTOMATIC))return
  const p=positions(),actor=read(F.ACTIVE)
  const before=survey()
  g.prepareZone(actor,F.MOVE,0)
  for(let i=0;i<before.length;++i){
    assert.notEqual(before[i],1)
    if(!before[i]){
      assert.equal(tile(i,F.ACTION_ZONE),0)
      if(i%53&&g.hexDistance(p[actor],i)>9)continue
      assert.equal(g.previewPath(actor,i),0)
      assert.equal(g.routeInfo(0,F.PATH_STEPS),0)
      assert.equal(g.previewAttack(actor,i),0)
      assert.equal(g.actionInfo(F.VICTIM),-1)
      assert.equal(g.pick(tile(i,F.X),tile(i,F.Z)),-1)
      assert.equal(g.act(F.SELECT,i),0)
      assert.equal(g.act(F.MOVE,actor,i),0)
    }else if(tile(i,F.COVER)===F.OPEN){
      const legal=g.previewPath(actor,i)
      if(tile(i,F.ACTION_ZONE))assert.ok(legal)
      for(let j=1;j<=g.routeInfo(0,F.PATH_STEPS);++j)
        assert.ok(before[g.routeInfo(j,F.PATH_CELL)],'path through unknown')
    }
  }
  assert.deepEqual(survey(),before)
}
const W=39,H=29,N=W*H
const sites=[[F.DECK,1],[F.SURFACE,0],[F.ASTEROID,4]]
const adjacency=all(N,()=>[])
function inspect(){
  assert.equal(read(F.DISTRICT_LAYOUT),19)
  assert.equal(read(F.TILES),N)
  assert.equal(read(F.COLUMNS),W)
  assert.equal(read(F.ROWS),H)
  if(!adjacency[0].length)for(let i=0;i<N;++i)
    adjacency[i]=all(6,d=>g.neighbor(i,d)).filter(v=>v>=0)
  const p=positions().filter(i=>i>=0),occupied=new Set(p)
  assert.equal(occupied.size,p.length)
  const floor=all(N,i=>tile(i,F.COVER)===F.OPEN)
  const zones=new Set()
  let open=0,run=0,longest=0,exits=0
  for(let i=0;i<N;++i){
    const part=tile(i,F.DISTRICT_PART)
    if(part===F.LOT_WALL && tile(i,F.COVER)===F.LOW_COVER){
      assert.ok(screened() && !tile(i,F.PROP_KIND) && !tile(i,F.DISTRICT_ZONE))
      assert.ok(adjacency[i].length===6 && adjacency[i].every(v=>tile(v,F.DISTRICT_PART)!==F.LOT_VOID))
    }else assert.equal(tile(i,F.COVER),part<F.LOT_BENCH?F.HIGH_COVER:part===F.LOT_BENCH?F.LOW_COVER:F.OPEN)
    if(!floor[i] || i%W===0)run=0
    if(!floor[i])continue
    ++open
    longest=Math.max(longest,++run)
    if(i<W || i>=N-W || i%W===0 || i%W===W-1)++exits
    if([F.LOT_HALL,F.LOT_COURT].includes(part))zones.add(tile(i,F.DISTRICT_ZONE))
  }
  assert.ok(exits>=5&&exits<=7)
  assert.ok(longest<W)
  if(read(F.SITE)===F.DECK){
    // Bays now denote the purpose of a compartment. Both cargo holds
    // are freight, even when separate fire doors divide each one.
    for(const bay of [F.BAY_BRIDGE,F.BAY_HANGAR,F.BAY_FREIGHT,F.BAY_DRIVE,F.BAY_CABINS])assert.ok(zones.has(bay))
    if(read(F.DECK_MODEL)===F.DECK_ARGOS)assert.ok(zones.has(F.BAY_KEEL))
    if(read(F.DECK_MODEL)===F.DECK_VESPER)assert.ok(zones.has(F.BAY_BATTERY))
  }else assert.ok(zones.size>=8)
  for(const id of p){
    assert.ok(floor[id])
    assert.ok(adjacency[id].some(v=>floor[v]&&!occupied.has(v)),'boxed actor '+id)
  }
  const crew=p.slice(0,read(F.CREW_COUNT)),enemies=p.slice(crew.length)
  function flood(start,blocked){
    const q=[...start],d=new Int16Array(N).fill(-1)
    for(const i of q)d[i]=0
    for(let i=0;i<q.length;i++)for(const v of adjacency[q[i]]){
      if(!floor[v] || d[v]>=0 || blocked(v))continue
      d[v]=d[q[i]]+1
      q.push(v)
    }
    return {d,count:q.length}
  }
  const source=floor.findIndex((walk,i)=>walk&&!occupied.has(i))
  assert.equal(flood([source],i=>occupied.has(i)).count,open-p.length)
  const {d,count}=flood(crew,()=>false)
  assert.equal(count,open)
  // Block a whole neighbourhood halfway to the lookout. Does another
  // street still lead around it? This is stricter than two floor lanes.
  const goal=enemies[0],distance=d[goal]
  assert.ok(distance>=5 && distance<=19,'first contact distance '+distance)
  let halfway=goal
  while(d[halfway]>distance/2)halfway=adjacency[halfway].find(v=>d[v]===d[halfway]-1)
  const alt=flood(crew,v=>g.hexDistance(v,halfway)<=2).d[goal]
  const single=alt>=0||flood(crew,v=>v===halfway).d[goal]>=0
  const surveyed=survey().filter(Boolean).length
  assert.ok(surveyed<N/3)
  return {open,zones:zones.size,longest,distance,detour:alt<0?-1:alt-distance,surveyed,
    single,entry:crew[0],signature:createHash('sha256').update(Buffer.from(floor)).digest('hex')}
}

const rounds=Math.max(5,Number(process.env.LAYOUT_SAMPLES||32))
for(const [site,place] of sites){
  const stats=[]
  for(let n=0;n<rounds;n++){
    const seed=n===0?0:n===1?4294967295:Math.imul(n,0x9e3779b9)>>>0
    assert.ok(g.startFormation(seed,site,place))
    if(n%2)act(F.ARRANGE_ROLES)
    assert.equal(read(F.INFILTRATION),0)
    assert.equal(read(F.DISTRICT_LAYOUT),19)
    if(n<3){fog();reload()}
    assert.ok(g.exercise(),'ordinary '+[site,seed])
    assert.ok(g.restartApproach(seed,site,place))
    assert.equal(read(F.INFILTRATION),1)
    const stat=inspect()
    stats.push(stat)
    reload()
    assert.equal(inspect().signature,stat.signature)
    if(n<5)fog()
    assert.ok(g.exercise(),'quiet '+[site,seed])
  }
  const unique=k=>new Set(stats.map(row=>row[k])).size
  assert.equal(unique('signature'),rounds)
  assert.ok(unique('entry')>=Math.min(5,rounds))
  if(site!==F.DECK)assert.ok(unique('zones')>=Math.min(3,rounds))
  const single=stats.filter(s=>s.single).length,bypass=stats.filter(s=>s.detour>=0).length
  assert.ok(single>=.98*rounds)
  assert.ok(bypass>=.8*rounds)
  const ranges=Object.fromEntries(['open','zones','longest','distance','surveyed'].map(k=>{
    const numbers=stats.map(row=>row[k])
    return [k,[Math.min(...numbers),Math.max(...numbers)]]
  }))
  console.log('district',site,'keys',rounds,'entries',unique('entry'),'blocked 1',single,'blocked 19',bypass,ranges)
}

// A sparse team in an actual first commission. Reuse this route for the
// old browser module to compare v42 and v43 positions and all 609 tiles.
function campaign(sim){
  const read=k=>sim.readGame(F.GAME,0,k),ship=k=>sim.readGame(F.SHIP,0,k)
  const fleet=(i,k)=>sim.readGame(F.FLEET,i,k),pending=()=>fleet(-1,F.FLEET_PENDING)
  const act=(...args)=>assert.equal(sim.act(...args),1,'campaign command '+args)
  function tick(){
    if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
    act(F.ADVANCE,3600)
  }
  function begin(seed,origin,pin,port){
    assert.ok(sim.startCampaign(seed,origin))
    if(pin)act(F.ARRANGE_ROLES)
    if(!port)return
    act(F.SELECT,0)
    for(let i=0;i<50&&ship(F.UNDERWAY);i++)tick()
    assert.equal(read(F.DOCKED),0)
  }
  function intercept(id){
    for(let i=0;i<80&&pending()<0;i++){
      if(fleet(id,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
      tick()
    }
    assert.equal(pending(),id)
    const cells=all(read(F.CREW_COUNT),i=>sim.readGame(F.PERSON,i,F.LANDING_SLOT))
    if(sim===g)dock31(sim,F)
    else act(F.INTERCEPT)
    if(sim===g)assert.deepEqual(all(read(F.CREW_COUNT),i=>sim.readGame(F.PERSON,i,F.LANDING_SLOT)),cells)
  }
  return {
    job(seed,origin,pin=false){
      begin(seed,origin,pin,true)
      if(sim===g&&(seed===42&&origin===F.START_FOUNDERS||seed===58||seed===13)){
        signedHunt31(sim,F,seed)
        act(F.COURSE,...[F.JOB_X,F.JOB_Z].map(k=>Math.round(sim.readGame(F.JOB,-1,k)*1e3)))
        intercept(sim.readGame(F.JOB,-1,F.JOB_TARGET)&255)
        return
      }
      act(F.PORT,1)
      const job=k=>sim.readGame(F.JOB,F.JOB_HUNT,k)
      const id=job(F.JOB_TARGET)&255
      const [x,z]=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1e3))
      act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
      act(F.PORT)
      act(F.COURSE,x,z)
      intercept(id)
    },
    full(wild){
      begin(4,F.START_SETTLERS,true,wild)
      if(wild){
        act(F.DESCEND)
        act(F.PURSUE,7)
        intercept(7)
      }else{
        const [x,z]=[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>Math.round(fleet(9,k)*1e3))
        act(F.COURSE,x,z)
        intercept(9)
      }
    }
  }
}

function inspectWatch(){
  const initial=positions(),seen=new Set(),actors=[]
  for(let i=12;i<initial.length&&actors.length<3;i++)if(initial[i]>=0)actors.push(i)
  for(let i=0;i<120&&read(F.ROUND)<4;i++){
    const actor=read(F.ACTIVE),before=positions()
    step()
    const after=positions()
    assert.equal(read(F.INFILTRATION),1)
    if(actor>=12&&after[actor]!==before[actor]){
      assert.ok(actors.includes(actor))
      assert.ok(g.hexDistance(after[actor],before[actor])<=2)
      seen.add(actor)
    }
  }
  assert.equal(seen.size,actors.length)
}

for(const [site,place] of sites){
  assert.ok(g.startFormation(344166,site,place))
  assert.ok(g.restartApproach(344166,site,place))
  assert.ok(g.exercise())
  assert.ok(g.restartApproach(5,site,place))
  inspectWatch()
  reload()
}
function excursion(campaign){
  const data=save(),actor=read(F.ACTIVE),from=unit(actor,F.CELL)
  const initial=survey()
  for(let id=0;id<N;++id){
    if(g.hexDistance(from,id)>2 || !g.previewPath(actor,id) || g.routeInfo(0,F.PATH_AP)>4)continue
    act(F.MOVE,actor,id)
    if(read(F.ACTIVE)===actor&&g.previewPath(actor,from)){
      const outward=survey()
      act(F.MOVE,actor,from)
      const returned=survey()
      if(returned.some((v,i)=>!initial[i]&&outward[i]===3&&v===2)){
        assert.ok(outward.every((v,i)=>!v||returned[i]))
        reload(campaign)
        assert.deepEqual(survey(),returned)
        reload(campaign,format(),data)
        return true
      }
    }
    reload(campaign,format(),data)
  }
  return false
}
function scouting(campaign){
  const party=read(F.CREW_COUNT)
  let moved=0,remembered=false
  const p=positions(),sentinel=p.slice(12).find(i=>i>=0)
  let contactRound=0
  for(let i=0;i<230&&read(F.ROUND)<8&&!read(F.OUTCOME);i++){
    if(read(F.AUTOMATIC)){step();continue}
    const who=read(F.ACTIVE)
    if(all(read(F.UNITS)-12,i=>unit(i+12,F.CELL)).some(cell=>cell>=0)){
      contactRound=read(F.ROUND)
      if(moved && remembered)break
    }
    if(who>=party){step();continue}
    const from=unit(who,F.CELL)
    const before=survey()
    g.prepareZone(who,F.MOVE,0)
    let target=-1,score=-Infinity
    for(let v=0;v<N;v++){
      if(!tile(v,F.ACTION_ZONE))continue
      const value=3*(g.hexDistance(from,sentinel)-g.hexDistance(v,sentinel))
           +adjacency[v].filter(i=>before[i]===0).length+(before[v]===2?3:0)
      if(value>score){target=v;score=value}
    }
    if(target>=0&&score>0){
      assert.ok(g.previewPath(who,target))
      const crossed=all(g.routeInfo(0,F.PATH_STEPS),i=>g.routeInfo(i+1,F.PATH_CELL))
      assert.ok(crossed.every(i=>before[i]))
      act(F.MOVE,who,target)
      moved++
      const after=survey()
      before.forEach((v,i)=>{if(v)assert.ok(after[i])})
      if(after.some((v,i)=>v===2&&before[i]===3)){
        remembered=true
        reload(campaign)
        assert.deepEqual(survey(),after)
      }
    }else step()
  }
  assert.ok(moved)
  assert.ok(remembered)
  assert.ok(contactRound>0&&contactRound<=7,'no view of lookout')
  console.log('scouted',party,'moves',moved,'contact round',contactRound)
}
assert.ok(g.startFormation(43,F.DECK,1))
assert.ok(g.restartApproach(19,F.DECK,1))
assert.ok(excursion(false))
scouting(false)
const trip=campaign(g)
for(const [seed,origin,site] of [[42,F.START_FOUNDERS,F.DECK],[13,F.START_FOUNDERS,F.SURFACE],
   [42,F.START_COURIERS,F.DECK],[58,F.START_SETTLERS,F.SURFACE]]){
  trip.job(seed,origin,origin===F.START_SETTLERS)
  assert.equal(read(F.SITE),site)
  assert.equal(read(F.INFILTRATION),Number(site!==F.DECK))
  inspect()
  reload(true)
  fog()
  const fresh=save()
  if(site===F.DECK){
    for(let i=0;i<80&&read(F.ROUND)<4&&!read(F.OUTCOME);i++){
      step()
      assert.equal(read(F.INFILTRATION),0)
    }
  }else inspectWatch()
  reload(true)
  reload(true,format(),fresh)
  while(read(F.AUTOMATIC))step()
  act(F.PLAN_ORDER,read(F.ACTIVE),F.MOVE)
  reload(true)
  if(seed===42&&origin===F.START_FOUNDERS){
    assert.ok(excursion(true))
    scouting(true)
  }
  assert.ok(g.voyageAuto())
  assert.ok(read(F.OUTCOME))
  reload(true)
  act(F.RETURN_CREW)
  assert.equal(read(F.DISTRICT_LAYOUT),0)
}
for(const wild of [false,true]){
  trip.full(wild)
  assert.equal(read(F.INFILTRATION),0)
  assert.equal(read(F.DISTRICT_WILD),Number(wild))
  assert.equal(read(F.UNITS),24)
  assert.equal(new Set(positions().filter(i=>i>=0)).size,24)
  inspect()
  fog()
  reload(true)
  const initial=save()
  for(let i=0;i<80&&!read(F.OUTCOME)&&read(F.ROUND)<3;i++)step()
  reload(true)
  assert.ok(g.voyageAuto())
  reload(true)
  reload(true,format(),initial)
  while(read(F.AUTOMATIC))step()
  act(F.RETREAT,read(F.ACTIVE))
  assert.ok(g.voyageAuto())
  reload(true)
  act(F.RETURN_CREW)
}
console.log('Approach, patrols, fog, reloads, full fleet and pack encounters OK')

// A recomputed checksum alone must not permit padding bits, loss of a
// currently visible cell or a forged wrapper over the wrong scene.
assert.ok(g.startFormation(7,F.DECK,1))
act(F.ARRANGE_ROLES)
assert.ok(g.restartApproach(16,F.DECK,1))
const clean=save()
for(const change of [
  b=>b.fill(0,b.length-148,b.length-4),
  b=>b[b.length-5]|=128,
  b=>b.writeUInt32LE(1,b.length-152)
]){
  const broken=Buffer.from(clean)
  change(broken)
  let sum=2166136261
  for(const n of broken.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  broken.writeUInt32LE(sum,broken.length-4)
  assert.equal(load(broken),0)
  assert.deepEqual(save(),clean)
}

// The archived browser release supplies 42, its pre-district successor
// supplies the optional 43 wrapper. Neither command needs native fixtures.
function compare(sim,campaign){
  const before=save(sim)
  reload(campaign,before[4],before)
  assert.equal(read(F.DISTRICT_LAYOUT),0)
  assert.equal(read(F.TILES),29*21)
  for(let id=0;id<609;id++){
    for(const k of [F.COVER,F.LEVEL,F.TERRAIN,F.OCCUPANT,F.VISIBLE])
      assert.equal(tile(id,k),sim.readGame(F.TILE,id,k))
    assert.equal(tile(id,F.EXPLORED),1)
  }
  for(let i=0;i<30&&!read(F.OUTCOME);i++){
    const actor=read(F.ACTIVE),cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN
    assert.ok(sim.act(cmd,actor))
    step()
    assert.deepEqual(save(),save(sim))
  }
  if(campaign){
    assert.ok(sim.voyageAuto())
    assert.ok(g.voyageAuto())
    assert.equal(read(F.OUTCOME),sim.readGame(F.GAME,0,F.OUTCOME))
    assert.deepEqual(save(),save(sim))
  }
}
for(const path of process.argv.slice(2)){
  const old=instance(path)
  const versions=new Set()
  for(const pin of [false,true]){
    assert.ok(old.startFormation(42,F.SURFACE,0))
    if(pin&&!old.act(F.ARRANGE_ROLES))continue
    for(const [site,place] of sites){
      // Seed 151 diverges when an ally stops blocking the AI. Check the
      // complete original trace on import, including that first pass.
      assert.ok(old.restartBattle(151,site,place))
      for(let i=0;i<=30;i++){
        const data=save(old)
        reload(false,data[4],data)
        if(i<30)assert.ok(old.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE)))
      }
      // A second layout retains the full byte comparison after each move.
      const seed=site===F.DECK?8:site===F.SURFACE?7:102
      assert.ok(old.restartBattle(seed,site,place))
      versions.add(save(old)[4])
      compare(old,false)
      assert.ok(old.restartApproach(804,site,place))
      versions.add(save(old)[4])
      compare(old,false)
    }
    campaign(old).job(45,F.START_FOUNDERS,pin)
    while(old.readGame(F.GAME,0,F.ROUND)<2||old.readGame(F.GAME,0,F.AUTOMATIC)){
      assert.ok(old.act(old.readGame(F.GAME,0,F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,old.readGame(F.GAME,0,F.ACTIVE)))
    }
    assert.ok(old.act(F.PLAN_ORDER,old.readGame(F.GAME,0,F.ACTIVE),F.MOVE))
    assert.equal(save(old)[4],pin?43:42)
    compare(old,true)
  }
  console.log('old district',path,'versions',[...versions])
}

// Exercise the browser's real terrain chooser and independent training
// slot as well when the complete HTML bundle is available.
if(g.draw && existsSync('dist/index.html')){
  const {loadPage}=await import('./packed.mjs')
  for(const [w,h] of [[612,672],[1440,900]]){
    const p=loadPage(w,h,true,'',false,()=>42,new Map())
    const before=p.snapshot()
    p.click('training')
    for(const [menu,site] of [['shipSites',F.DECK],['landSites',F.SURFACE],['beltSites',F.ASTEROID]]){
      for(const quiet of [true,false]){
        p.click('chooseMap')
        p.$(menu).children[0].onclick()
        const field=p.$('fieldSeed'),approach=p.$('approachLayout')
        field.value=String(quiet?42:19)
        field.oninput()
        approach.checked=quiet
        approach.onchange()
        p.click('beginMap')
        p.advance(25)
        assert.equal(p.read(F.SITE),site)
        assert.equal(p.read(F.DISTRICT_LAYOUT),19)
        assert.equal(p.read(F.INFILTRATION),Number(quiet))
        assert.ok(p.lastDrawn()>0)
        const battle=p.snapshot()
        assert.equal(battle[4],58)
        p.click('resume')
        assert.deepEqual(p.snapshot(),before)
        p.click('training')
        assert.deepEqual(p.snapshot(),battle)
      }
    }
  }
  console.log('Packed training picker and independent slots, 612 and 1440 OK')
}
