import {loadPage,store} from './packed.mjs'
import {renderFrame} from './render-frame.mjs'
import assert from 'node:assert/strict'
for(const [w,h,suffix] of [[1440,900,''],[612,672,'-small']]){
  for(const [id,title] of [[0,'priyut'],[2,'alkor']]){
    store.clear()
    const {game,F,key,advance,snapshot,read,$,click,paint}=loadPage(w,h)
    const scene=$('portView')
    Object.assign(scene,{clientWidth:w,clientHeight:h})
    assert.equal(game.drawPort(w,h),0)
    key('Digit'+(id+1));advance(45);click('dock')
    assert.equal(read(F.PORT_OPEN),1)
    assert.equal(read(F.DOCKED),id)
    const before=snapshot()
    const frame=scene.frame
    assert.equal(frame.w,w);assert.equal(frame.h,h)
    renderFrame(game,frame.n,w,h,'port-'+title+suffix)
    paint()
    assert.equal(scene.frame,frame)
    click('portShip');click('shipYardTab');click('yardSwift')
    click('yardReview');click('yardAccept');click('shipClose')
    assert.notEqual(scene.frame,frame)
    assert.equal(game.readGame(F.HULL,-1,F.HULL_ID),F.SWIFT)
    assert.notDeepEqual(snapshot(),before)
    const bought=snapshot()
    const count=game.drawPort(w,h)
    assert.equal(count,scene.frame.n)
    assert.deepEqual(snapshot(),bought)
    click('leavePort')
    assert.equal(game.drawPort(w,h),0)
  }
}
console.log('Port panorama: two locations, responsive framing, hull refresh and snapshot purity OK')
