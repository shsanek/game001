import {loadLegacy,loadPage,store} from './packed.mjs'
import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

// Call the standalone handlers with actual projected CSS pixels. Include
// animation frames between pointer events, not just clicks on the HUD.
function controls(page){
  const {$,F,read,game,paint,view,click}=page
  const scene=$('scene')
  function pointer(cell,button=0){
    return {button,pointerId:4,isPrimary:true,
      clientX:game.projectHex(cell,F.X,...view()),clientY:game.projectHex(cell,F.Y,...view())}
  }
  function hover(id){
    scene.onpointermove(pointer(id))
    paint()
  }
  function tap(id,button=0){
    const e=pointer(id,button)
    scene.onpointermove(e)
    paint()
    scene.onpointerdown(e)
    paint()
    scene.onpointerup(e)
    paint()
  }
  function leave(){
    scene.onpointerleave()
    paint()
  }
  function order(i){
    assert.ok($('orders').innerHTML.includes('data-order="'+i+'"'))
    $('orders').onclick({target:{closest:()=>({dataset:{order:String(i)}})}})
    paint()
  }
  const action=k=>game.readGame(F.ACTION,0,k)
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const zone=id=>game.readGame(F.TILE,id,F.ACTION_ZONE)
  const zoneCount=()=>Array.from({length:read(F.TILES)},(_,i)=>zone(i)).reduce((a,b)=>a+b)
  click('training')
  return {hover,tap,leave,order,action,unit,zone,zoneCount,pointer}
}
for(const [w,h] of [[612,672],[1440,900]]){
  for(const manual of [true,false]){
    store.clear()
    const p=loadLegacy(w,h,true)
    const {F,game,$,key,read,snapshot,click}=p
    const {hover,tap,leave,order,action,unit,zone,zoneCount}=controls(p)
    const before=snapshot()
    assert.match($('moduleName').textContent,/Карабин К-2Ш 80\/80/)
    assert.match($('orders').innerHTML,/Контакт.*Импульс/)
    hover(56)
    key('Enter')
    assert.deepEqual(snapshot(),before)
    tap(56)
    assert.equal(game.routeInfo(2,F.PATH_CELL),56)
    for(const id of [62,55,43,76,57]){
      hover(id)
      assert.equal(game.routeInfo(2,F.PATH_CELL),56)
      assert.equal($('move').textContent,'Идти')
      assert.equal($('move').disabled,false)
    }
    // Confirm without pointerleave, while the pointer is over a different cell.
    key('Enter')
    assert.equal(unit(0,F.CELL),56)
    if(manual){
      order(1)
      assert.ok(zoneCount()>0)
      assert.equal(zone(62),0)
      hover(62)
      assert.match($('details').innerHTML,/Контакт.*Слишком далеко.*Без броска/)
      tap(62)
      const blocked=snapshot()
      hover(55)
      leave()
      assert.equal(game.actionInfo(F.ACTION_TYPE),F.CONTACT)
      assert.equal($('move').disabled,true)
      key('Enter')
      click('move')
      tap(62)
      assert.deepEqual(snapshot(),blocked)
      const again=loadLegacy(w,h,true)
      again.click('training')
      again.key('Enter')
      assert.equal(again.game.actionInfo(F.ACTION_TYPE),F.CONTACT)
      assert.deepEqual(again.snapshot(),blocked)
      key('Digit2')
    }else{
      tap(62)
    }
    assert.equal(zone(62),1)
    assert.equal(game.actionInfo(F.ACTION_TYPE),F.PULSE)
    assert.match($('details').innerHTML,/Импульс 15%.*60% × 25%/)
    assert.match($('route').innerHTML,/4 ОД · \+15 уст.*Цель выбрана/)
    const pinned=snapshot(),hint=$('details').innerHTML
    for(const id of [63,58,56,55,43,76,57,44]){
      hover(id)
      assert.equal(read(F.SELECTED),62)
      assert.equal(game.actionInfo(F.AIM_CELL),62)
      assert.equal(game.routeInfo(0,F.PATH_STEPS),0)
      assert.equal($('details').innerHTML,hint)
      assert.equal($('move').textContent,'Атаковать')
      assert.equal($('move').disabled,false)
    }
    assert.deepEqual(snapshot(),pinned)
    if(manual){
      leave()
      click('intel')
      assert.match($('statusPanel').innerHTML,/Боец 01.*Пират 01/)
      key('Escape')
      assert.equal($('statusPanel').hidden,true)
      assert.equal($('details').innerHTML,hint)
      click('move')
    }else key('Enter')
    assert.equal(action(F.ACTION_TYPE),F.PULSE)
    assert.equal(action(F.AIM_CELL),62)
    assert.equal(action(F.COVER_ROLL),26)
    assert.equal(unit(0,F.CELL),56)
    assert.equal(unit(0,F.CHARGES),9)
    assert.equal(unit(0,F.AP),1)
    assert.match($('latest').textContent,/Импульс.*Бросок 26.*Помеха/)
    click('latest')
    assert.match($('battleLog').innerHTML,/<details><summary>Импульс.*Бросок 26.*Расход заряда/)
    key('KeyJ')
    key('Escape')
    assert.equal(read(F.SELECTED),56)
    assert.equal(zoneCount(),0)
    const after=snapshot()
    hover(55)
    key('Enter')
    assert.deepEqual(snapshot(),after)
  }
  // An unrelated pointer gesture never mutates the selected route. Secondary
  // click cancels only when it was not a rotation.
  store.clear()
  const p=loadLegacy(w,h,true)
  const {F,game,$,key,read,snapshot,click,paint}=p
  const {tap,order,pointer,zoneCount}=controls(p)
  key('Digit0')
  assert.ok(zoneCount()>0)
  tap(44)
  const target=snapshot(),e=pointer(44,2)
  $('scene').onpointerdown(e)
  $('scene').onpointermove({...e,clientX:e.clientX+45})
  $('scene').onpointermove(e)
  $('scene').onpointerup(e)
  paint()
  assert.deepEqual(snapshot(),target)
  assert.equal($('move').disabled,false)
  tap(44,2)
  assert.equal(read(F.SELECTED),54)
  assert.equal(zoneCount(),0)
  order(2)
  click('cancelOrder')
  assert.equal(zoneCount(),0)
  tap(44)
  click('cancelOrder')
  key('Enter')
  assert.equal(game.readGame(F.UNIT,0,F.CELL),54)
  // Genuine miss, not an invalid click or a cover diversion without a hit roll.
  store.set('astera.training',JSON.parse(gunzipSync(file('tests/core/v6.json.gz')))['approach-42'])
  const v=loadLegacy(w,h,true)
  const c=controls(v)
  v.key('Digit2')
  c.tap(63)
  c.tap(63)
  assert.match(v.$('latest').textContent,/Бросок 67.*Промах/)
  assert.equal(c.action(F.HIT_ROLL),67)
  assert.equal(c.action(F.AIM_CELL),63)
  // Locked enemy selection through queue and unrevealed enemies on 29 x 21.
  store.clear()
  const wide=loadPage(w,h,true)
  const real=controls(wide)
  const initial=wide.snapshot()
  wide.key('Digit2')
  for(let i=0;i<wide.read(F.TILES);i++)
    if(!wide.game.readGame(F.TILE,i,F.VISIBLE))assert.equal(real.zone(i),0)
  const hidden=Array.from({length:wide.read(F.UNITS)-12},(_,i)=>i+12).find(i=>real.unit(i,F.CELL)<0)
  wide.$('queue').onclick({target:{closest:()=>({dataset:{unit:hidden}})}})
  assert.deepEqual(wide.snapshot(),initial)
  assert.doesNotMatch(wide.$('details').innerHTML,/Пират \d/)
  wide.key('KeyS')
  assert.doesNotMatch(wide.$('statusPanel').innerHTML,/Пират \d/)
}
console.log('Orders DOM: 612/1440 pointer paths, distinct hover, skills, odds, misses, fog, confirmation and cancellation OK')

