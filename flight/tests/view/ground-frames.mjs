import {loadPage,store} from './packed.mjs'
import {dock31} from './dock31.mjs'
import {renderFrame} from './render-frame.mjs'
import assert from 'node:assert/strict'

// Packaged game, real campaign input, current projection and world shader.
// Begin in orbit. Defeat any patrol that would interrupt the landing.
function surface(id,w,h,seed=42){
  store.clear()
  const page=loadPage(w,h)
  const {game,F,$,read,key,advance,click,snapshot}=page
  if(seed!==42){
    click('newChart')
    $('worldSeed').value=String(seed)
    click('startWorld')
  }
  key('Digit'+(id+1))
  for(let i=0;i<8&&!read(F.CAN_DESCEND);i++){
    game.act(F.PAUSE_FLIGHT,0,0,0)
    game.act(F.ADVANCE,3000,0,0)
    if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
      dock31(game,F)
      assert.ok(game.voyageAuto())
      assert.ok(game.act(F.RETURN_CREW,0,0,0))
    }
  }
  page.paint()
  assert.equal($('descend').hidden,false)
  click('descend')
  assert.equal(read(F.GROUND_PLANET),id)
  function frame(name){
    if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
    const before=snapshot()
    page.paint()
    const n=page.lastDrawn()
    renderFrame(game,n,w,h,'sphere-'+name)
    assert.deepEqual(snapshot(),before)
    console.log('sphere-'+name,n,'vertices ·',read(F.GROUND_KIND),$('place').textContent)
  }
  return {frame,key,advance}
}
const p=surface(0,1440,900)
p.frame('ocean')
p.key('Home');p.advance(12);p.frame('capital')
p.key('Digit2');p.advance(5);p.frame('flying')
p.advance(65);p.frame('town')
p.key('KeyM');p.advance(12);p.frame('south')
const small=surface(0,612,672)
small.frame('map-small')
small.key('Home');small.advance(12);small.frame('capital-small')
for(const [id,title,seed] of [[1,'copper'],[3,'basalt',1],[4,'ice'],[7,'moon'],[5,'desert']]){
  const other=surface(id,1024,720,seed)
  other.frame(title)
  other.key('Home');other.advance(12);other.frame(title+'-port')
}
