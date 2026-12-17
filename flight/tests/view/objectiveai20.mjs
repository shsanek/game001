// The shipped browser module, its controls and its own campaign saves.
// All branches begin at a port or a contact reached through normal travel.
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'

const {game:g,F,snapshot,read}=loadPage()
const unit=(id,key)=>g.readGame(F.UNIT,id,key),cell=id=>unit(id,F.CELL)
const fleet=(id,key)=>g.readGame(F.FLEET,id,key),job=(id,key)=>g.readGame(F.JOB,id,key)
const ship=key=>g.readGame(F.SHIP,0,key),log=key=>g.readGame(F.LOG,0,key)
const active=()=>read(F.ACTIVE),pending=()=>fleet(-1,F.FLEET_PENDING)
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const move=to=>act(F.MOVE,active(),to)
function step(n=1){
  for(let i=0;i<n;++i)act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
}
function restore(data){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),data.length).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(snapshot(),data)
}
function journal(...patterns){
  const before=snapshot()
  for(const [w,h] of [[612,672],[1440,900]]){
    const storage=new Map([['astera.stellar',before.toString('base64')]])
    const page=loadPage(w,h,true,'',false,()=>42,storage)
    page.click('results')
    const html=page.$('battleLog').innerHTML
    for(const pattern of patterns)assert.match(html,pattern)
    assert.doesNotMatch(html,/undefined|NaN/)
    assert.deepEqual(page.snapshot(),before)
  }
}
function tick(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
function port(seed){
  assert.ok(g.startCampaign(seed,F.START_SETTLERS))
  act(F.SELECT,0)
  for(let n=0;n<50&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(F.DOCKED),0)
}
function intercept(id){
  for(let n=0;n<80&&pending()<0;++n){
    if(fleet(id,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
    tick()
  }
  assert.equal(pending(),id)
  act(F.INTERCEPT)
  assert.equal(read(F.DISTRICT_LAYOUT),19)
  assert.equal(read(F.BEACON_CELL),-1)
}
function hunt(seed){
  port(seed)
  act(F.PORT,1)
  const target=job(F.JOB_HUNT,F.JOB_TARGET)&255
  const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(F.JOB_HUNT,k)*1e3))
  act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_HUNT,F.JOB_ID))
  act(F.PORT)
  act(F.COURSE,...course)
  intercept(target)
  assert.equal(read(F.INFILTRATION),1)
}

// The first lookout is still on its quiet circuit until the first shot.
// A second pirate closes up. The bounty moves with the retreating lookout.
hunt(197)
step(17)
assert.equal(cell(12),324)
assert.equal(read(F.BEACON_CELL),-1)
assert.equal(log(F.AI_INTENT),F.INTENT_NONE)
act(F.ATTACK,active(),cell(12))
assert.equal(read(F.INFILTRATION),2)
assert.equal(read(F.BEACON_HOLDER),12)
step(12)
assert.equal(log(F.AI_INTENT),F.INTENT_ESCORT)
const before=snapshot(),start=cell(12)
step(2)
assert.equal(log(F.AI_INTENT),F.INTENT_CARRY)
assert.equal(log(F.EVENT),F.MOVED)
assert.ok(g.hexDistance(cell(13),cell(12))<g.hexDistance(cell(13),start))
assert.equal(read(F.BEACON_CELL),cell(12))
assert.equal(log(F.EXTRA),20)
journal(/Уносит маяк в укрытие/,/Прикрывает отход с маяком/)
const after=snapshot()
restore(before)
step(2)
assert.deepEqual(snapshot(),after)

// Focus on the carrier. On its fall replay the next activation twice,
// leaving the item on the floor, then picking it up with crew member 9.
hunt(197)
for(const [passes,orders] of [[17,1],[26,2],[9,2],[1,1],[1,2],[5,1]]){
  step(passes)
  for(let i=0;i<orders;i++)act(F.ATTACK,active(),cell(12))
}
const dropped=snapshot(),loot=read(F.BEACON_CELL)
assert.equal(loot,357)
assert.equal(read(F.BEACON_HOLDER),-1)
assert.equal(unit(12,F.HP),0)
assert.equal(active(),9)
journal(/Гекс 358 · Завершите здесь движение/)
step(2)
assert.equal(log(F.AI_INTENT),F.INTENT_RECOVER)
assert.equal(cell(13),loot)
assert.equal(read(F.BEACON_HOLDER),13)
journal(/Спешит к обронённому маяку/)
restore(dropped)
move(loot)
assert.equal(log(F.AI_INTENT),F.INTENT_TAKEN)
assert.equal(read(F.BEACON_HOLDER),9)
restore(snapshot())
step(2)
assert.equal(log(F.EVENT),F.ATTACKED)
assert.equal(log(F.AI_INTENT),F.INTENT_RETAKE)
assert.equal(g.readGame(F.ACTION,0,F.VICTIM),9)
journal(/Подбирает маяк/,/Отбивает маяк у отряда/)
assert.ok(g.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
act(F.RETURN_CREW)
assert.equal(job(-1,F.JOB_RETURNING),1)
act(F.SELECT,0)
for(let n=0;n<50&&ship(F.UNDERWAY);n++)tick()
assert.equal(read(F.DOCKED),0)
act(F.PORT,1)
act(F.JOB_ORDER,F.JOB_CLAIM,job(-1,F.JOB_ID))
assert.equal(job(-1,F.JOB_ID),-1)
assert.equal(read(F.BEACON_CELL),-1)
restore(snapshot())

// Other patrols regroup around an isolated, badly hurt squadmate.
assert.ok(g.startCampaign(26,F.START_SETTLERS))
act(F.COURSE,...[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>Math.round(fleet(9,k)*1e3)))
intercept(9)
assert.equal(read(F.INFILTRATION),0)
step(39)
act(F.ATTACK,active(),280)
step(107)
assert.equal(active(),15)
assert.ok(unit(20,F.HP)*2<=unit(20,F.MAX_HP))
assert.equal(g.hexDistance(cell(15),cell(20)),2)
step()
assert.equal(log(F.AI_INTENT),F.INTENT_RESCUE)
assert.equal(g.hexDistance(cell(15),cell(20)),1)
journal(/Идёт на выручку/)

// Two branches of the same colony. With the crew outside the perimeter
// adult 20 returns to the den. An intruder draws the adults away.
port(0)
act(F.DESCEND)
act(F.PURSUE,7)
intercept(7)
const arrival=snapshot(),den=read(F.DEN_CELL)
assert.equal(den,166)
step(105)
assert.equal(cell(20),den)
assert.equal(log(F.AI_INTENT),F.INTENT_DEN)
journal(/Логово · Гекс 167/,/Охраняет логово/)
restore(arrival)
step()
move(163)
assert.equal(g.hexDistance(cell(2),den),3)
step(6)
move(161)
step(61)
assert.equal(log(F.AI_INTENT),F.INTENT_DRIVE_OFF)
assert.equal(log(F.EVENT),F.ATTACKED)
assert.equal(log(F.TARGET),cell(2))
journal(/Гонит от логова/)
assert.ok(g.voyageAuto())
restore(snapshot())
console.log('Mission AI: hidden approach, escort, pickup and retake, rescue and den branches, packed log at 612 and 1440')
