import {loadPage,store} from './packed.mjs'
import {hireElements} from './hire-helpers.mjs'
import assert from 'node:assert/strict'

for(const size of [[612,672],[1241,761],[1440,900]]){
  store.clear()
  const {click,$,advance,read,F,game,snapshot}=loadPage(...size,false,'',true)
  click('titleNew')
  for(const [id,n,wallet,pay] of [['Couriers',2,700,17],['Settlers',12,900,95],['Founders',3,800,45]]){
    click('origin'+id)
    assert.equal($('originPeople').children.length,n)
    assert.ok($('originStock').innerHTML.includes(wallet+' кр.'))
    assert.ok($('originCost').textContent.includes(pay+' кр.'))
    assert.equal(store.size,0)
  }
  for(const [id,wallet] of [['founderSize',800],['courierSize',700],['settlerSize',900]]){
    assert.ok($(id).textContent.includes(wallet+' кр.'))
  }
  const members=$('originPeople').children.map(row=>row.title)
  click('startWorld')
  assert.equal(read(F.CREDITS),800)
  members.forEach((text,i)=>{
    const protection=slot=>game.personItem(i,slot,F.CONDITION)
    assert.ok(text.includes('Голова '+protection(F.HELMET)+' · Корпус '+protection(F.SUIT)))
  })
  click('firstPort');advance(64);click('dock')
  assert.equal(read(F.CREDITS),755)
  const before=snapshot()
  click('portShip')
  click('shipYardTab');click('yardArgos')
  assert.match($('yardTerms').innerHTML,/Доплата.*2300 кр.*1300 кр/)
  assert.match($('yardNotice').textContent,/Не хватает 1545 кр/)
  assert.ok($('yardReview').disabled)
  click('yardReview')
  assert.ok(!$('yardConfirm').open)
  click('shipHullTab');click('hullQuarters')
  assert.ok($('hullInstall').disabled)
  assert.match($('hullBalance').textContent,/Не хватает 645 кр/)
  click('hullInstall')
  assert.deepEqual(snapshot(),before)
  click('shipClose')
  if(!$('portPanel').open)click('dock')
  click('portHire')
  const fields=()=>hireElements($)
  const kit=fields().find('candidateKit').children
  assert.match(kit[F.BACKUP].title,/Пусто/)
  assert.match(kit[F.HELMET].title,/Капюшон Р-1Ш · 20/)
  assert.match(kit[F.SUIT].title,/Костюм Р-1К · 10/)
  fields().inspect.onclick();fields().hire.onclick()
  assert.equal(read(F.CREDITS),360)
  fields().rows[1].onclick()
  assert.match($('portNotice').textContent,/Не хватит|не хватит/)
  assert.ok(!fields().hire.disabled)
  const shortfall=read(F.DAILY_PAY)+game.readGame(F.APPLICANT,1,F.WAGE)-(read(F.CREDITS)-game.readGame(F.APPLICANT,1,F.BUY_PRICE))
  assert.ok($('portNotice').textContent.includes(shortfall+' кр.'))
  fields().hire.onclick()
  assert.equal(read(F.CREDITS),15)
  fields().rows[2].onclick()
  assert.ok(fields().hire.disabled&&fields().inspect.disabled)
  assert.deepEqual(loadPage(...size).snapshot(),snapshot())
}
console.log('Start17 UI: actual funds, outfit, yard, quarters, payroll warning, recruitment and reload at 3 sizes')
