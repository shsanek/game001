import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Use the packed journal, real steering, queue and keyboard. The offscreen
// WebKit companion checks the same controls under actual layout and focus.
for(const [width,height,seed,id,wild] of [[612,672,1,7,false],[1440,900,4,9,false],[612,672,4,7,true]]){
  store.clear()
  const page=loadPage(width,height,true,'',true,()=>seed)
  const {game,F,$,read,key,advance,autoplay,click,snapshot}=page
  const get=(id,k)=>game.readGame(F.FLEET,id,k)
  click('titleNew');click('originSettlers');click('startWorld')
  assert.equal(read(F.WORLD_SEED),seed)
  if(wild){
    click('firstPort')
    for(let i=0;i<120&&read(F.DOCKED)!==0;++i)advance(1)
    click('descend')
  }
  key('KeyJ')
  assert.match($('records').innerHTML,wild?/Большие стаи/:/Маяки пиратских баз/)
  assert.match($('records').innerHTML,/опыта до дележа/)
  assert.ok($('records').innerHTML.includes('data-band="'+id+'"'))
  const xp=get(id,F.FLEET_REWARD)
  $('records').events.click({target:{closest:()=>({dataset:{band:String(id)}})}})
  for(let n=0;n<750&&!$('boardingNotice').open;++n){
    if(!wild&&!$('pirateContact').hidden&&!$('pirateTrack').hidden)click('pirateTrack')
    advance(1)
  }
  assert.ok($('boardingNotice').open)
  assert.equal(get(-1,F.FLEET_PENDING),id)
  assert.ok($('boardingBounty').textContent.includes(String(xp)))
  assert.equal($('boardingEnemies').textContent,seed===1?'8':'12')
  click('boardingStart')
  advance(1)
  assert.equal(read(F.UNITS),24)
  for(let i=0;i<70&&!read(F.OUTCOME);++i){
    autoplay()
    if(read(F.ROUND)>=4)break
    click('endTurn')
    advance(2)
  }
  assert.equal(read(F.ROUND),4)
  const enemy=wild?20:13
  $('queue').onclick({target:{closest:()=>({dataset:{unit:enemy}})}})
  assert.equal(read(F.SELECTED),game.readGame(F.UNIT,enemy,F.CELL))
  const selected=snapshot()
  key('KeyS')
  const profile=$('statusPanel').innerHTML
  assert.match(profile,/Поведение/)
  assert.match(profile,/Опыт до дележа/)
  assert.match(profile,wild?/Светоч.*Солнечная искра/:/В сумке.*Шлем и костюм/)
  assert.deepEqual(snapshot(),selected)
  const next=loadPage(width,height,true)
  assert.deepEqual(next.snapshot(),selected)
  next.key('KeyS')
  assert.equal(next.$('statusPanel').innerHTML,profile)
}
console.log('Foes 17 UI: three routes, encounters, profiles, second rank and reload OK')
