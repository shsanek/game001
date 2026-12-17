import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
import {renderFrame} from './render-frame.mjs'
function start(seed,w,h){
  store.clear()
  const page=loadPage(w,h)
  const {game,F,$,read,key,advance,click,snapshot}=page
  click('newChart')
  $('worldSeed').value=String(seed)
  click('startWorld')
  assert.equal(read(F.WORLD_SEED),seed)
  function frame(name,view){
    if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
    const before=snapshot()
    page.paint()
    const count=view?game.draw(...view,read(F.WORLD_TICKS)/60,-1,0,0):page.lastDrawn()
    renderFrame(game,count,w,h,'stellar-'+name)
    assert.deepEqual(snapshot(),before)
    console.log('stellar-'+name,count,'vertices ·',read(F.SYSTEM_ID),$('place').textContent,'type',game.readGame(F.SYSTEM,read(F.SYSTEM_ID),F.STAR_TYPE))
  }
  function visit(index,shot){
    key('KeyG')
    key('Digit'+(index+1))
    click('transfer')
    assert.equal(read(F.DESTINATION),index)
    const rate=game.readGame(F.FORECAST,-1,F.CLOCK_RATE)
    const half=Math.ceil(read(F.TRANSIT_TOTAL)/(12*rate))
    advance(half)
    assert.equal(read(F.DESTINATION),index)
    if(shot)frame(shot)
    advance(half+2)
    assert.equal(read(F.SYSTEM_ID),index)
  }
  const zoom=(i,factor)=>[w,h,game.readGame(F.TILE,i,F.X),game.readGame(F.TILE,i,F.Z),factor,0]
  return {frame,key,visit,zoom}
}
const small=start(42,612,672)
small.frame('small')
small.key('KeyM')
small.frame('overview-small')
small.visit(1,'flight-small')
small.frame('arrival')
const wide=start(42,1440,900)
wide.frame('home')
wide.frame('ocean',wide.zoom(0,79))
wide.frame('rings',wide.zoom(1,63))
wide.key('KeyM')
wide.frame('system')
wide.key('KeyG')
wide.frame('atlas')
wide.key('KeyG')
wide.visit(2,'flight')
wide.frame('outer')
wide.visit(3)
wide.frame('giant')
