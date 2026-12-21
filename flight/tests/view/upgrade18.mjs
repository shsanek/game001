// Build genuine saves with the archived browser release, then resume them
// through the current packaged title menu. Only gameplay state is checked.
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {dock31} from './dock31.mjs'
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'

const before=process.argv[2]||'build/before18/dist'
const old=runInNewContext(readFileSync(before+'/abi.js','utf8')+';F')
const district=old.INFILTRATION!==undefined
const release=district?'18А':'17Б.1'
const previous=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(before+'/game.wasm'))).exports
const read=key=>previous.readGame(old.GAME,0,key)
const ship=key=>previous.readGame(old.SHIP,0,key)
const fleet=(key,i=-1)=>previous.readGame(old.FLEET,i,key)
const job=(key,i=-1)=>previous.readGame(old.JOB,i,key)
const act=(...args)=>assert.equal(previous.act(...args),1,release+' command '+args)
function advance(){
  if(ship(old.PAUSED))act(old.PAUSE_FLIGHT)
  act(old.ADVANCE,3600)
}
const auto='astera.stellar',manual=auto+'.manual'
function save(){
  return Buffer.from(previous.memory.buffer,previous.savePtr(),previous.saveSize()).toString('base64')
}
function resume(slot,other){
  const storage=new Map([[auto,slot],[manual,other]])
  const page=loadPage(612,672,true,'',true,()=>42,storage)
  assert.equal(page.$('titleContinue').disabled,false)
  assert.ok(!page.$('voyageWarning').textContent)
  page.click('titleContinue')
  return page
}
for(const origin of [old.START_FOUNDERS,old.START_COURIERS,old.START_SETTLERS]){
  for(const kind of [old.JOB_DELIVERY,old.JOB_ARCHIVE,old.JOB_HUNT]){
    assert.equal(previous.startCampaign(42,origin),1)
    act(old.SELECT,0)
    for(let i=0;i<30&&ship(old.UNDERWAY);i++)advance()
    act(old.PORT,1)
    const target=job(old.JOB_TARGET,kind)&255
    const [x,z]=[old.JOB_X,old.JOB_Z].map(k=>Math.round(job(k,kind)*1000))
    act(old.JOB_ORDER,old.JOB_ACCEPT,job(old.JOB_ID,kind))
    act(old.PORT)
    if(kind===old.JOB_ARCHIVE)act(old.TRAIN_FLIGHT,0)
    const campaign=save()
    function verify(page,quiet=district?read(old.INFILTRATION):0){
      const {F,game}=page
      for(const field of ['WORLD_SEED','CAMPAIGN_ORIGIN','WORLD_TICKS','ROSTER_COUNT','CREDITS','MEDICINE'])
        assert.equal(page.read(F[field]),read(old[field]),field)
      for(const field of ['JOB_ID','JOB_TOTAL','JOB_DUE','JOB_RATING','JOB_GOAL','JOB_SIZE','JOB_RETURNING'])
        assert.equal(game.readGame(F.JOB,-1,F[field]),job(old[field]),field)
      assert.equal(game.readGame(F.JOB,-1,F.JOB_GRADE),district?job(old.JOB_GRADE):-1)
      assert.equal(page.read(F.INFILTRATION),quiet)
    }
    const arrived=resume(campaign,campaign)
    verify(arrived)
    assert.equal(arrived.read(arrived.F.DOCKED),0)
    if(kind===old.JOB_ARCHIVE){
      assert.equal(arrived.game.readGame(arrived.F.STUDIES,0,arrived.F.FLIGHT_ACTIVE),0)
    }
    if(kind!==old.JOB_HUNT)continue
    act(old.COURSE,x,z)
    for(let i=0;i<50&&fleet(old.FLEET_PENDING)<0;i++){
      if(fleet(old.FLEET_VISIBLE,target)===1&&fleet(old.FLEET_TRACK)!==target)act(old.PURSUE,target)
      advance()
    }
    assert.equal(fleet(old.FLEET_PENDING),target)
    const pending=resume(save(),campaign)
    const quiet=district&&fleet(old.FLEET_SITE)!==old.DECK
    verify(pending,Number(quiet))
    assert.ok(pending.$('boardingNotice').open)
    assert.equal(pending.$('boardingApproach').hidden,!quiet)
    dock31(pending.game,pending.F,id=>pending.click(id.slice(1)),pending.paint)
    assert.equal(pending.read(pending.F.INFILTRATION),Number(quiet))
    // A pending encounter enters the new field. A battle already in
    // progress must finish on the archived layout with its order intact.
    assert.equal(pending.read(pending.F.TILES),39*29)
    assert.equal(pending.read(pending.F.DISTRICT_LAYOUT),19)
    act(old.INTERCEPT)
    for(let i=0;i<100&&(read(old.ROUND)<2||read(old.AUTOMATIC));i++)
      act(read(old.AUTOMATIC)?old.AUTO_STEP:old.END_TURN,read(old.ACTIVE))
    assert.equal(read(old.ROUND),2)
    act(old.PLAN_ORDER,read(old.ACTIVE),old.MOVE)
    const battle=save()
    const page=resume(battle,campaign)
    const {F,game,read:r,click,$}=page
    verify(page)
    assert.equal(r(F.SCENARIO),F.TACTICAL)
    assert.equal(r(F.TILES),29*21)
    assert.equal(r(F.DISTRICT_LAYOUT),0)
    assert.equal(r(F.ACTIVE),read(old.ACTIVE))
    assert.equal(r(F.ROUND),2)
    assert.equal(r(F.PLANNED_COMMAND),F.MOVE)
    click('voyageAuto');click('confirmRetreat')
    const result=r(F.OUTCOME)
    assert.equal(previous.voyageAuto(),1)
    assert.equal(result,read(old.OUTCOME))
    assert.ok(result===F.VICTORY||result===F.DEFEAT)
    click('backToMap')
    act(old.RETURN_CREW)
    assert.equal(game.readGame(F.FLEET,target,F.FLEET_RESULT),result)
    // The new AI can cross an ally. In the 18A settlers' fight this
    // saves crew member 2, who still falls in the original simulation.
    const crew=(g,f)=>Array.from({length:g.readGame(f.GAME,0,f.ROSTER_COUNT)},
      (_,i)=>g.readGame(f.PERSON,i,f.PERSON_ID))
    const expected=origin===old.START_SETTLERS?Array.from({length:12},(_,i)=>i):
      origin===old.START_COURIERS?[0,1]:[0,1,2]
    assert.deepEqual(crew(game,F),expected)
    assert.deepEqual(crew(previous,old),district&&origin===old.START_SETTLERS?
      expected.filter(id=>id!==2):expected)
    click('returnTitle');click('titleSlots')
    assert.ok(!$('slotLoad').disabled)
    click('slotLoad');click('slotLoad')
    assert.equal(r(F.DOCKED),0)
    assert.equal(r(F.CAMPAIGN_ORIGIN),origin)
    assert.equal(game.readGame(F.JOB,-1,F.JOB_ID),job(old.JOB_ID))
    console.log(release+' → 31 origin',origin,'delivery, archive, hunt, intercept, battle, return and manual slot OK')
  }
}