// Earn enough ranks with ordinary exercises, then learn all seven active
// perks. The broadest strip, targeted perks and self-only confirmation
// use the same commands as the production browser.
store.clear()
const prep=loadLegacy(612,672,true)
const {game:g,F,read}=prep
assert.ok(g.startCrew(42,F.TRAINING))
for(let n=0;g.readGame(F.PERSON,4,F.PERK_POINTS)<7;n++){
  assert.ok(n<300)
  assert.ok(g.exercise())
}
for(const k of [F.PERK_REST,F.PERK_IGNITION,F.PERK_EXCHANGE,F.PERK_RALLY,F.PERK_PASSAGE,F.PERK_TAUNT,F.PERK_AEGIS])
  assert.ok(g.act(F.LEARN_PERK,4,k,0))
assert.ok(g.restartEncounter(42,F.REEF,0))
while(read(F.ACTIVE)!==4)assert.ok(g.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0))
const prepared=prep.snapshot().toString('base64')
for(const [w,h] of [[612,672],[1440,900]]){
  for(const [key,cell] of [[5,54],[6,55],[4,67],[7,67]]){
    store.clear()
    store.set('astera.training',prepared)
    const page=loadLegacy(w,h,true)
    const {order,zone,tap,unit,hover}=controls(page)
    assert.equal(page.$('orders').innerHTML.match(/data-order=/g).length,10)
    const before=page.snapshot()
    order(key)
    assert.deepEqual(page.snapshot(),before)
    if(cell!==67){
      assert.ok(zone(cell))
      assert.equal(page.$('move').disabled,true)
      tap(cell)
    }else tap(55)
    hover(57)
    assert.equal(page.$('move').textContent,'Применить')
    assert.equal(page.$('move').disabled,false)
    page.key('Enter')
    assert.equal(page.game.readGame(F.LOG,0,F.EVENT),F.ACTIVATED_PERK)
    assert.equal(unit(4,F.CELL),cell)
    if(key===4)assert.equal(unit(4,F.FIRST_NEXT),1)
    if(key===7)assert.equal(unit(4,F.ACTIVE_AEGIS),1)
    if(key===5)assert.equal(unit(0,F.CELL),67)
  }
}
console.log('Orders DOM: all seven learned actions, exchange, passage, priority and shielding OK')

