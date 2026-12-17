import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {shaders,word} from './render-frame.mjs'

// A bust is now the top of the field model. Clip at the four viewport
// edges exactly as the GPU does before packing multiple poses on one sheet.
export function portraitFrame(game,id,source=0){
  const count=game.drawPortrait(id,source),solid=game.opaqueCount()
  assert.ok(solid>0&&solid<count&&count<320000&&count%3===0)
  return {solid,data:Buffer.from(new Uint8Array(game.memory.buffer,game.mesh(),count*16))}
}
function crop(v,axis,side){
  const kept=[]
  for(let i=0;i<v.length;i++){
    const a=v[i],b=v[(i+1)%v.length]
    const inside=side*a[axis]<=1
    if(inside)kept.push(a)
    if(inside===(side*b[axis]<=1))continue
    const t=(side-a[axis])/(b[axis]-a[axis])
    kept.push(a.map((x,j)=>x+(b[j]-x)*t))
  }
  return kept
}
export function portraitSheet(frames,cols,size,name){
  const rows=Math.ceil(frames.length/cols)
  const batches=[[],[]]
  frames.forEach(({solid,data},index)=>{
    const x0=1+2*(index%cols),y0=1+2*Math.floor(index/cols)
    for(let i=0;i<data.length;i+=48){
      let poly=[i,i+16,i+32].map(j=>{
        const x=data.readFloatLE(j),y=data.readFloatLE(j+4),z=data.readFloatLE(j+8)
        assert.ok(Math.abs(x)<4&&Math.abs(y)<4&&z>=0&&z<=1)
        return [x,y,z,...data.subarray(j+12,j+16)]
      })
      for(let d=0;d<2;d++)poly=crop(crop(poly,d,1),d,-1)
      if(poly.length<3)continue
      const tri=Buffer.alloc((poly.length-2)*48)
      let k=0
      for(let j=2;j<poly.length;j++)for(const p of [poly[0],poly[j-1],poly[j]]){
        tri.writeFloatLE((p[0]+x0)/cols-1,k)
        tri.writeFloatLE(1-(y0-p[1])/rows,k+4)
        tri.writeFloatLE(p[2],k+8)
        tri.set(p.slice(3).map(Math.round),k+12)
        k+=16
      }
      batches[Number(i>=solid*16)].push(tri)
    }
  })
  if(process.platform==='darwin'){
    const [a,b]=batches.map(parts=>Buffer.concat(parts))
    const input=Buffer.concat([word(cols*size),word(rows*size),word((a.length+b.length)/16),word(a.length/16),...shaders,a,b])
    const result=spawnSync('./build/render',['snapshots/'+name+'.png'],{input,stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
export function checkPortraits({game,save}){
  const before=save()
  assert.equal(game.drawPortrait(-1),0)
  assert.equal(game.drawPortrait(28),0)
  const faces=Array.from({length:28},(_,id)=>portraitFrame(game,id))
  portraitSheet(faces,7,280,'07-portraits')
  assert.deepEqual(save(),before)
  console.log('28 Wasm portraits: projected triangles, light pass and save purity OK')
}
