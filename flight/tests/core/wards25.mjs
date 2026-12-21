import {surfaceLeg30} from '../view/landing30.mjs'
// Browser Wasm only. No injected cargo, patients, deadlines or awards.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const g=instance('dist/game.wasm')
const story=(key,id=F.STORY_WARDS)=>g.readGame(F.STORY,id,key)
const job=(key,id=-1)=>g.readGame(F.JOB,id,key)
const read=key=>g.readGame(F.GAME,0,key),ship=key=>g.readGame(F.SHIP,0,key)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
const send=(command,a=0,b=0,c=0)=>assert.equal(g.act(command,a,b,c),1,'command '+[command,a,b,c])
const save=(core=g)=>Buffer.from(new Uint8Array(core.memory.buffer,core.savePtr(),core.saveSize()))
const load=data=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  return g.restoreCampaign(data.length,F.GALAXY)
}
let reloads=0,stale=0,malformed=0
function reload(data=save(),port=read(F.PORT_OPEN)){
  g.start(73,F.ORBIT)
  assert.equal(load(data),data[4],'save v'+data[4])
  assert.deepEqual(save(),data)
  if(port)send(F.PORT,1)
  ++reloads
}
function reject(cmd,...args){
  const before=save()
  assert.equal(g.act(cmd,...args),0)
  assert.deepEqual(save(),before)
  ++stale
}
function reply(action,id=F.STORY_WARDS){
  const args=[F.STORY_ORDER,id,story(F.STORY_PHASE,id),action]
  send(...args);reload();reject(...args)
}
function invalid(word,value){
  const before=save(),data=Buffer.from(before)
  assert.equal(data[4],61)
  // Two extra records and village trust precede training in the v61 trailer.
  const training=(4+F.FLIGHT_PROGRAMS)*28
  data.writeInt32LE(value,data.length-4*(training+14-word))
  const hash=data.subarray(0,-4).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261)
  data.writeUInt32LE(hash,data.length-4)
  assert.equal(load(data),0,'corrupt story '+word)
  assert.deepEqual(save(),before)
  ++malformed
}
function advance(ticks=1800){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,ticks)
}
function sail(id){
  if(read(F.DOCKED)===id)return
  send(F.SELECT,id)
  for(let n=0;n<100;n++){
    if(pending()>=0){
      assert.ok(read(F.GROUND_PLANET)>=0,'patrol '+pending())
      send(F.AVOID)
    }
    if(!ship(F.UNDERWAY))break
    advance()
  }
  assert.equal(read(F.DOCKED),id)
}
function visit(uid=job(F.JOB_GOAL)){
  if(read(F.PORT_OPEN))send(F.PORT)
  const town=(uid>>8&255)===F.TOWN,n=uid&255
  const planet=town?n>>2:n
  if(read(F.GROUND_PLANET)>=0&&read(F.GROUND_PLANET)!==planet){
    sail(0);send(F.ASCEND)
  }
  if(read(F.GROUND_PLANET)<0){
    sail(planet)
    if(town)send(F.DESCEND)
  }
  if(read(F.GROUND_PLANET)>=0)sail(town?n%4:0)
  send(F.PORT,1)
  if(story(F.STORY_ACTIVE)>=0&&uid===story(F.STORY_GOAL,-1)){
    assert.equal(story(F.STORY_HERE,-1),1)
    assert.equal(job(F.JOB_ACTION),F.JOB_STORY)
  }
  reload()
}
let baseRewards
function waitOffer(kind){
  for(let i=0;i<8&&job(F.JOB_ID,kind)<0;i++){
    send(F.PORT);send(F.CAMP)
    while(read(F.CAMP_TICKS)>0)advance()
    send(F.PORT,1)
  }
  assert.ok(job(F.JOB_ID,kind)>0)
}
function outing(stage){
  assert.equal(story(F.STORY_STAGE),stage)
  const p=story(F.STORY_PHASE)
  for(const a of [F.STORY_CONTINUE,F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C])
    reject(F.STORY_ORDER,F.STORY_WARDS,p,a)
  reply(F.STORY_LAND)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),F.VICTORY)
  reload()
  send(F.RETURN_CREW)
  assert.equal(story(F.STORY_SUPPLY_COUNT),2)
  assert.equal(story(F.STORY_STAGE),F.STORY_NO_STAGE)
  send(F.PORT,1)
  reload()
}
function start(origin=F.START_FOUNDERS,seed=62,issuer=0){
  assert.ok(g.startCampaign(seed,origin))
  sail(issuer)
  reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
  send(F.PORT,1)
  reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
  play(g,F,F.STORY_WARDS)
  if(!issuer&&origin===F.START_FOUNDERS){waitOffer(F.JOB_DOWNLOAD);play(g,F,F.STORY_ECHO)}
  baseRewards=read(F.REWARDS)
  assert.ok(baseRewards>0)
  const regular=Array.from({length:7},(_,i)=>job(F.JOB_ID,i)).find(order=>order>0)
  assert.ok(regular>0)
  reply(F.STORY_START)
  assert.equal(story(F.STORY_PHASE),F.STORY_FORK)
  assert.equal(story(F.CLINIC_BEDS),-1)
  reject(F.STORY_ORDER,F.STORY_DEBT,F.STORY_NEW,F.STORY_START)
  reject(F.JOB_ORDER,F.JOB_ACCEPT,regular,0)
  reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_FORK,F.STORY_CHOOSE_C)
  visit()
  outing(F.STORY_STAGE_BEDS)
}
function choose(i){
  const village=story(F.STORY_FORK_SITE)
  assert.equal(job(F.JOB_GOAL),village)
  assert.equal(story(F.CLINIC_BEDS),-1)
  reply([F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C][i])
  assert.equal(story(F.STORY_PHASE),[F.STORY_LEFT,F.STORY_RIGHT,F.STORY_HOME_A][i])
  reject(F.STORY_ORDER,F.STORY_WARDS,story(F.STORY_PHASE),F.STORY_CONTINUE)
  if(i===2){
    assert.equal(story(F.STORY_GOAL),story(F.STORY_BRANCH_C))
    assert.notEqual(story(F.STORY_GOAL),story(F.STORY_ISSUER))
    assert.ok([2,6,8].includes(story(F.STORY_GOAL)&255))
    visit()
    assert.equal(story(F.CLINIC_BEDS),-1)
    outing(F.STORY_STAGE_RESERVE)
    assert.equal(story(F.STORY_PHASE),F.STORY_HOME_B)
    reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_HOME_B,F.STORY_CONTINUE)
  }
}
function finish(i){
  assert.equal(job(F.JOB_GOAL),story(F.STORY_ISSUER))
  visit()
  assert.equal(story(F.CLINIC_BEDS),-1)
  const cash=read(F.CREDITS),fame=job(F.JOB_RENOWN),standing=job(F.JOB_RELATIONS)
  const medicine=read(F.MEDICINE),cargo=read(F.CARGO_COUNT)
  assert.equal(read(F.REWARDS),baseRewards)
  reply(F.STORY_CONTINUE)
  const reward=[820,480,640][i]
  assert.equal(story(F.STORY_PHASE),[F.STORY_END_A,F.STORY_END_B,F.STORY_END_C][i])
  assert.equal(story(F.STORY_ACTIVE),-1)
  assert.equal(read(F.CREDITS),cash+reward)
  assert.equal(read(F.REWARDS),baseRewards+reward)
  assert.equal(story(F.STORY_PAY),reward)
  assert.equal(job(F.JOB_RENOWN),fame+[6,16,24][i])
  assert.equal(story(F.STORY_CHANGE),[16,6,12][i])
  assert.equal(job(F.JOB_RELATIONS),standing+story(F.STORY_CHANGE))
  assert.equal(story(F.CLINIC_CHANGE),[-12,9,16][i])
  assert.equal(story(F.CLINIC_BEDS),[4,2,4][i])
  assert.deepEqual([read(F.MEDICINE),read(F.CARGO_COUNT)],[medicine,cargo])
  reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
  reject(F.STORY_ORDER,F.STORY_WARDS,story(F.STORY_PHASE),F.STORY_CONTINUE)
  return save()
}
const wounds=()=>Array.from({length:read(F.ROSTER_COUNT)},(_,i)=>{
  const person=k=>g.readGame(F.PERSON,i,k)
  return [person(F.PERSON_ID),person(F.MAX_HP)-person(F.HP)]
}).sort(([a],[b])=>a-b)
let patients=0,stays=0
function checkCamp(){
  if(read(F.PORT_OPEN))send(F.PORT)
  const beds=story(F.CLINIC_BEDS)
  assert.ok(beds>=0&&read(F.GROUND_PLANET)>=0)
  assert.equal(story(F.CLINIC_BONUS),2)
  send(F.CAMP)
  for(let n=0;n<2;n++){
    let left=beds
    const expected=wounds().map(([id,due])=>{
      const bonus=due&&left-->0?2:0
      assert.equal(g.readGame(F.WARD,id,F.WARD_CLINIC),bonus)
      if(bonus)patients++
      return [id,Math.max(0,due-2-bonus)]
    })
    const ticks=read(F.WORLD_TICKS),next=Math.ceil((Math.floor(ticks*24/6300)+1)*6300/24)
    advance(next-ticks)
    assert.deepEqual(wounds(),expected,'camp at '+read(F.DOCKED))
    reload()
  }
  ++stays
}
function fight(){
  if(read(F.PORT_OPEN))send(F.PORT)
  send(F.PURSUE,5)
  for(let i=0;i<30&&pending()<0;i++)advance()
  assert.ok(pending()>=0)
  send(F.INTERCEPT);reload()
  // Keep the landing line in place for one turn so enough patients
  // actually need both hours of treatment at each clinic.
  send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
  assert.equal(g.voyageAuto(),1)
  assert.equal(read(F.OUTCOME),F.VICTORY)
  reload();send(F.RETURN_CREW);reload()
}
for(let i=0;i<3;i++){
  start()
  invalid(0,F.STORY_SCAN)
  invalid(12,1)
  choose(i)
  const atHospital=finish(i)
  invalid(12,500)
  invalid(4,300)
  const day=read(F.WORLD_DAY)
  visit(story(F.STORY_FORK_SITE))
  const change=story(F.CLINIC_CHANGE)
  assert.equal(job(F.JOB_RELATIONS),50+change-.25*Math.sign(change)*(read(F.WORLD_DAY)-day))
  assert.equal(story(F.CLINIC_BEDS),[0,2,4][i])
  assert.equal(story(F.STORY_ACTIVE),-1)
  reload(atHospital,true)
  if(read(F.GROUND_PLANET)>=0){send(F.PORT);send(F.ASCEND);send(F.PORT,1)}
  reply(F.STORY_START,F.STORY_ECHO)
  assert.equal(story(F.STORY_ACTIVE),F.STORY_ECHO)
  assert.equal(story(F.STORY_PHASE,F.STORY_ECHO),F.STORY_SCAN)
  assert.equal(story(F.CLINIC_BEDS),[4,2,4][i])
  reply(F.STORY_GIVE_UP,F.STORY_ECHO)
  send(F.PORT)
  send(F.PLACE_MEMBER,0,9)
  assert.equal(save()[4],43)
  reload()
  // Keep the new records below both formation and a warehouse encounter.
  if(read(F.GROUND_PLANET)>=0)send(F.ASCEND)
  send(F.PORT,1)
  waitOffer(F.JOB_SHUTTLE)
  const pickup=job(F.JOB_ID,F.JOB_SHUTTLE)
  send(F.JOB_ORDER,F.JOB_ACCEPT,pickup)
  surfaceLeg30(g,F)
  send(F.JOB_ORDER,F.JOB_LAND,pickup)
  assert.equal(save()[4],read(F.URBAN_KIND)>=0?60:53)
  reload()
  assert.equal(story(F.STORY_PHASE),[F.STORY_END_A,F.STORY_END_B,F.STORY_END_C][i])
  assert.equal(story(F.STORY_PHASE,F.STORY_ECHO),F.STORY_CANCELLED)
  assert.ok(job(F.SHUTTLE_CRATE)>=0)
}
for(const i of [0,1]){
  start(F.START_SETTLERS,6)
  choose(i)
  finish(i)
  fight()
  const afterFight=save()
  for(const port of [0,1]){
    reload(afterFight,false)
    sail(port)
    assert.ok(wounds().filter(([,d])=>d>3).length>=4)
    checkCamp()
  }
}
assert.equal(stays,4)
assert.ok(patients>=12)
// A station can issue the commission too. The replacement is always
// somewhere else. The courier can cancel even after collecting it.
start(F.START_FOUNDERS,32,2)
choose(2)
reply(F.STORY_GIVE_UP)
assert.equal(story(F.STORY_PHASE),F.STORY_CANCELLED)
assert.equal(story(F.CLINIC_BEDS),-1)
assert.equal(read(F.REWARDS),baseRewards)
reject(F.STORY_ORDER,F.STORY_WARDS,F.STORY_NEW,F.STORY_START)
if(process.argv[2]){
  const previous=instance(process.argv[2])
  assert.ok(previous.startCampaign(4,F.START_FOUNDERS))
  assert.ok(previous.act(F.SELECT,0,0,0))
  for(let step=0;step<40&&previous.readGame(F.SHIP,0,F.UNDERWAY);step++){
    if(previous.readGame(F.SHIP,0,F.PAUSED))assert.ok(previous.act(F.PAUSE_FLIGHT,0,0,0))
    assert.ok(previous.act(F.ADVANCE,1800,0,0))
  }
  assert.ok(previous.act(F.PORT,1,0,0))
  assert.ok(previous.act(F.STORY_ORDER,F.STORY_CONVOY,F.STORY_NEW,F.STORY_START))
  const classic=save(previous)
  assert.equal(classic[4],41)
  reload(classic,true)
  assert.equal(story(F.STORY_ACTIVE),F.STORY_CONVOY)
  reply(F.STORY_GIVE_UP,F.STORY_CONVOY)
  assert.equal(save()[4],41)
  waitOffer(F.JOB_SHUTTLE)
  play(g,F,F.STORY_WARDS)
  reply(F.STORY_START)
  assert.equal(save()[4],61)
  assert.equal(story(F.STORY_PHASE,F.STORY_CONVOY),F.STORY_CANCELLED)
}
console.log('Пустые койки · 3 исхода, 4 стоянки. Часов лечения у пациентов — '+patients+
  ', загрузок — '+reloads+', отклонённых действий — '+stale+', повреждённых записей отклонено — '+malformed+'.')
