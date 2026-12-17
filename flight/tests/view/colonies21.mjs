// Test the packed Wasm through the public projection API. No save edits.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {loadPage,store} from './packed.mjs'

const models=new Set(),rooms=new Set(),faces=new Set(),shells=new Set()
let frames=0,peak=0
for(const [width,height] of [[612,672],[1440,900]]){
  for(const [hull,name] of ['Founders','Couriers','Settlers'].entries()){
    store.clear()
    const page=loadPage(width,height,true,'',true)
    const {F,game:g,read,snapshot,key,click,$}=page
    click('titleNew')
    click('origin'+name)
    assert.match($('originStory').textContent,/скинулись|выкупили|купили/)
    click('startWorld')
    assert.equal(g.readGame(F.HULL,-1,F.HULL_ID),hull)
    const before=snapshot()
    function shape(n){
      const solid=g.opaqueCount()
      assert.ok(n>solid&&solid>0&&n<320000&&n%3===0)
      const xyz=new Float32Array(g.memory.buffer,g.mesh(),4*n)
      const raw=new Uint8Array(g.memory.buffer,g.mesh(),16*n)
      const hash=createHash('sha256')
      for(let i=0;i<4*n;i+=4){
        assert.ok(Number.isFinite(xyz[i])&&Number.isFinite(xyz[i+1]))
        assert.ok(xyz[i+2]>=0&&xyz[i+2]<=1,'bad depth '+xyz[i+2])
        if(i<4*solid)hash.update(raw.subarray(i*4,i*4+12))
      }
      peak=Math.max(peak,n)
      frames++
      assert.deepEqual(snapshot(),before)
      return hash.digest('hex')
    }
    const w=width===612?566:1118,h=width===612?238:304
    assert.equal(g.drawCabin(0,h),0)
    const room=shape(g.drawCabin(w,h))
    rooms.add(room)
    assert.equal(new Float32Array(g.memory.buffer,g.worldView(),48)[47],-2)
    models.add(shape(g.drawTitle(width,height,.48,hull,0)))
    for(let i=0;i<12;i++){
      const frame=shape(g.drawYard(w,h,hull,i*Math.PI/6,.53))
      if(i===0)shells.add(frame)
      const xyz=new Float32Array(g.memory.buffer,g.mesh(),4*g.opaqueCount())
      for(let k=0;k<xyz.length;k+=4)
        assert.ok(Math.max(Math.abs(xyz[k]),Math.abs(xyz[k+1]))<=1.0001,'clipped yard model')
    }
    for(let i=0;i<read(F.ROSTER_COUNT);i++)faces.add(shape(g.drawPortrait(i,F.PERSON)))
    assert.equal(shape(g.drawCabin(w,h)),room,'inherited scene settings')
    const preview=$('hullPreview')
    Object.assign(preview,{id:'hullPreview',clientWidth:w,clientHeight:h})
    key('KeyB')
    page.paint()
    assert.equal(preview.model.id,hull)
    assert.equal($('shipHull').hidden,false)
    const log=$('hullLog').textContent
    click('hullCabins')
    page.paint()
    assert.ok(preview.model.room&&preview.model.n>0)
    assert.notEqual($('hullLog').textContent,log)
    click('hullCabins')
    page.paint()
    assert.equal(preview.model.id,hull)
    assert.equal($('hullLog').textContent,log)
    click('shipClose')
    assert.deepEqual(snapshot(),before)
  }
}
assert.equal(models.size,6)
assert.equal(shells.size,6)
assert.equal(rooms.size,6)
assert.ok(faces.size>=12)
console.log('Colonies ·',frames,'Wasm frames,',rooms.size,'cabins at two sizes,',faces.size,'portraits, peak',peak)