// On round 2 the fifth pirate can respond to the challenge from three
// hexes. A failed preview, a save and the status panel all keep the order.
assert.ok(g.act(F.MOVE,4,82,0))
assert.ok(g.act(F.END_TURN,4,0,0))
while(read(F.ACTIVE)!==4)assert.ok(g.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0))
const challenge=prep.snapshot().toString('base64')
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  store.set('astera.training',challenge)
  const p=loadLegacy(w,h,true)
  const {tap,unit,zone}=controls(p)
  const prior=p.snapshot()
  p.key('Digit9')
  assert.match(p.$('details').innerHTML,/Вызов.*Выберите противника/)
  assert.equal(zone(85),1)
  assert.equal(zone(82),0)
  assert.deepEqual(p.snapshot(),prior)
  const ap=unit(4,F.AP),tired=unit(4,F.FATIGUE)
  tap(85)
  assert.match(p.$('details').innerHTML,/Вызов.*3 \/ 3/)
  p.key('Enter')
  assert.equal(unit(4,F.AP),ap-4)
  assert.equal(unit(4,F.FATIGUE),tired+15)
  assert.equal(unit(16,F.TAUNT_SOURCE),4)
  assert.match(p.$('details').innerHTML,/Вызов.*Пират 05/)
  p.key('KeyJ')
  assert.match(p.$('battleLog').innerHTML,/Вызов → Пират 05.*4 ОД.*15 уст./)
  p.key('KeyJ')
  p.key('Digit9')
  tap(85)
  assert.match(p.$('route').innerHTML,/Уже вызван/)
  assert.ok(p.$('move').disabled)
  p.key('KeyS')
  assert.match(p.$('statusPanel').innerHTML,/Цель на ближайший ход/)
  const after=p.snapshot()
  assert.ok(p.game.restore(after.length))
  assert.equal(unit(16,F.TAUNT_SOURCE),4)
  assert.deepEqual(p.snapshot(),after)
}
console.log('Challenge: action 9, range, status, rejection, journal and saved target OK')

assert.ok(g.restartEncounter(43,F.REEF,0))
for(let n=0;read(F.ACTIVE)!==4||read(F.ROUND)!==3;n++){
  assert.ok(n<300)
  assert.ok(g.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0))
}
const rally=prep.snapshot().toString('base64')
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  store.set('astera.training',rally)
  const p=loadLegacy(w,h,true)
  const {unit,zone}=controls(p)
  const prior=p.snapshot()
  p.key('Digit8')
  assert.equal(unit(5,F.RALLY_CHANCE),34)
  assert.equal(zone(unit(5,F.CELL)),1)
  assert.match(p.$('details').innerHTML,/Сплочение.*34%/)
  assert.deepEqual(p.snapshot(),prior)
  p.key('Enter')
  assert.equal(p.game.readGame(F.CHECK,0,F.CAUSE),F.RALLIED)
  assert.equal(p.game.readGame(F.CHECK,0,F.CHANCE),34)
  assert.equal(unit(5,F.RALLIED_THIS_ROUND),1)
  assert.equal(unit(5,F.RALLY_CHANCE),-1)
  const after=p.snapshot()
  assert.ok(p.game.restore(after.length))
  assert.deepEqual(p.snapshot(),after)
}
console.log('Rally: eligible allies, displayed odds, spent round and check restored OK')
