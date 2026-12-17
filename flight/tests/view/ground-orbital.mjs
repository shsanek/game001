import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hireCandidate} from './hire-helpers.mjs'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
// The original itinerary uses the saved 20-seat company and legacy economy.
const oldStart=JSON.parse(gunzipSync(readFileSync('tests/core/start17-legacy.json.gz'))).start0
// Accept an orbital bounty, defeat the pack with the same local id,
// reload its unfinished encounter and collect the bounty back on land.
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  store.set('astera.stellar',oldStart)
  let page=loadPage(w,h,true)
  const {F}=page
  const job=(key,id=-1)=>page.game.readGame(F.JOB,id,key)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  function action(label){
    const button=nodes(page.$('portJobs')).find(e=>e.onclick&&e.innerHTML?.includes(label))
    assert.ok(button,'no button: '+label)
    button.onclick()
    page.paint()
  }
  page.key('Digit1');page.advance(64);page.click('dock');page.click('portOrders')
  action('Перехват');action('Принять');page.click('portBack');page.click('portHire')
  for(let i=0;i<3;i++)hireCandidate(page.$,i)
  page.click('leavePort');page.click('descend')
  assert.equal(page.read(F.GROUND_PLANET),0)
  assert.equal(page.game.act(F.PURSUE,0,0,0),1)
  page.key('Space');page.advance(80)
  assert.ok(page.$('boardingNotice').open)
  assert.ok(page.$('boardingOrigin').textContent.includes('Искролап'))
  const time=page.read(F.WORLD_TICKS)
  page.click('boardingStart');page.click('skipLanding')
  page.autoplay();page.advance(3)
  const snap=page.snapshot()
  const resume=loadPage(w,h,true,'',true)
  assert.equal(resume.read(F.GROUND_PLANET),0)
  assert.match(resume.$('titleVoyage').textContent,/Бой/)
  resume.click('titleContinue')
  assert.equal(resume.read(F.SCENARIO),F.TACTICAL)
  assert.ok(resume.snapshot().equals(snap))
  resume.click('resume')
  assert.ok(!resume.$('ongoing').hidden)
  resume.click('ongoing');resume.advance(2)
  assert.ok(resume.snapshot().equals(snap))
  page=resume
  page.click('voyageAuto');page.click('confirmRetreat')
  assert.equal(page.read(F.OUTCOME),F.VICTORY)
  page.click('backToMap')
  assert.equal(page.read(F.WORLD_TICKS),time)
  assert.equal(page.read(F.MEDICINE),21)
  assert.equal(job(F.JOB_RETURNING),0)
  assert.match(page.$('jobDestination').textContent,/К столице/)
  page.click('jobRoute');page.advance(120)
  assert.match(page.$('jobDestination').textContent,/На орбиту/)
  page.click('jobRoute');page.advance(180)
  assert.equal(page.read(F.GROUND_PLANET),-1)
  assert.match(page.$('pirateName').textContent,/Цель заказа/)
  page.click('jobRoute');page.advance(40)
  assert.ok(page.$('boardingNotice').open)
  assert.match(page.$('boardingOrigin').textContent,/Цель заказа/)
  page.click('boardingStart');page.click('voyageAuto');page.click('confirmRetreat')
  assert.equal(page.read(F.OUTCOME),F.VICTORY)
  page.click('backToMap');page.click('jobRoute')
  page.advance(240);page.click('descend')
  assert.equal(page.read(F.GROUND_PLANET),0)
  assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
  page.click('jobRoute');action('Сдать за 331')
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(page.read(F.CREDITS),2228)
  assert.ok(loadPage(w,h).snapshot().equals(page.snapshot()))

  // Take a local parcel through another system. Each leg of the return
  // route must resolve the town UID to the right star, planet and port.
  store.clear()
  store.set('astera.stellar',oldStart)
  page=loadPage(w,h,true)
  const {key,advance,read,$,click}=page
  key('Digit1');advance(64);click('descend')
  key('Digit2');advance(90)
  assert.equal(read(F.DOCKED),1)
  click('dock');click('portOrders')
  action('Доставить');action('Принять')
  click('leavePort');click('ascend');advance(180);assert.equal(read(F.DOCKED),0);click('ascend')
  assert.equal(read(F.DOCKED),0)
  click('flightRate');click('flightRate');key('KeyG');key('Digit2');key('Enter')
  advance(280)
  assert.equal(read(F.SYSTEM_ID),1)
  assert.equal(job(F.JOB_GOAL)&255,64)
  key('KeyJ')
  assert.match($('records').innerHTML,/Тропа/)
  key('Escape')
  const leg=()=>{
    assert.ok(!$('jobRoute').hidden)
    click('jobRoute')
    advance(280)
  }
  leg();assert.equal(read(F.SYSTEM_ID),0)
  leg();assert.equal(read(F.DOCKED),0)
  leg();assert.equal(read(F.GROUND_PLANET),0)
  assert.equal(read(F.DOCKED),4)
  assert.equal(job(F.JOB_ACTION),F.JOB_CLAIM)
  assert.equal(job(F.JOB_DUE),142);click('jobRoute');action('Сдать за 142')
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(read(F.CREDITS),2229)
}
console.log('Mixed route: saved surface battle, orbital bounty, capital and interstellar return to a town on both sizes OK')
