import assert from 'node:assert/strict'
import {loadPage,store} from './packed.mjs'
import {hireCandidate} from './hire-helpers.mjs'

// Real packed controls, real Wasm save slots. No synthetic combat state.
const pilot=(p,i,k)=>p.game.readGame(p.F.PERSON,i,k)
const identity=(p,i)=>pilot(p,i,p.F.PERSON_ID)
const seat=(p,i)=>pilot(p,i,p.F.LANDING_SLOT)
const unit=(p,i,k)=>p.game.readGame(p.F.UNIT,i,k)
const rows=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const roster=p=>rows(p.read(p.F.ROSTER_COUNT),i=>[identity(p,i),seat(p,i),pilot(p,i,p.F.COMBAT_ROLE)])
const drag=(a,b)=>{
  const e={dataTransfer:{setData(){}},preventDefault(){}}
  a.ondragstart(e);b.ondragover(e);b.ondrop(e);a.ondragend()
}
function restore(p,data,campaign=false){
  const {game:g,F}=p
  new Uint8Array(g.memory.buffer,g.savePtr(),data.length).set(data)
  return campaign?g.restoreCampaign(data.length,F.GALAXY):g.restore(data.length)
}
function roundTrip(p,campaign=false){
  const bytes=p.snapshot(),layout=roster(p)
  assert.equal(restore(p,bytes,campaign),campaign?bytes[4]:1)
  assert.deepEqual(p.snapshot(),bytes)
  assert.deepEqual(roster(p),layout)
}
function landed(p){
  const {read,F,game}=p
  const w=read(F.COLUMNS),count=read(F.CREW_COUNT)
  const entries=rows(12,i=>unit(p,i,F.ENTRY_CELL))
  const origins=entries.filter(c=>c>=0)
  const min=Math.floor(entries[0]/w)-seat(p,0)%6,front=entries[0]%w+Number(seat(p,0)>=6)
  assert.equal(new Set(origins).size,count)
  for(let i=0;i<count;i++){
    const c=unit(p,i,F.CELL)
    assert.equal(c,entries[i])
    assert.equal(game.readGame(F.TILE,c,F.OCCUPANT),i)
    assert.equal(unit(p,i,F.PERSON_ID),identity(p,i))
    assert.equal(Math.floor(c/w)-min,seat(p,i)%6)
    assert.equal(front-c%w,Number(seat(p,i)>=6))
  }
}

for(const size of [[612,672],[1240,760],[1440,900]]){
  store.clear()
  const p=loadPage(...size),{game:g,F,key,$,click}=p
  const line=i=>$('crewLine').children[i],hole=i=>$('crewHoles').children[i]
  key('KeyC')
  click('crewMove')
  assert.equal($('crewPlanBar').hidden,false)
  assert.equal($('crewHoles').children.length,12)
  const fresh=p.snapshot()
  line(0).onclick()
  key('Escape')
  assert.deepEqual(p.snapshot(),fresh)
  click('crewAuto')
  assert.ok(seat(p,0)<6&&seat(p,1)===seat(p,0)+6&&seat(p,2)>=6)
  assert.ok(p.snapshot()[4]>=43)
  assert.match(line(0).innerHTML,/role-icon.*Защита.*1 гекс/)
  assert.match(line(1).innerHTML,/2-я линия.*1–2 гекса/)
  for(let i=0;i<3;i++)for(let dest=0;dest<12;dest++){
    const old=roster(p),target=old.findIndex(([,s])=>s===dest)
    if(i===target)continue
    if(target<0)assert.equal(hole(dest).hidden,false)
    const b=target<0?hole(dest):line(target)
    if(dest%2)drag(line(i),b)
    else {line(i).onclick();b.onclick()}
    const j=target<0?i:target
    assert.equal(identity(p,j),old[i][0])
    assert.equal(seat(p,j),dest)
    assert.equal(seat(p,j)%6+1,Number(line(j).style.gridArea.split('/')[1]))
    assert.equal(hole(dest).hidden,true)
    assert.equal(new Set(roster(p).map(([,s])=>s)).size,3)
    roundTrip(p,true)
  }
  click('crewDone');click('crewBack')
  const company=p.snapshot()
  assert.deepEqual(loadPage(...size).snapshot(),company)
  key('KeyC');click('crewTraining')
  assert.equal(p.read(F.ROSTER_COUNT),20)
  assert.equal(pilot(p,0,F.COMBAT_ROLE),F.ROLE_GUARD)
  click('crewMove')
  const reserve=i=>$('crewReserve').children[i]
  const before=roster(p),firstRole=before[0][2]
  assert.equal($('crewReserve').children.length,8)
  for(let i=0;i<8;i++){
    reserve(i).onclick();line(i).onclick()
    assert.equal(identity(p,i),12+i)
    assert.equal(seat(p,12+i),-1)
    drag(line(i),reserve(i))
  }
  assert.deepEqual(roster(p),before)
  drag(reserve(0),reserve(7))
  click('crewAuto')
  assert.equal(identity(p,12),19)
  assert.equal(identity(p,19),12)
  assert.equal(restore(p,p.snapshot(),true),0)
  line(0).onclick()
  click('crewEquipment')
  click('prepareModule')
  assert.notEqual(pilot(p,0,F.COMBAT_ROLE),firstRole)
  click('crewMove')
  click('crewAuto')
  drag(line(0),line(9))
  const plan=roster(p),saved=p.snapshot()
  click('crewDone');click('crewBack')
  assert.deepEqual(p.snapshot(),company)
  const next=loadPage(...size)
  next.click('crew');next.click('crewTraining')
  assert.deepEqual(next.snapshot(),saved)
  next.click('crewLaunch')
  assert.deepEqual(roster(next),plan)
  landed(next)
  next.click('resume')
  const reopened=loadPage(...size)
  reopened.click('training')
  assert.deepEqual(roster(reopened),plan)
  landed(reopened)
  // Older preparation snapshots in both variants keep their own kits.
  for(const kind of ['startBattle','startFormation']){
    assert.ok(g[kind](42,F.SURFACE,0))
    store.set('astera.crew',p.snapshot().toString('base64'))
    const draft=loadPage(...size)
    draft.click('crew');draft.click('crewTraining')
    assert.deepEqual(draft.snapshot(),p.snapshot())
  }
}

