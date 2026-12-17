import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {hireCandidate} from './hire-helpers.mjs'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
// The original itinerary uses the saved 20-seat company and legacy economy.
const oldStart=JSON.parse(gunzipSync(readFileSync('tests/core/start17-legacy.json.gz'))).start0
const nodes=parent=>[parent,...parent.children.flatMap(nodes)]

for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  store.set('astera.stellar',oldStart)
  const page=loadPage(w,h)
  const {game,F,$,read,key,advance,click,snapshot,view,paint}=page
  const get=(id,k)=>game.readGame(F.TOWN,id,k),ship=k=>game.readGame(F.SHIP,0,k)
  const group=(id,k)=>game.readGame(F.FLEET,id,k)
  const pointer=(x,y)=>({button:0,pointerId:1,isPrimary:true,clientX:x,clientY:y})
  function hit(...xy){
    const e=pointer(...xy)
    $('scene').onpointermove(e)
    $('scene').onpointerdown(e)
    $('scene').onpointerup(e)
    paint()
  }
  const uniforms=()=>new Float32Array(game.memory.buffer,game.worldView(),48)
  const dot=(a,b)=>a.reduce((v,k,i)=>v+k*b[i],0)
  function project(p,lift=0){
    const c=uniforms(),r=read(F.GROUND_LIMIT)+game.groundRay(...p,0)+lift
    const arm=p.map((v,i)=>v*r-c[12+i])
    const z=-c[15]/dot(arm,c.slice(24))
    return [w/2+z*dot(arm,c.slice(16)),h*(1-c[2])*.5-z*dot(arm,c.slice(20))]
  }
  const pos=()=>[F.SHIP_X,F.SHIP_Y,F.SHIP_Z].map(ship)
  const town=i=>[F.X,F.Y,F.Z].map(k=>get(i,k))
  function checkLabels(){
    const labels=[]
    for(const [id,b] of towns.entries()){
      const a=$('groundCompass').children[id]
      const vis=dot(town(id),uniforms().slice(12))>read(F.GROUND_LIMIT)
      if(!vis)assert.ok(b.hidden&&!a.hidden)
      assert.notEqual(a.hidden,b.hidden)
      const marker=b.hidden?a:b
      const x=parseFloat(marker.style.left),y=parseFloat(marker.style.top),r=b.hidden?25:38
      assert.ok(x>=r&&x<=w-r&&y>=120&&y<h-149)
      for(const [u,v,t] of labels)assert.ok(Math.abs(y-v)>30||Math.abs(x-u)>r+t)
      labels.push([x,y,r])
    }
  }
  function journal(chart){
    key('KeyJ')
    $('records').events.click({target:{closest(){return {dataset:{chart}}}}})
  }
  function arrive(id){
    for(let i=0;i<750&&read(F.DOCKED)!==id;i++){
      advance(1)
      if($('boardingNotice').open)click('boardingAvoid');else if(ship(F.PAUSED)&&ship(F.UNDERWAY))key('Space')
    }
    assert.equal(read(F.DOCKED),id)
    assert.equal(ship(F.PAUSED),1)
    assert.equal(get(id,F.VISITED),1)
    assert.match($('course').textContent,/В порту/)
    assert.equal($('dock').hidden,false)
    advance(9)
    const [u,v]=project(pos(),1.1)
    assert.ok(Math.hypot(u-w/2,v-h/2)<h*.12)
  }
  assert.equal($('descend').hidden,true)
  key('Digit1');advance(64)
  assert.equal($('descend').hidden,false)
  click('dock')
  assert.equal($('portName').textContent,'Приют')
  assert.equal(read(F.GROUND_PLANET),-1)
  click('leavePort')
  const anchor=[ship(F.SHIP_X),ship(F.SHIP_Z)]
  click('descend')
  assert.equal(read(F.GROUND_PLANET),0)
  assert.equal(read(F.TOWNS),6)
  assert.equal(read(F.DOCKED),0)
  assert.equal($('atlas').hidden,true)
  assert.equal($('ascend').hidden,false)
  assert.equal($('place').textContent,'Приют')
  const towns=$('towns').children
  assert.deepEqual(towns.map(b=>b.innerHTML.replace(/^.*?<\/i>(?:. )?/,'')),['Приют','Маяк','Заречье','Бастион','Тропа','Устье'])
  const start=snapshot()
  const overviewScale=view()[4]
  checkLabels()
  key('Home');advance(13)
  assert.ok(view()[4]>overviewScale*4)
  const startScale=view()[4]
  key('Equal');key('KeyE');advance(8)
  assert.ok(view()[4]>startScale&&view()[5]>.44)
  const drag=pointer(230,240)
  $('scene').onpointerdown(drag)
  $('scene').onpointermove(pointer(380,280))
  $('scene').onpointerup(pointer(380,280))
  assert.deepEqual(snapshot(),start)
  key('KeyM');advance(12)
  assert.ok(Math.abs(view()[4]-overviewScale)<.01)
  checkLabels()
  hit(3,3)
  assert.deepEqual(snapshot(),start)
  key('Home');advance(11);key('KeyM');advance(12)
  hit(...project([F.FLEET_X,F.FLEET_Y,F.FLEET_Z].map(k=>group(0,k)),.38))
  assert.equal(group(-1,F.FLEET_TRACK),0)
  advance(58)
  assert.ok($('boardingNotice').open)
  assert.equal($('boardingAvoid').hidden,false)
  click('boardingAvoid')
  assert.equal(group(-1,F.FLEET_PENDING),-1)
  key('KeyM');advance(12)
  const target=[w*.63,h*.44]
  hit(...target)
  assert.equal(ship(F.GOAL_ID),-1)
  const goal=[F.GOAL_X,F.GOAL_Y,F.GOAL_Z].map(ship)
  assert.ok(Math.abs(Math.hypot(...goal)-1)<1e-8)
  const projected=project(goal)
  assert.ok(Math.hypot(projected[0]-target[0],projected[1]-target[1])<2)
  advance(6);key('Space')
  const mid=snapshot()
  advance(8)
  assert.deepEqual(snapshot(),mid)
  assert.deepEqual(loadPage(w,h).snapshot(),mid)
  journal('save');key('Escape');key('KeyG');arrive(0);key('KeyG')
  assert.equal(read(F.GROUND_PLANET),-1)
  assert.equal($('towns').hidden,true)
  assert.deepEqual([ship(F.SHIP_X),ship(F.SHIP_Z)],anchor)
  journal('load');paint()
  assert.deepEqual(snapshot(),mid)
  assert.equal(read(F.GROUND_PLANET),0)
  key('KeyM');advance(12)
  // Dock by clicking a real city, then select a hidden city by bearing.
  hit(...project(town(0)))
  arrive(0)
  assert.ok(towns[2].hidden)
  $('groundCompass').children[2].onclick()
  arrive(2)
  key('KeyD')
  assert.equal($('portName').textContent,'Заречье')
  assert.equal($('portRoutes').children.length,5)
  click('portCourses')
  $('portRoutes').children[0].onclick()
  arrive(0)
  click('ascend')
  assert.equal(read(F.GROUND_PLANET),-1)
  assert.equal($('place').textContent,'Альма')
  assert.equal($('atlas').hidden,false)
  key('KeyL')
  assert.equal(read(F.GROUND_PLANET),0)
  assert.equal(get(2,F.VISITED),1)
  towns[1].onclick();arrive(1)
  key('KeyD')
  assert.equal($('portName').textContent,'Маяк')
  assert.match($('portType').textContent,/ПОСЕЛЕНИЕ/)
  click('portHire')
  hireCandidate($,0)
  assert.equal(read(F.ROSTER_COUNT),4)
  click('portBack');click('portMarket')
  const buy=nodes($('portContent')).find(el=>el.className==='shopList')
  const food=read(F.PROVISIONS)
  buy.children[F.FOOD_PACK].onclick()
  nodes($('portContent')).find(el=>el.className==='shopActions').children[0].onclick()
  assert.ok(read(F.PROVISIONS)>food)
  for(const service of ['portCargo','portAccount','portRest']){
    click('portBack');click(service)
    assert.equal($('portContent').hidden,false)
  }
  click('portBack');click('portCrew')
  assert.ok($('crewScreen').open)
  click('crewBack')
  click('portShip')
  assert.ok($('shipDesk').open)
  click('shipClose')
  assert.equal(read(F.PORT_OPEN),1)
  assert.equal($('portName').textContent,'Маяк')
  click('leavePort')
  key('KeyT');assert.equal(read(F.SCENARIO),F.TACTICAL);key('KeyT')
  assert.equal(read(F.GROUND_PLANET),0)
  assert.equal(read(F.DOCKED),1)
  key('Digit4');arrive(3)
  assert.deepEqual(loadPage(w,h).snapshot(),snapshot())
}
console.log('Ground UI: projection, pursuit, avoidance, controls, city buttons, services, save slots, drills and ascent OK')

