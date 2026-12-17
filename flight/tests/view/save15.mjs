import {loadPage,store} from './packed.mjs'
import {hireCandidate,hireElements} from './hire-helpers.mjs'
import {moduleBattle} from '../itemskills.mjs'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const auto='astera.stellar',manual=auto+'.manual'
const encoded=page=>page.snapshot().toString('base64')
const open=(width,storage)=>loadPage(width,width===612?672:900,true,'',true,()=>42,storage)
const all=el=>[el,...el.children.flatMap(all)]
const journal=(p,chart)=>p.$('records').events.click({target:{closest:()=>({dataset:{chart}})}})
function fresh(width){
  const p=open(width)
  p.click('titleNew');p.click('startWorld')
  assert.ok(store.get(auto)===encoded(p))
  return p
}

// Compare the same trip without interruption and across fresh instances of
// the packed page, including the selected skill, the report and the quote.
function route(width,reload){
  store.clear()
  let p=fresh(width)
  const {F}=p
  const get=(k,s=F.GAME,i=0)=>p.game.readGame(s,i,k)
  const send=(...cmd)=>assert.ok(p.game.act(...cmd),'command '+cmd)
  const click=id=>p.click(id),key=k=>p.key(k)
  const states=[]
  function checkpoint(label,hide=false){
    if(hide)p.listeners.pagehide()
    const before=p.snapshot()
    assert.ok(store.get(auto)===before.toString('base64'),label+' auto')
    states.push(before)
    if(!reload)return
    p=open(width)
    assert.ok(before.equals(p.snapshot()),label+' title')
    click('titleContinue')
    assert.ok(before.equals(p.snapshot()),label+' continue')
  }
  click('firstPort');send(F.ADVANCE,250);p.paint()
  click('dock');click('portOrders')
  const accept=label=>all(p.$('portJobs')).find(el=>el.onclick&&el.innerHTML?.includes(label)).onclick()
  accept('Перехват');accept('Принять');click('portBack');click('portHire')
  hireElements(p.$).rows[6].onclick()
  hireElements(p.$).inspect.onclick()
  assert.ok(get(F.TRIED,F.APPLICANT,6))
  for(let i=0;i<6;i++)hireCandidate(p.$,i)
  send(F.BUY_CARGO,F.SUPPLY_COUNT+F.MOD_TICK)
  const serial=get(F.SERIAL,F.CARGO,get(F.CARGO_COUNT)-1)
  send(F.FIT_CARGO,6,F.MODULE,serial)
  click('leavePort')
  send(F.STUDY,4);send(F.CRAFT,F.CRAFT_CELL,-1);send(F.CRAFT,F.CRAFT_MEDICINE,-1)
  click('descend');send(F.PURSUE);send(F.PAUSE_FLIGHT);send(F.ADVANCE,140)
  assert.equal(get(F.WORLD_TICKS),390)
  p.document.hidden=true
  p.document.events.visibilitychange()
  p.document.hidden=false
  p.document.events.visibilitychange()
  checkpoint('surface flight')
  p.advance(3)
  assert.ok(p.$('boardingNotice').open)
  assert.equal(get(F.WORLD_TICKS),391)
  checkpoint('contact')
  click('boardingMenu');click('titleSlots');click('slotSave')
  assert.ok(store.get(manual)===encoded(p))
  click('slotBack');click('titleContinue');click('boardingStart')
  p.autoplay();key('KeyW')
  checkpoint('deferred turn')
  for(let i=0;i<100;i++){
    p.autoplay()
    if(get(F.ACTIVE)===6&&p.game.previewSkill(6,get(F.CELL,F.UNIT,12),F.TICK_PUSH))break
    key('Space')
  }
  key('Digit2');key('KeyN')
  assert.equal(get(F.PLANNED_ACTION),F.TICK_PUSH)
  assert.equal(get(F.SELECTED),get(F.CELL,F.UNIT,12))
  assert.equal(p.snapshot()[4],39)
  checkpoint('planned action')
  click('fightTitle');click('titleSlots')
  const previous=store.get(manual)
  click('slotSave')
  assert.ok(store.get(manual)===previous)
  click('slotBack');click('titleSlots');click('slotSave');click('slotSave')
  const planned=store.get(manual)
  assert.ok(planned===encoded(p)&&previous!==planned)
  assert.match(p.$('slotDetails').textContent,/v39.*\n.*Бой/)
  click('slotBack');click('titleTraining');p.advance(2);p.listeners.pagehide();click('resume')
  assert.ok(planned===encoded(p)&&store.get(auto)===planned)
  click('titleContinue')
  if(reload){
    key('Escape')
    assert.equal(get(F.PLANNED_COMMAND),-1)
    p=open(width)
    click('titleSlots');click('slotLoad');click('slotLoad')
    assert.ok(planned===encoded(p))
  }
  assert.equal(p.game.actionInfo(F.ACTION_TYPE),F.TICK_PUSH)
  key('Enter')
  assert.equal(get(F.ACTION_TYPE,F.ACTION),F.TICK_PUSH)
  checkpoint('action result')
  click('voyageAuto');click('confirmRetreat')
  assert.equal(get(F.OUTCOME),F.VICTORY)
  checkpoint('surface report')
  click('backToMap')
  assert.equal(get(F.MEDICINE),21)
  assert.equal(get(F.CRAFT_PROGRESS,F.WORKSHOP),141)
  assert.equal(get(F.STUDY_WORK_0,F.STUDIES,4),141)
  checkpoint('surface settlement')
  click('ascend')
  const goal=k=>Math.round(get(k,F.JOB,-1)*1000)
  send(F.COURSE,goal(F.JOB_X),goal(F.JOB_Z));send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600)
  send(F.PURSUE);send(F.PAUSE_FLIGHT);send(F.ADVANCE,24)
  assert.equal(get(F.WORLD_TICKS),661)
  checkpoint('orbital flight',true)
  p.advance(3)
  checkpoint('pirates')
  click('boardingStart');click('voyageAuto');click('confirmRetreat')
  const loot=get(F.TROPHIES),stock=get(F.CARGO_COUNT)
  assert.ok(loot>0)
  checkpoint('orbital report')
  click('backToMap')
  checkpoint('orbit settlement')
  assert.equal(get(F.CARGO_COUNT),stock+loot)
  assert.equal(p.game.act(F.RETURN_CREW),0)
  send(F.BERTH,6,1);send(F.BERTH,8,0);send(F.STUDY,4,F.STUDY_ASSEMBLY)
  const spare=p.game.personItem(0,F.SPARE,F.SERIAL)
  send(F.STOW_ITEM,0,F.SPARE,spare)
  send(F.CRAFT,F.CRAFT_CELL,-1);send(F.CRAFT,F.CRAFT_KIT,spare);send(F.CRAFT,F.CRAFT_MEDICINE,-1)
  send(F.SELECT);send(F.PAUSE_FLIGHT);send(F.ADVANCE,600)
  click('descend');click('dock')
  assert.equal(get(F.TRIED,F.APPLICANT,6),1)
  send(F.INSTALL,F.QUARTERS);send(F.INSTALL,F.INFIRMARY);send(F.REORDER,6,0)
  const quote=()=>{key('KeyB');click('shipYardTab');click('yardSwift');click('yardReview')}
  quote()
  const terms=p.$('yardFinalTotals').innerHTML
  checkpoint('before purchase')
  if(reload){
    assert.ok(!p.$('yardConfirm').open)
    click('dock');quote()
    assert.equal(p.$('yardFinalTotals').innerHTML,terms)
  }
  click('yardAccept');click('yardAccept')
  checkpoint('after purchase')
  assert.equal(get(F.CREDITS),1442)
  assert.equal(get(F.YARD_SERIAL,F.YARD,-1),1)
  assert.equal(get(F.WARD_PATIENT,F.WARD,1),6)
  assert.equal(get(F.CRAFT_SERIAL,F.WORKSHOP),spare)
  assert.equal(p.game.personItem(0,F.MODULE,F.SERIAL),serial)
  assert.ok(store.get(manual)===planned)
  return states
}
for(const width of [612,1440]){
  const live=route(width,false),reloaded=route(width,true)
  assert.ok(live.every((b,i)=>b.equals(reloaded[i])))
}

