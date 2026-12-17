import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hireCandidate} from './hire-helpers.mjs'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
// The original itinerary uses the saved 20-seat company and legacy economy.
const oldStart=JSON.parse(gunzipSync(readFileSync('tests/core/start17-legacy.json.gz'))).start0
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  store.set('astera.stellar',oldStart)
  const page=loadPage(w,h)
  const {game,F,$,read,key,advance,click}=page
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  const lookup=(className)=>nodes($('portJobs')).filter(e=>e.className===className)
  function action(label){
    const button=nodes($('portJobs')).find(e=>e.onclick&&e.innerHTML?.includes(label))
    assert.ok(button,'no button: '+label)
    button.onclick()
    page.paint()
  }
  assert.equal($('firstPort').hidden,true) // Resumed legacy campaign
  key('Digit1');advance(64);click('dock')
  assert.equal($('portNav').hidden,false)
  assert.equal($('portDesk').hidden,true)
  const calls=Array.from({length:F.STORY_COUNT},(_,i)=>game.readGame(F.STORY,i,F.STORY_OFFERED)).filter(v=>v===1).length
  assert.ok($('portOrders').innerHTML.endsWith('<span>Заказы</span><b>'+(3+calls)+'</b>'))
  click('portOrders')
  assert.equal(lookup('jobChoice').length,3+calls)
  assert.equal(lookup('jobSheet').length,0)
  action('Перехват')
  assert.match(lookup('jobHeading')[0].innerHTML,/«Ворон»/)
  assert.match(lookup('jobBody')[0].innerHTML,/Родос.*Приют/)
  const viewOnly=page.snapshot()
  action('Торг')
  assert.equal(lookup('jobHelp').length,1)
  const esc=()=>$('portPanel').oncancel({preventDefault(){}})
  esc()
  assert.equal(lookup('jobHelp').length,0)
  assert.equal(lookup('jobHeading').length,1)
  action('Отказаться');click('portBack')
  assert.deepEqual(page.snapshot(),viewOnly)
  esc();action('Доставить')
  assert.match(lookup('jobHeading')[0].innerHTML,/Доставить/)
  click('portBack');action('Забрать звёздный архив')
  assert.match(lookup('jobBody')[0].innerHTML,/карты/)
  click('portBack');action('Перехват')
  assert.match(lookup('jobPrice')[0].children.map(e=>e.innerHTML).join(' '),/110.*331.*441/)
  action('Принять')
  assert.equal(job(F.JOB_ID),1)
  assert.equal(read(F.REWARDS),110)
  action('Отменить заказ');esc()
  assert.equal(job(F.JOB_ID),1)
  click('portBack')
  assert.match($('portOrders').innerHTML,/Заказы.*Перехватить/)
  click('portHire')
  for(let i=0;i<3;i++)hireCandidate($,i)
  esc();click('portOrders')
  assert.equal(read(F.ROSTER_COUNT),6)
  assert.equal(read(F.CREDITS),2110)
  action('На карте')
  assert.equal(read(F.PORT_OPEN),0)
  assert.equal(game.readGame(F.SHIP,0,F.PAUSED),1)
  assert.equal($('jobRoute').hidden,false)
  assert.match($('jobDestination').textContent,/К базе.*Ворон/)
  key('KeyJ')
  assert.match($('records').innerHTML,/Перехватить «Ворон»/)
  $('records').events.click({target:{closest(){return {dataset:{chart:'jobRoute'}}}}})
  advance(180)
  assert.match($('pirateName').textContent,/Цель заказа/)
  assert.equal($('pirateTrack').hidden,true)
  assert.equal($('jobRoute').hidden,false)
  assert.match($('jobDestination').textContent,/Догнать/)
  const resumed=loadPage(w,h)
  assert.deepEqual(resumed.snapshot(),page.snapshot())
  click('jobRoute');advance(20)
  assert.ok($('boardingNotice').open)
  assert.match($('boardingOrigin').textContent,/Цель заказа/)
  click('boardingStart')
  assert.equal(read(F.TILES),1131)
  click('voyageAuto');click('confirmRetreat')
  assert.equal(read(F.OUTCOME),F.VICTORY)
  click('backToMap')
  assert.match($('jobDestination').textContent,/За оплатой.*Приют/)
  assert.equal(read(F.REWARDS),110)
  click('jobRoute')
  advance(240)
  assert.match($('jobDestination').textContent,/Сдать заказ/)
  click('jobRoute')
  action('Сдать за 331')
  assert.equal(job(F.JOB_ID),-1)
  assert.equal(read(F.CREDITS),2228)
  assert.equal($('jobRoute').hidden,true)
  assert.match(lookup('jobReceipt')[0].innerHTML,/оплачен/)
  click('portBack');esc();key('KeyJ')
  assert.match($('records').innerHTML,/Заказ оплачен.*331/)
  assert.deepEqual(loadPage(w,h).snapshot(),page.snapshot())
}
console.log('11A UI: offers, hire, target locator, journal, boarding, return, payment and restore passed at both sizes')

// No shortcuts. Change the payment breakdown, fly to a station, then
// test the two-step archive choice in another star system.
for(const size of [[612,672],[1440,900]])for(const archive of [false,true]){
  store.clear()
  store.set('astera.stellar',oldStart)
  const {game,F,$,read,advance,click,snapshot,key}=loadPage(...size)
  const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
  const rows=x=>[x,...x.children.flatMap(rows)]
  const action=t=>{
    assert.equal($('portJobs').hidden,false)
    const b=rows($('portJobs')).find(e=>e.onclick&&e.innerHTML.includes(t))
    assert.ok(b,'missing action '+t)
    b.onclick()
  }
  key('Digit1');advance(64);click('dock');click('portOrders')
  action(archive?'Забрать звёздный архив':'Доставить')
  if(!archive){
    action('Торг');action('Поднять плату')
    assert.equal(job(F.JOB_TALKS,F.JOB_DELIVERY),1)
    assert.equal(read(F.REWARDS),0)
  }
  action('Принять заказ')
  const fee=job(F.JOB_TOTAL)
  assert.equal(read(F.REWARDS),job(F.JOB_ADVANCE))
  click('flightRate');click('flightRate');action('Вылететь к цели')
  for(let i=0;i<1400&&job(F.JOB_ACTION)<=0;i++){
    advance(1)
    if($('boardingNotice').open){
      click('boardingStart')
      click('voyageAuto');click('confirmRetreat')
      assert.equal(read(F.OUTCOME),F.VICTORY)
      click('backToMap')
    }
    if(read(F.DESTINATION)<0&&game.readGame(F.SHIP,0,F.PAUSED)&&job(F.JOB_ACTION)<=0&&!$('jobRoute').hidden)
      click('jobRoute')
  }
  assert.equal(job(F.JOB_ACTION),archive?F.JOB_COLLECT:F.JOB_CLAIM)
  click('jobRoute')
  if(archive){
    assert.notEqual(read(F.SYSTEM_ID),0)
    const arrived=snapshot()
    action('Оставить в порту')
    click('portBack')
    assert.deepEqual(snapshot(),arrived)
    action('Забрать архив')
    assert.equal(job(F.JOB_RETURNING),1)
    assert.ok(job(F.JOB_ID)>0)
  }else{
    action('Сдать за')
    assert.equal(read(F.REWARDS),fee)
    assert.equal(job(F.JOB_ID),-1)
  }
}
console.log('Port services: negotiation, delivery, remote archive and backtracking passed at both sizes')
