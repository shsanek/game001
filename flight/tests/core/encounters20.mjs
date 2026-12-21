import {dock31} from '../view/dock31.mjs'
// Browser Wasm only, from flight/. Optional second browser build:
// node tests/core/encounters20.mjs --before before/dist/game.wasm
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
const job=(k,id=-1)=>get(F.JOB,id,k),unit=(i,k)=>get(F.UNIT,i,k)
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
function tick(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
let avoids=0
function dock(id){
  act(F.SELECT,id)
  for(let n=0;n<80&&read(F.DOCKED)!==id;n++){
    if(pending()>=0){
      assert.ok(read(F.GROUND_PLANET)>=0)
      act(F.AVOID)
      avoids++
    }
    tick()
  }
  assert.equal(read(F.DOCKED),id)
  assert.equal(pending(),-1)
}
function chase(id,point){
  act(F.COURSE,...point.map(x=>Math.round(x*1000)))
  for(let n=0;n<65&&pending()<0;n++){
    if(band(id,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
    tick()
  }
  return pending()
}
const origins=[F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]
const quote=(id=F.JOB_HUNT)=>[F.JOB_ID,F.JOB_TARGET,F.JOB_SIZE,F.JOB_RATING,F.JOB_TOTAL].map(k=>job(k,id))
function accept(kind){
  const before=quote(kind)
  act(F.JOB_ORDER,F.JOB_ACCEPT,before[0])
  assert.deepEqual(quote(-1),before)
  act(F.PORT)
  return before
}
const atHome=(seed,origin)=>{start(seed,origin);dock(0)}
const where=()=>[job(F.JOB_X),job(F.JOB_Z)]
const prev=process.argv.indexOf('--before')
if(prev>=0){
  const old=instance(process.argv[prev+1])
  for(const origin of origins){
    g=old
    atHome(42,origin)
    act(F.PORT,1)
    const signed=accept(F.JOB_HUNT)
    load()
    assert.equal(read(F.GROUPS),10)
    assert.deepEqual(quote(-1),signed)
    g=old
    const id=signed[1]&255
    assert.equal(chase(id,where()),id)
    dock31(g,F);load()
    assert.equal(read(F.SCENARIO),F.TACTICAL)
    assert.ok(g.voyageAuto());act(F.RETURN_CREW);load()
    g=old
    atHome(42,origin);act(F.DESCEND)
    load()
    assert.equal(read(F.GROUPS),8)
    act(F.PURSUE,0)
    for(let i=0;i<20&&pending()<0;i++)tick()
    assert.equal(pending(),0)
    dock31(g,F);load()
  }
  g=old
  atHome(6,F.START_FOUNDERS);act(F.DESCEND)
  assert.equal(get(F.FORECAST,4,F.ROUTE_RISK),1)
  g=current
  console.log('Older browser campaigns: contract, battle, return, planet and pack preserved')
}

// Initial positions are actual bases. Read the appended v45 records only
// to audit placement and plot routes. Live coordinates stay undisclosed.
const choirBytes=4+7*2*80
function outposts(){
  const data=save()
  assert.equal(data[4],46)
  assert.equal(data.readUInt32LE(data.length-8),45)
  assert.equal(read(F.GROUPS),15)
  assert.equal(read(F.SYSTEMS),7)
  const base=data.length-choirBytes-8-7*3*64
  for(let s=0;s<7;s++){
    const coords=all(3,i=>{
      const at=base+(3*s+i)*64
      const x=data.readDoubleLE(at),z=data.readDoubleLE(at+8)
      const n=Math.log2(data.readUInt32LE(at+32)+1)
      assert.ok(Number.isInteger(n)&&n>=i+1&&n<=i+3)
      assert.ok(Math.max(Math.abs(x),Math.abs(z))<80)
      return [x,z]
    })
    for(let i=0;i<3;i++)for(let j=0;j<i;j++)
      assert.ok(Math.hypot(coords[i][0]-coords[j][0],coords[i][1]-coords[j][1])>10)
  }
  return all(3,i=>{
    const id=i+10,at=base+i*64
    for(const k of [F.FLEET_BASE_X,F.FLEET_X,F.FLEET_STRENGTH,F.FLEET_MASK])assert.equal(band(id,k),-1)
    return [data.readDoubleLE(at),data.readDoubleLE(at+8)]
  })
}
// A previously clear route now carries a warning. AVOID must let a
// shipment finish on that same course without switching landing sites.
atHome(6,F.START_FOUNDERS)
act(F.DESCEND)
assert.equal(get(F.FORECAST,4,F.ROUTE_RISK),3)
act(F.SELECT,4)
for(let i=0;i<20&&pending()<0;i++)tick()
assert.equal(pending(),9)
load()
act(F.AVOID)
for(let i=0;i<20&&ship(F.UNDERWAY);i++)tick()
assert.equal(read(F.DOCKED),4)
const seen=new Set(),newDens=new Set()
function sail(seed){
  start(seed,F.START_SETTLERS)
  const bases=outposts(),home=save()
  for(const [i,p] of bases.entries()){
    const id=i+10
    if(seen.has(id))continue
    load(home)
    if(chase(id,p)!==id)continue
    assert.deepEqual([band(id,F.FLEET_BASE_X),band(id,F.FLEET_BASE_Z)],p)
    assert.ok(Math.hypot(band(id,F.FLEET_X)-p[0],band(id,F.FLEET_Z)-p[1])>.1)
    const size=band(id,F.FLEET_SIZE)
    load()
    dock31(g,F);load()
    assert.ok(g.voyageAuto())
    const roles=all(size,i=>unit(i+12,F.FOE_ROLE))
    const result=read(F.OUTCOME)
    act(F.RETURN_CREW);load()
    assert.equal(band(id,F.FLEET_RESULT),result)
    console.log('new group',id,'seed',seed,'base',p.map(x=>x.toFixed(2)),size,roles,result)
    seen.add(id)
  }
}
function roster(id){
  return all(6,i=>[band(id,F.FLEET_KIND0+i),band(id,F.FLEET_FORM0+i)]).filter(([k])=>k>0)
}
const packs=new Set()
function land(seed){
  atHome(seed,F.START_SETTLERS)
  act(F.DESCEND)
  assert.equal(read(F.GROUPS),12)
  const radius=read(F.GROUND_LIMIT),home=save(),uids=new Set()
  const dens=all(12,id=>[F.FLEET_BASE_X,F.FLEET_BASE_Y,F.FLEET_BASE_Z].map(k=>band(id,k)))
  for(let i=0;i<12;i++){
    uids.add(band(i,F.UID))
    if(i<8)continue
    const list=roster(i)
    assert.equal(list.length,band(i,F.FLEET_SIZE))
    packs.add(JSON.stringify(list))
    const gap=p=>radius*Math.hypot(...dens[i].map((x,k)=>x-p[k]))
    for(let j=0;j<i;j++)assert.ok(gap(dens[j])>=18)
    for(let j=0;j<read(F.TOWNS);j++)assert.ok(gap([F.X,F.Y,F.Z].map(k=>get(F.TOWN,j,k)))>=18)
  }
  assert.equal(uids.size,12)
  for(let i=8;i<12;i++)if(!newDens.has(i)){
    load(home)
    act(F.PURSUE,i)
    for(let j=0;j<20&&pending()<0;j++)tick()
    if(pending()!==i)continue
    const list=roster(i)
    load()
    dock31(g,F);load()
    assert.deepEqual(all(list.length,j=>[unit(12+j,F.SPECIES),unit(12+j,F.WILD_FORM)]),list)
    assert.ok(g.voyageAuto())
    const outcome=read(F.OUTCOME)
    act(F.RETURN_CREW);load()
    assert.equal(band(i,F.FLEET_RESULT),outcome)
    console.log('new pack',i,'seed',seed,list,outcome)
    newDens.add(i)
  }
}
// A checksum alone cannot legitimize an empty live patrol. Reject the
// candidate atomically, retaining both the campaign and the active chart.
start(0,F.START_FOUNDERS)
const original=save(),bad=Buffer.from(original)
bad.writeUInt32LE(0,bad.length-choirBytes-8-7*3*64+32)
let checksum=2166136261
for(const x of bad.subarray(0,-4))checksum=Math.imul(checksum^x,16777619)>>>0
bad.writeUInt32LE(checksum,bad.length-4)
new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bad)
assert.equal(g.restoreCampaign(bad.length,F.GALAXY),0)
assert.deepEqual(save(),original)
const worlds=64
for(let seed=0;seed<worlds;seed++){sail(seed);land(seed)}
assert.equal(seen.size,3)
assert.equal(newDens.size,4)
assert.ok(packs.size>20)
console.log('outposts',worlds*7*3,'new packs',worlds*4,'lineups',packs.size)
function archive(){
  act(F.DESCEND)
  dock(1)
  act(F.PORT,1)
  const risk=job(F.JOB_RATING,F.JOB_ARCHIVE)
  assert.equal(risk,get(F.FORECAST,0,F.ROUTE_RISK))
  const [id,,,,pay]=accept(F.JOB_ARCHIVE)
  dock(0);act(F.PORT,1);act(F.JOB_ORDER,F.JOB_COLLECT,id);act(F.PORT)
  dock(1);act(F.PORT,1);act(F.JOB_ORDER,F.JOB_CLAIM,id)
  assert.equal(read(F.REWARDS),pay)
  assert.equal(read(F.UNPAID)+read(F.HUNGER),0)
  assert.ok(read(F.CREDITS)>0)
  return read(F.CREDITS)
}
// Departures on days one, two and three are independent branches. The
// non-combat job and battle share the same starting roster and wallet.
const matches=[],paid=[]
for(const origin of origins){
  let funds=Infinity,first=0,wins=0,visits=0,added=0,newVisits=0
  const offers=[0,0,0,0],targets=new Set()
  function departure(seed,day,port){
    act(F.PORT,1)
    if(job(F.JOB_ID,F.JOB_HUNT)<0){
      assert.ok(port!==0||day>1)
      assert.equal(job(F.JOB_TARGET,F.JOB_HUNT),-1)
      assert.equal(g.act(F.JOB_ORDER,F.JOB_ACCEPT,-1,0),0)
      act(F.PORT)
      return
    }
    const eta=job(F.JOB_HUNT_TICKS,F.JOB_HUNT)
    assert.ok(eta>0&&eta<=6300)
    const [id,target,n,risk,pay]=accept(F.JOB_HUNT)
    const group=target&255
    targets.add(group)
    offers[n]++
    if(group>=10)added++
    if(!port&&day===1)assert.equal(n,1)
    assert.equal(risk,n<=2?1:2)
    assert.equal(band(group,F.FLEET_CONTRACT),id)
    const before=quote(-1),start=read(F.WORLD_TICKS)
    assert.equal(chase(group,where()),group)
    assert.equal(read(F.WORLD_TICKS)-start,eta)
    assert.deepEqual(quote(-1),before)
    assert.equal(band(group,F.FLEET_SIZE),n)
    const reward=band(group,F.FLEET_REWARD)
    visits++
    if(!port&&day===1)first++
    if(group>=10){newVisits++;load()}
    dock31(g,F)
    assert.ok(g.voyageAuto())
    const result=read(F.OUTCOME)
    const roles=all(n,i=>unit(i+12,F.FOE_ROLE)).sort()
    if(roles.every(x=>x>0)){
      assert.equal(all(n,i=>unit(i+12,F.FOE_XP)).reduce((a,b)=>a+b),reward)
      matches.push({origin,seed,day,group,pay,roles})
    }
    if(!port&&day===1&&result===F.VICTORY)wins++
    act(F.RETURN_CREW)
    if(result===F.VICTORY)assert.deepEqual(quote(-1),before)
    if(origin===F.START_FOUNDERS&&((seed===1&&day===1&&!port)||(seed===16&&port===5))){
      assert.equal(result,F.VICTORY)
      load()
      dock(port)
      act(F.PORT,1);act(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(read(F.REWARDS),pay)
      assert.equal(g.act(F.JOB_ORDER,F.JOB_CLAIM,id,0),0)
      assert.equal(read(F.UNPAID)+read(F.HUNGER),0)
      paid.push([group,roles,read(F.WORLD_DAY),pay])
    }
  }
  for(let seed=0;seed<worlds;seed++){
    atHome(seed,origin)
    const home=save()
    funds=Math.min(funds,archive())
    load(home)
    for(let day=1;day<=3;day++){
      assert.equal(read(F.WORLD_DAY),day)
      const base=save()
      departure(seed,day,0)
      if(day<3){
        load(base)
        act(F.CAMP)
        while(read(F.CAMP_TICKS)>0)tick()
        assert.equal(read(F.UNPAID)+read(F.HUNGER),0)
      }
    }
  }
  // The capital no longer recruits hunters for distant fleets. Sail to
  // those ports and verify each quote there, using the same actual crew.
  for(let seed=0;seed<worlds;seed++)for(let port=1;port<9;port++){
    start(seed,origin);act(F.SELECT,port)
    for(let n=0;n<40&&ship(F.UNDERWAY)&&pending()<0;n++)tick()
    if(pending()>=0)continue
    assert.equal(read(F.DOCKED),port)
    departure(seed,read(F.WORLD_DAY),port)
  }
  console.log('origin',origin,{funds,first,wins,visits,added,newVisits,offers,targets:[...targets]})
  assert.ok(first===worlds&&visits>=worlds*2&&wins>=worlds*.8&&newVisits>0&&newVisits===added&&targets.size>4)
  assert.ok(offers[1]&&offers[2])
}
// The second bounty reaches a port. A stevedore fills the second berth.
assert.deepEqual(paid,[[0,[F.RAIDER_GUARD],2,435],[11,[F.RAIDER_GUARD,F.RAIDER_STEVEDORE],3,611]])
const lineups=new Set(matches.map(a=>a.roles.join(',')))
assert.ok(lineups.size>=6)
console.log('paid',paid,'lineups',lineups.size)
const pairs=matches.flatMap((a,i)=>matches.slice(i+1).filter(b=>a.origin===b.origin&&
  a.roles.length!==b.roles.length&&Math.abs(a.pay-b.pay)<=10).map(b=>[a,b]))
assert.ok(pairs.length)
console.log('close prices',pairs.length,'avoids',avoids,'reloads',loads)

// Exercise the packed handlers through the existing DOM stand-ins.
const {loadPage}=await import('../view/packed.mjs')
const nodes=root=>[root,...root.children.flatMap(nodes)]
for(const [w,h] of [[612,672],[1440,900]]){
  const page=loadPage(w,h,true,'',true,()=>16,new Map())
  const {game,F,$,click,advance}=page
  click('titleNew');click('originFounders');click('startWorld')
  page.key('Digit6')
  for(let i=0;i<600&&game.readGame(F.SHIP,0,F.UNDERWAY);i++){
    if(game.readGame(F.SHIP,0,F.PAUSED))click('pause')
    advance(1)
  }
  assert.equal(page.read(F.DOCKED),5)
  click('dock');click('portOrders')
  const button=nodes($('portJobs')).find(x=>x.className==='jobChoice'&&x.innerHTML.includes('Коршун'))
  assert.match(button.innerHTML,/Коршун.*Селена.*2 чел.*ед\..*ч.*мин.*Риск ◆.*611 кр/)
  button.onclick()
  const main=()=>nodes($('portJobs')).find(x=>x.className==='jobMain').onclick()
  main();main()
  click('flightRate');click('flightRate')
  for(let j=0;j<600&&!$('boardingNotice').open;j++){
   if(game.readGame(F.FLEET,11,F.FLEET_VISIBLE)===1&&game.readGame(F.FLEET,-1,F.FLEET_TRACK)!==11)click('jobRoute')
   advance(1)
  }
  assert.ok($('boardingNotice').open)
  assert.match($('boardingOrigin').textContent,/Коршун/)
  assert.match($('boardingSpecialist').textContent,/Стивидор.*Стяжка/)
  assert.equal($('boardingEnemies').textContent,'2')
}
console.log('Marked patrol on board and at contact at both widths')

// Optional balance sample. Branch each flight from the capital and count
// victories only against the requested pack, never an intervening one.
if(process.argv.includes('--balance'))for(const origin of origins){
  const tally=all(4,()=>[0,0])
  for(let seed=0;seed<worlds;seed++){
    atHome(seed,origin);act(F.DESCEND)
    const base=save()
    for(let i=8;i<12;i++){
      load(base);act(F.PURSUE,i)
      for(let j=0;j<20&&pending()<0;j++)tick()
      if(pending()!==i)continue
      tally[i-8][1]++
      dock31(g,F);assert.ok(g.voyageAuto(),'seed '+[origin,seed,i])
      if(read(F.OUTCOME)===F.VICTORY)tally[i-8][0]++
    }
  }
  console.log('wild',origin,tally)
}