store.clear()
const first=fresh(612)
first.key('KeyJ');journal(first,'save')
const original=store.get(manual)
first.key('Escape')
const newer=open(612)
newer.click('titleNew');newer.$('worldSeed').value='777';newer.click('originCouriers')
newer.click('keepWorld')
assert.ok(store.get(auto)===original)
newer.click('titleNew');newer.$('worldSeed').value='777';newer.click('originCouriers')
newer.click('startWorld')
const replacement=store.get(auto)
assert.ok(original!==replacement&&store.get(manual)===original)
first.click('firstPort');first.advance(8);first.listeners.pagehide()
assert.match(first.$('voyageWarning').textContent,/другой вкладке/)
assert.ok(store.get(auto)===replacement)
newer.key('Escape');newer.click('titleSlots');newer.click('slotDelete');newer.click('slotBack')
assert.equal(store.get(manual),original)
newer.click('titleSlots');newer.click('slotDelete');newer.click('slotDelete')
assert.ok(!store.has(manual)&&store.get(auto)===replacement)
first.key('KeyJ');journal(first,'save')
assert.ok(!store.has(manual)&&store.get(auto)===replacement)

let deny=true
const quota={
  get:key=>store.get(key),
  set(key,value){
    if(deny)throw Object.assign(Error('quota'),{name:'QuotaExceededError'})
    store.set(key,value)
  }
}
const p=open(612,quota)
p.click('titleContinue');p.click('firstPort');p.advance(8);p.listeners.pagehide()
assert.match(p.$('voyageWarning').textContent,/нет места/)
assert.ok(store.get(auto)===replacement&&encoded(p)!==replacement)
deny=false
p.listeners.pagehide()
assert.ok(store.get(auto)===encoded(p)&&!p.$('voyageWarning').textContent)
p.key('KeyJ');journal(p,'save')
const safe=store.get(manual)
assert.ok(safe===encoded(p))
p.key('Escape');p.advance(3);p.key('Escape');p.click('titleSlots')
deny=true
p.click('slotSave');p.click('slotSave')
assert.ok(store.get(manual)===safe)
assert.match(p.$('titleNotice').textContent,/нет места/)
const blocked=open(612,{get(){throw Error('disabled')}})
blocked.click('titleNew');blocked.click('startWorld')
assert.match(blocked.$('voyageWarning').textContent,/недоступно/)

