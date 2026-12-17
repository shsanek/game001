import {loadLegacy,loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Compare the exact frame sent to the GPU to an explicit sample at the
// same time. This also catches playback accidentally entering a save.
const vertices=(game,n)=>Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),n*16))
const projection=game=>Array.from(new Float32Array(game.memory.buffer,game.worldView(),8))
for(const [w,h] of [[612,672],[1440,900]]){
  for(const quiet of [false,true]){
    store.clear()
    const p=loadPage(w,h,quiet)
    const {advance,game,F,read,paint,click,key,view,snapshot,lastDrawn}=p
    click('training')
    key('KeyM')
    click('beginMap')
    const start=snapshot()
    const landing=()=>Math.abs(projection(game)[4]-view()[2])>.01
    advance(8)
    assert.equal(landing(),!quiet)
    assert.deepEqual(start,snapshot())
    click('resume')
    click('training')
    assert.ok(!landing())
    assert.deepEqual(start,snapshot())
    key('KeyM')
    p.$('beltSites').children[0].onclick()
    click('beginMap')
    assert.equal(landing(),!quiet)
    assert.equal(read(F.SITE),F.ASTEROID)
    key('KeyF')
    paint()
    assert.ok(!landing())
    const from=game.readGame(F.UNIT,0,F.CELL)
    const dest=game.neighbor(from,0)
    p.pick(dest)
    key('Enter')
    assert.equal(game.readGame(F.UNIT,0,F.CELL),dest)
    const after=snapshot()
    advance(1)
    const sample=vertices(game,lastDrawn()),t=projection(game)[6]
    const settled=vertices(game,game.draw(...view(),t,-1,0,0,0,-1))
    assert.equal(sample.equals(settled),quiet)
    assert.deepEqual(after,snapshot())
    const next=game.readGame(F.QUEUE,1,F.ACTOR)
    assert.ok(next>=0&&next!==read(F.ACTIVE))
    key('Space')
    assert.equal(read(F.ACTIVE),next)
    assert.ok(game.readGame(F.UNIT,0,F.CELL)===dest)

    store.clear()
    const a=loadLegacy(w,h,quiet)
    a.click('training')
    a.pick(56)
    a.key('Enter')
    a.pick(62)
    a.key('Enter')
    const shot=a.snapshot(),g=a.game
    assert.equal(g.readGame(F.ACTION,0,F.VICTIM),-1)
    a.advance(4)
    const mesh=vertices(g,a.lastDrawn()),time=projection(g)[6]
    assert.equal(mesh.equals(vertices(g,g.draw(...a.view(),time,-1,0,0,0,-1))),quiet)
    assert.deepEqual(shot,a.snapshot())
    a.click('resume')
    a.click('training')
    assert.deepEqual(shot,a.snapshot())
    assert.deepEqual(vertices(g,a.lastDrawn()),vertices(g,g.draw(...a.view(),0,-1,0,0,0,-1)))
  }
}

const {game:g,F,snapshot,read}=loadPage()
let peak=0,frames=0
function draw(view,entry=0,age=-1){
  const n=g.draw(...view,1.8,-1,0,0,entry,age)
  assert.ok(n>0&&n<319990&&n%3===0&&g.opaqueCount()<n)
  peak=Math.max(peak,n)
  frames++
  return n
}
for(const size of [[612,672],[1440,900],[3840,2160]]){
  for(const [site,id] of [[F.SURFACE,0],[F.SURFACE,1],[F.SURFACE,3],[F.ASTEROID,4],[F.ASTEROID,5],[F.ASTEROID,6],[F.ASTEROID,7],[F.DECK,1]]){
    for(const start of [g.startBattle,g.startEncounter]){
      assert.ok(start(42,site,id))
      const before=snapshot()
      for(let j=0;j<12;j++){
        const view=[...size,-11,-1,[18,33,76,76.1,130][j%5],.26*j]
        draw(view,.04+.228*j)
      }
      assert.deepEqual(snapshot(),before)
    }
  }
}
// Run the AI from the actual board. An unseen actor's route must never
// appear, and scrubbing a visible attack must reproduce the same mesh.
assert.ok(g.startBattle(42,F.SURFACE,0))
let hidden=0,visible=0
for(let turn=0;turn<84;turn++){
  const actor=read(F.ACTIVE)
  const wasHidden=g.readGame(F.UNIT,actor,F.CELL)<0
  assert.ok(g.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor,0,0))
  const view=[612,672,-6,-2,32,.19]
  const before=snapshot()
  if(g.readGame(F.ACTION,0,F.SEQUENCE)===read(F.REVISION)){
    const current=vertices(g,draw(view,0,.47))
    draw(view,0,.725)
    assert.deepEqual(current,vertices(g,draw(view,0,.47)))
    if(!wasHidden)visible++
  }else if(wasHidden){
    const idle=vertices(g,draw(view))
    assert.deepEqual(idle,vertices(g,draw(view,0,.2)))
    hidden++
  }
  assert.deepEqual(before,snapshot())
}
assert.ok(hidden&&visible)
console.log('Motion: skips, save purity, reduced motion, command replay,',hidden,'hidden turns,',visible,'visible actions,',frames,'samples, peak',peak)
