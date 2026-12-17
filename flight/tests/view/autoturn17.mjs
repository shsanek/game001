import {loadPage,loadLegacy,store} from './packed.mjs'
import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

function fresh(quiet=false){
  store.clear()
  const p=loadLegacy(612,672,quiet)
  p.click('training')
  return p
}
function move(p,id){
  p.pick(id)
  assert.equal(p.$('move').disabled,false)
  p.key('Enter')
}
function assertPassed(p,actor){
  const {F,game}=p
  assert.equal(game.readGame(F.LOG,0,F.EVENT),F.TURN_ENDED)
  assert.equal(game.readGame(F.LOG,0,F.ACTOR),actor)
}
const manual=fresh()
move(manual,44)
manual.key('Space')
const after=manual.snapshot()
for(const speed of [1,2,4]){
  const p=fresh()
  for(let n=1;n<speed;n*=2)p.key('KeyY')
  move(p,44)
  const before=p.snapshot()
  assert.equal(p.read(p.F.CAN_WAIT),1)
  assert.equal(p.$('turnHint').textContent,'Нет действий')
  p.advance(Math.ceil(30/speed))
  assert.deepEqual(p.snapshot(),before,'never truncate the walk')
  p.advance(8)
  assertPassed(p,0)
  assert.deepEqual(p.snapshot(),after,'same command and save as Space')
  p.advance(14)
  assert.deepEqual(p.snapshot(),after)
}

const quiet=fresh(true)
move(quiet,82)
const spent=quiet.snapshot()
assert.equal(quiet.$('ap').textContent,'0 ОД')
const still=()=>{
  quiet.advance(10)
  assert.deepEqual(quiet.snapshot(),spent)
}
quiet.document.hidden=true
still()
quiet.document.hidden=false
for(const [open,close] of [['fightOptions','fightOptions'],['fightHelp','closeGuide'],['retreat','cancelRetreat'],
    ['results','results'],['inHand','closeGear'],['intel','intel'],['chooseMap','cancelMap']]){
  quiet.click(open)
  still()
  quiet.click(close)
}
quiet.click('resume')
const orbit=quiet.snapshot()
quiet.advance(12)
assert.deepEqual(quiet.snapshot(),orbit)
const replay=loadLegacy(612,672,true)
replay.click('training')
assert.deepEqual(replay.snapshot(),spent,'restore does not immediately issue an order')
replay.advance(3)
assert.deepEqual(replay.snapshot(),spent)
replay.advance(6)
assertPassed(replay,0)
assert.equal(replay.read(replay.F.ACTIVE),1)

// Finishing manually while the actor still walks must not skip the next one.
const queued=fresh()
move(queued,44)
queued.key('Space')
queued.advance(50)
assert.deepEqual(queued.snapshot(),after)
const two=fresh()
move(two,56)
move(two,62)
const committed=two.snapshot()
two.advance(20)
assert.deepEqual(two.snapshot(),committed,'queued attack still playing')
two.advance(28)
assertPassed(two,0)
assert.equal(two.game.readGame(two.F.ACTION,0,two.F.COVER_ROLL),26)
assert.match(two.$('latest').textContent,/Бросок 26/)

// A last human order directly before the AI still gives each side one turn.
const enemy=fresh(true)
enemy.key('Space')
const {game:g,F}=enemy
const endCell=Array.from({length:enemy.read(F.TILES)},(_,i)=>i).find(i=>g.previewPath(1,i)&&g.routeInfo(0,F.PATH_AP)>=8)
move(enemy,endCell)
enemy.advance(6)
assertPassed(enemy,1)
assert.equal(enemy.read(F.AUTOMATIC),1)
assert.equal(enemy.$('autoPanel').hidden,false)
enemy.key('Space')
const paused=enemy.snapshot()
enemy.advance(22)
assert.deepEqual(enemy.snapshot(),paused)
enemy.key('Space')
enemy.autoplay()
assert.equal(enemy.read(F.ACTIVE),2)

// Earn the actual perks in practice. The first remaining choice costs one
// point and the next one costs none. Neither should be taken away on reload.
const setup=fresh(true)
for(let i=0;setup.game.readGame(F.PERSON,0,F.PERK_POINTS)<2;i++)assert.ok(i<40&&setup.game.exercise())
for(const skill of [F.PERK_IGNITION,F.PERK_SWITCH])assert.ok(setup.game.act(F.LEARN_PERK,0,skill,0))
store.set('astera.training',setup.snapshot().toString('base64'))
const perk=loadLegacy(612,672,true)
perk.click('training')
move(perk,44)
assert.equal(perk.$('turnHint').textContent,'Зажигание')
const affordable=perk.snapshot()
perk.advance(20)
assert.deepEqual(perk.snapshot(),affordable)
perk.key('Digit3')
perk.key('Enter')
assert.equal(perk.$('ap').textContent,'0 ОД')
assert.equal(perk.$('turnHint').textContent,'Смена · 0 ОД')
const spare=perk.snapshot()
const resumed=loadLegacy(612,672,true)
resumed.click('training')
resumed.advance(22)
assert.deepEqual(resumed.snapshot(),spare)
resumed.click('inHand')
assert.equal(resumed.$('equipModule').disabled,false)
resumed.click('equipModule')
assert.match(resumed.$('message').textContent,/Перехват без затрат ОД/)
assert.equal(resumed.$('turnHint').textContent,'Нет действий')
resumed.advance(7)
assertPassed(resumed,0)

// A persisted campaign MOVE with a legal destination remains available.
// Leave the map and title up after the actual order, then resume and skip.
store.clear()
const bytes=JSON.parse(gunzipSync(file('tests/core/foes17-legacy.json.gz')))[39]
store.set('astera.stellar',bytes)
const voyage=loadPage(1440,900,true)
const saved=voyage.snapshot(),actor=voyage.read(F.ACTIVE)
voyage.advance(15)
assert.deepEqual(voyage.snapshot(),saved)
assert.equal(voyage.read(F.PLANNED_COMMAND),F.MOVE)
// The old destination now saves a step through an ally. Keep the
// resumed move and verify that the newly available option stays live.
move(voyage,244)
assert.equal(voyage.read(F.REMAINING_COMMAND),F.MOVE)
voyage.advance(15)
assert.equal(voyage.read(F.ACTIVE),actor)
move(voyage,245)
assert.equal(voyage.read(F.REMAINING_COMMAND),F.END_TURN)
const ended=voyage.snapshot()
voyage.click('resume')
voyage.advance(12)
assert.deepEqual(voyage.snapshot(),ended)
voyage.click('returnTitle')
voyage.advance(12)
assert.deepEqual(voyage.snapshot(),ended)
voyage.click('titleContinue')
assert.deepEqual(voyage.snapshot(),ended)
voyage.advance(6)
assertPassed(voyage,actor)
assert.deepEqual(Buffer.from(store.get('astera.stellar'),'base64'),voyage.snapshot())
console.log('Auto-end DOM: full animation and queued attack, ×1/2/4, pause, 7 panels, map/title, saves, 1/0 AP actions, manual and AI')