// Typed imports reject a perfectly valid exercise in the wrong slot.
// A damaged manual record must not release the journal's clock hold.
const old=JSON.parse(gunzipSync(readFileSync('tests/core/save15-legacy.json.gz')))
store.set(auto,old[27])
store.set(manual,'broken')
const migration=open(612)
migration.listeners.pagehide()
assert.equal(store.get(auto),old[27])
migration.click('titleContinue')
assert.equal(Buffer.from(store.get(auto),'base64')[4],29)
store.set(auto,old[23])
const chart=open(612)
chart.click('titleContinue');chart.key('KeyJ')
assert.equal(chart.$('records').hidden,false)
const before=chart.snapshot()
journal(chart,'load')
assert.ok(before.equals(chart.snapshot())&&chart.read(chart.F.WORLD_STOPPED))
store.set(manual,safe)
migration.game.start(42,migration.F.TACTICAL)
const wrong=encoded(migration)
for(const corrupt of ['broken',wrong,'A'.repeat(500000)]){
  store.set(auto,corrupt)
  const fallback=open(612)
  assert.match(fallback.$('titleVoyage').textContent,/Ручное/)
  fallback.listeners.pagehide()
  assert.ok(store.get(auto)===corrupt)
  fallback.click('titleContinue')
  assert.ok(store.get(auto)===safe)
}

// The previous UI saved a skill choice separately, tied to the exact
// board checksum. A matching choice migrates once, then travels in v39.
store.clear()
const {game,F}=chart
const {actor,cell}=moduleBattle(game,F,F.MOD_TICK)
assert.equal(game.act(F.SELECT,cell),1)
assert.equal(chart.read(F.ACTIVE),actor)
const stamp=chart.snapshot().readUInt32LE(chart.snapshot().length-4)
const oldKey='astera.training.wide.voyage.order'
store.set(auto,encoded(chart))
store.set(oldKey,JSON.stringify([stamp,F.ATTACK_SKILL,F.TICK_PUSH]))
const upgraded=open(612)
upgraded.click('titleContinue')
assert.ok(!store.has(oldKey)&&upgraded.snapshot()[4]===39)
assert.equal(upgraded.read(F.PLANNED_ACTION),F.TICK_PUSH)
upgraded.key('Escape')
assert.equal(upgraded.read(F.PLANNED_COMMAND),-1)
const copy=open(612)
assert.ok(!copy.$('titleSlots').hidden)
copy.click('titleSlots');copy.click('slotSave')
assert.ok(store.get(manual)===encoded(upgraded))
assert.equal(copy.read(F.PLANNED_COMMAND),-1)

// A storage event can reveal a rollback even when the visible bytes are
// identical by the time the stale tab next attempts to write.
upgraded.listeners.storage({key:auto})
upgraded.key('Space');upgraded.listeners.pagehide()
assert.ok(store.get(manual)===store.get(auto))
console.log('15A packed UI: 13 paired checkpoints at 612/1440, slot management, quota, tab conflicts, recovery and migration OK')
