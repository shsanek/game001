import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
function world(page,seed){
  page.click('newChart')
  page.$('worldSeed').value=String(seed)
  page.click('startWorld')
  page.paint()
  assert.equal(page.read(page.F.WORLD_SEED),seed)
}
function journal(page,chart){
  page.key('KeyJ')
  page.$('records').events.click({target:{closest(){return {dataset:{chart}}}}})
}
for(const size of [[612,672],[1440,900]]){
  store.clear()
  const page=loadPage(...size)
  const {game,F,$,read,key,advance,click,snapshot}=page
  const ship=k=>game.readGame(F.SHIP,0,k)
  assert.equal(read(F.SYSTEMS),7)
  const first=snapshot()
  assert.deepEqual(loadPage(...size).snapshot(),first)
  world(page,42)
  const layout=$('marks').children.slice(0,9).map(s=>s.innerHTML)
  assert.equal(new Set(layout).size,9)
  const base=snapshot()
  world(page,0xffffffff)
  assert.notDeepEqual(snapshot(),base)
  world(page,42)
  assert.deepEqual(snapshot(),base)
  const [w,h]=size
  const pointer={button:0,pointerId:1,isPrimary:true,clientX:w*.55,clientY:h*.7}
  $('scene').onpointerdown(pointer)
  $('scene').onpointerup(pointer)
  advance(7)
  assert.equal(ship(F.GOAL_ID),-1)
  assert.ok(ship(F.SHIP_X)>0)
  assert.equal(ship(F.UNDERWAY),1)
  key('Home')
  key('KeyG')
  const hold=snapshot()
  advance(12)
  assert.deepEqual(snapshot(),hold)
  assert.equal($('stars').hidden,false)
  assert.equal($('marks').hidden,true)
  key('Escape')
  advance(3)
  assert.ok(read(F.WORLD_TICKS)>30)
  world(page,42)
  key('KeyM')
  page.paint()
  assert.ok($('marks').children.slice(0,9).filter(e=>!e.hidden).length>=8)
  click('atlas')
  page.paint()
  const stars=$('stars').children
  assert.equal(stars.length,7)
  for(const s of stars){
    const x=parseFloat(s.style.left),y=parseFloat(s.style.top)
    assert.ok(x>=57&&x<=w-57&&y>=85&&y<=h-130)
  }
  stars[1].onclick()
  assert.equal($('transfer').hidden,false)
  assert.match($('status').textContent,/9 портов/)
  click('transfer')
  advance(23)
  assert.equal(read(F.TRANSIT_TOTAL),367)
  assert.ok(read(F.TRANSIT_TICKS)>100)
  key('Space')
  const paused=snapshot()
  advance(20)
  assert.deepEqual(snapshot(),paused)
  assert.deepEqual(loadPage(...size).snapshot(),paused)
  journal(page,'save')
  key('Escape')
  key('Space')
  advance(5)
  journal(page,'load')
  assert.deepEqual(snapshot(),paused)
  assert.equal($('stars').hidden,false)
  key('Space')
  advance(90)
  assert.equal(read(F.SYSTEM_ID),1)
  assert.equal($('stars').hidden,true)
  assert.equal(ship(F.PAUSED),1)
  assert.equal(read(F.WORLD_TICKS),367)
  assert.notDeepEqual($('marks').children.slice(0,9).map(s=>s.innerHTML),layout)
  key('Digit2')
  advance(60)
  assert.equal($('pirateContact').hidden,false)
  key('Space')
  advance(60)
  assert.equal(read(F.WORLD_TICKS),692)
  assert.ok($('boardingNotice').open)
  click('boardingStart')
  const resumed=loadPage(...size)
  resumed.click('ongoing')
  assert.equal(resumed.read(F.SITE),F.SURFACE)
  resumed.click('voyageAuto')
  resumed.click('confirmRetreat')
  assert.equal(resumed.read(F.OUTCOME),F.VICTORY)
  resumed.click('backToMap')
  resumed.click('dock')
  assert.equal(resumed.read(F.PORT_OPEN),1)
  assert.ok(resumed.$('portRoutes').children.length)
  resumed.click('leavePort')
  resumed.key('KeyG')
  resumed.key('Digit1')
  resumed.key('Enter')
  resumed.advance(100)
  assert.equal(resumed.read(F.SYSTEM_ID),0)
  assert.deepEqual(resumed.$('marks').children.slice(0,9).map(s=>s.innerHTML),layout)
}
console.log('STELLAR UI: two sizes, three seeds, free course, transfers, holds, save slots, encounter, return, dock OK')
const {game,F}=loadPage()
let max=0,frames=0
for(let seed=0;seed<12;seed++){
  game.start(seed,F.GALAXY)
  for(let id=0;id<7;id++){
    if(id){
      assert.ok(game.act(F.TRANSFER,id,0,0))
      game.act(F.PAUSE_FLIGHT,0,0,0)
      game.act(F.ADVANCE,3600,0,0)
    }
    for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
      for(const zoom of [1.5,4,8,26,121]){
        const count=game.draw(w,h,0,0,zoom,id*.96+seed,.4,0,0,0)
        assert.ok(count%3===0 && count>0 && count<319990)
        max=Math.max(count,max)
        frames++
      }
    }
  }
}
console.log('STELLAR mesh:',frames,'frames, peak',max,'vertices')