for(const size of [[612,672],[1440,900]])for(const archive of [false,true]){
  store.clear()
  store.set('astera.stellar',oldStart)
  const page=loadPage(...size)
  const {F,game,$,read,key,advance,click,paint,snapshot}=page
  const job=k=>game.readGame(F.JOB,-1,k),ship=k=>game.readGame(F.SHIP,0,k)
  const action=label=>{
    const button=nodes($('portJobs')).find(el=>el.onclick&&el.innerHTML?.includes(label))
    assert.ok(button,'missing '+label)
    button.onclick();paint()
  }
  function fly(){
    for(let j=0;j<350&&!job(F.JOB_ACTION);j++){
      advance(1)
      if($('boardingNotice').open)click('boardingAvoid');else if(ship(F.PAUSED)&&ship(F.UNDERWAY))key('Space')
    }
    assert.ok(job(F.JOB_ACTION)>0)
    click('jobRoute')
  }
  key('Digit1');advance(64);click('descend')
  $('towns').children[1].onclick()
  advance(60);click('dock');click('portOrders')
  const list=nodes($('portJobs')).filter(el=>el.className==='jobChoice')
  assert.equal(list.filter(e=>e.getAttribute('data-job')!==undefined).length,2)
  assert.ok($('portOrders').innerHTML.includes('<b>'+list.length+'</b>'))
  action(archive?'Забрать звёздный архив':'Доставить')
  action('Принять заказ')
  const price=job(F.JOB_TOTAL)
  assert.equal(job(F.JOB_CLIENT),game.readGame(F.TOWN,1,F.UID))
  assert.equal(job(F.JOB_GOAL),game.readGame(F.TOWN,archive?0:4,F.UID))
  action('На карте')
  assert.match($('jobDestination').textContent,archive?/Приют/:/Тропа/)
  key('KeyJ')
  assert.match($('records').innerHTML,archive?/Забрать звёздный архив.*Приют/:/Доставить.*Тропа/)
  key('Escape')
  if(!archive){
    click('ascend');advance(180);assert.equal(read(F.DOCKED),0);click('ascend');paint()
    assert.match($('jobDestination').textContent,/Спуск.*Тропа/)
    assert.deepEqual(loadPage(...size).snapshot(),snapshot())
  }
  click('jobRoute');fly()
  if(archive){
    assert.equal($('portName').textContent,'Приют')
    action('Забрать архив')
    action('Вылететь к цели');fly()
  }
  assert.equal($('portName').textContent,archive?'Маяк':'Тропа')
  action('Сдать за')
  assert.equal(read(F.REWARDS),price)
  assert.equal(job(F.JOB_ID),-1)
  assert.deepEqual(loadPage(...size).snapshot(),snapshot())
}
console.log('Local jobs: delivery via orbit, archive collection and return to issuer at both sizes OK')
