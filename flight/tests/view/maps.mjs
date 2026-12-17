import assert from 'node:assert/strict'
import {loadLegacy as loadPage,store} from './packed.mjs'
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const page=loadPage(w,h)
  const {F,$,read,key,pick,click,snapshot,game}=page
  game.act(F.COURSE,-32000,49000,0)
  page.advance(6)
  const voyage=snapshot()
  click('training')
  assert.equal(read(F.SITE),F.REEF)
  const reef=snapshot()
  assert.equal($('landSites').children.length,6)
  assert.equal($('shipSites').children.length,6)
  assert.equal($('beltSites').children.length,4)
  key('KeyM')
  assert.equal($('mapPicker').open,true)
  $('landSites').children[0].onclick()
  key('Space')
  click('cancelMap')
  assert.deepEqual(snapshot(),reef)
  const cases=[
    ['landSites',0,F.SURFACE,0,'Планета Альта','Грунт'],
    ['landSites',2,F.SURFACE,3,'Планета Мира','Грунт'],
    ['beltSites',0,F.ASTEROID,4,'Пояс «Излом»','Реголит'],
    ['beltSites',1,F.ASTEROID,5,'Пояс «Венец»','Реголит'],
    ['beltSites',2,F.ASTEROID,6,'Пояс «Гребень»','Реголит'],
    ['beltSites',3,F.ASTEROID,7,'Пояс «Порог»','Реголит'],
    ['shipSites',0,F.DECK,0,'Борт «Стриж»','Палуба'],
    ['shipSites',1,F.DECK,1,'Борт «Волна»','Палуба'],
    ['dockSite',0,F.REEF,0,'Причал «Риф»','Палуба']
  ]
  for(const [tab,index,site,id,title,floor] of cases){
    click('chooseMap')
    const entry=$(tab).children[index]
    entry.onclick()
    assert.equal(entry['aria-pressed'],'true')
    click('beginMap')
    assert.equal($('mapPicker').open,false)
    assert.equal(read(F.SITE),site)
    assert.equal(read(F.LOCATION),id)
    assert.equal($('mapName').textContent,title)
    assert.equal($('object').textContent,floor)
    assert.equal(read(F.REVISION),0)
    assert.equal(read(F.UNITS),18)
    const start=snapshot()
    if(site===F.REEF)assert.deepEqual(start,reef)
    click('equipment')
    click('equipModule')
    assert.ok(read(F.REVISION)>0)
    const dest=game.neighbor(read(F.SELECTED),0)
    pick(dest)
    key('Enter')
    assert.equal(game.readGame(F.UNIT,0,F.CELL),dest)
    const moved=snapshot()
    click('resume')
    assert.deepEqual(snapshot(),voyage)
    click('training')
    assert.deepEqual(snapshot(),moved)
    assert.equal($('mapName').textContent,title)
    click('restart')
    click('restart')
    assert.deepEqual(snapshot(),start)
    key('Space')
    key('Space')
    assert.equal(read(F.AUTOMATIC),1)
    const before=snapshot()
    key('KeyM')
    page.advance(40)
    assert.deepEqual(snapshot(),before)
    click('cancelMap')
  }
}
console.log('Map UI: 612 and 1440px, site picker, keyboard, frozen AI, equipment, movement, restart and voyage resume OK')