store.clear()
const p=loadPage(),{game:g,F,read}=p
function act(...args){assert.equal(g.act(...args),1,args.join(','))}
function fly(){
  if(g.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
// A recruit fills a vacancy without disturbing the chosen seats.
p.click('crew');p.click('crewMove');p.click('crewAuto')
p.click('crewDone');p.click('crewBack')
const founders=roster(p)
p.click('firstPort');p.advance(75);p.click('dock');p.click('portHire')
hireCandidate(p.$,0)
assert.equal(read(F.ROSTER_COUNT),4)
assert.deepEqual(roster(p).slice(0,3),founders)
assert.equal(new Set(roster(p).map(([,s])=>s)).size,4)
roundTrip(p,true)

// Losses compact the list. Surviving actors stay in their chosen cells
// and the first reserves take the vacated places.
assert.ok(g.startCrew(42,F.VOYAGE))
act(F.ARRANGE_ROLES)
const crew=roster(p)
assert.ok(g.restartEncounter(1,F.SURFACE,0))
assert.ok(g.voyageAuto())
act(F.RETURN_CREW)
assert.ok(read(F.ROSTER_COUNT)<crew.length)
const survivors=roster(p)
assert.equal(new Set(survivors.slice(0,12).map(([,s])=>s)).size,12)
for(const [id,s] of survivors)if(id<12)assert.equal(s,crew[id][1])
roundTrip(p)

for(const start of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  for(const seed of [1,2,3,7,17,42]){
    assert.ok(g.startCampaign(seed,start))
    act(F.ARRANGE_ROLES)
    for(const [,s,role] of roster(p))assert.equal(s<6,role===F.ROLE_GUARD||role===F.ROLE_CLOSE)
    act(F.PLACE_MEMBER,0,11)
    const plan=roster(p)
    act(F.SELECT,0)
    for(let i=0;i<8&&g.readGame(F.SHIP,0,F.UNDERWAY);i++)fly()
    act(F.DESCEND);act(F.PURSUE,0)
    for(let i=0;i<20&&pending()<0;i++)fly()
    assert.ok(pending()>=0)
    roundTrip(p,true)
    act(F.INTERCEPT)
    assert.deepEqual(roster(p),plan)
    landed(p)
    roundTrip(p,true)
    if(!read(F.AUTOMATIC)){
      act(F.PLAN_ORDER,read(F.ACTIVE),F.MOVE)
      roundTrip(p,true)
      act(F.END_TURN,read(F.ACTIVE))
      assert.equal(g.act(F.PLACE_MEMBER,0,5),0)
    }
    roundTrip(p,true)
    assert.ok(g.voyageAuto())
    act(F.RETURN_CREW)
    for(const [id,s] of roster(p))assert.equal(s,plan.find(row=>row[0]===id)[1])
    roundTrip(p,true)
  }
}

// Across all map families both reflections keep the same physical pair.
assert.ok(g.startFormation(42,F.SURFACE,0))
for(const [a,b] of [[0,0],[1,11],[2,6],[3,4],[12,7]])act(F.PLACE_MEMBER,a,b)
const planned=roster(p)
for(const restart of ['restartBattle','restartApproach','restartEncounter']){
  for(const [site,loc] of [[F.SURFACE,0],[F.DECK,1],[F.ASTEROID,4]]){
    for(let seed=1;seed<=12;seed++){
      assert.ok(g[restart](seed,site,loc))
      landed(p)
      assert.deepEqual(roster(p),planned)
      roundTrip(p)
      assert.equal(restore(p,p.snapshot(),true),0)
      act(F.END_TURN,read(F.ACTIVE))
      roundTrip(p)
    }
  }
  if(restart==='restartApproach')assert.equal(read(F.INFILTRATION),1)
}

// A valid outer checksum must not make duplicate or invalid seats acceptable.
assert.ok(g.startCrew(42,F.FOUNDERS))
act(F.ARRANGE_ROLES)
const saved=p.snapshot()
assert.equal(saved[4],43)
for(const value of [-1,12,saved.readInt32LE(saved.length-48)]){
  const broken=Buffer.from(saved)
  broken.writeInt32LE(value,broken.length-52)
  let sum=2166136261
  for(const n of broken.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  broken.writeUInt32LE(sum,broken.length-4)
  assert.equal(restore(p,broken),0)
  assert.deepEqual(p.snapshot(),saved)
}
console.log('Formation 18 · click, drag, reserve, 3 viewports, 18 campaigns, 108 maps, save and reload OK')
