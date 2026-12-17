import {readFileSync} from 'node:fs'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
import {renderFrame} from './render-frame.mjs'

store.clear()
const {game,F,snapshot}=loadPage()
const original=snapshot()
const streams=readFileSync('build/yard-view.txt','utf8').trim().split('\n')
assert.equal(streams.length,F.HULL_COUNT*32)
for(const record of streams){
  const [id,i,expected]=record.split(' ').map(Number)
  const count=game.drawYard(552,210,id,i*.25,(i%7+1)*Math.fround(.19))
  const mesh=new Uint8Array(game.memory.buffer,game.mesh(),count*16)
  const actual=mesh.reduce((hash,n)=>Math.imul(hash^n,16777619)>>>0,2166136261)
  assert.equal(actual,expected,'C++ vs Wasm, model '+id+', view '+i)
}
console.log('14B: '+streams.length+' C++ and Wasm inspection meshes identical')
const choices=['yardVesper','yardSwift','yardArgos']
for(const [id,name] of [[F.VESPER,'vesper'],[F.SWIFT,'swift'],[F.ARGOS,'argos']]){
  for(const [w,h,yaw,tilt,tag] of [[1114,552,.45,.48,''],[552,200,.45,.48,'-small'],[920,501,-.84,.36,'-stern']]){
    const count=game.drawYard(w,h,id,yaw,tilt)
    renderFrame(game,count,w,h,'yard-'+name+tag)
  }
  // Also inspect the new layout's hull preview and comparison windows.
  // The dialog chrome is HTML and isn't part of these GL captures.
  for(const [w,h,tilt,tag] of [[566,269,.46,'hull-small'],[1116,336,.46,'hull'],
    [568,340,.48,'yard-small'],[1118,440,.48,'yard']]){
    const count=game.drawYard(w,h,id,.45,tilt)
    const coords=new Float32Array(game.memory.buffer,game.mesh(),(game.opaqueCount()-6)*4)
    let left=1,right=-1,low=1,high=-1
    for(let i=0;i<coords.length;i+=4){
      left=Math.min(left,coords[i]);right=Math.max(right,coords[i])
      low=Math.min(low,coords[i+1]);high=Math.max(high,coords[i+1])
    }
    assert.ok(left>-.86&&right<.86&&low>-.86&&high<.86)
    assert.ok(Math.max((right-left)/2,(high-low)/2)>.78)
    if(id===F.VESPER&&tag.startsWith('hull')||id===F.ARGOS&&tag.startsWith('yard'))
      renderFrame(game,count,w,h,'shipux-'+tag)
  }
  store.clear()
  const page=loadPage()
  const {key,click,advance}=page,g=page.game
  key('Digit1');advance(45);key('KeyD')
  if(id!==F.VESPER){
    key('KeyB');click('shipYardTab');click(choices[id])
    click('yardReview');click('yardAccept');click('shipClose')
  }
  assert.equal(g.readGame(F.HULL,-1,F.HULL_ID),id)
  click('leavePort');key('Digit2');advance(14)
  assert.equal(g.readGame(F.SHIP,0,F.UNDERWAY),1)
  key('Home');for(let i=0;i<5;i++)key('Equal')
  const before=page.snapshot()
  page.paint()
  renderFrame(g,page.lastDrawn(),612,672,'yard-'+name+'-flight')
  assert.deepEqual(page.snapshot(),before)
}
assert.deepEqual(snapshot(),original)
