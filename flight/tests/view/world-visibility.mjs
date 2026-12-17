import {readFileSync as file} from 'node:fs'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const html=file('dist/index.html','utf8')
const F=JSON.parse(html.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(file('dist/game.wasm'))).exports
const camera=new Script(file('web/camera.js','utf8')+'\n'+file('web/tactical.js','utf8')+'\n;dockCamera').runInNewContext()
const tile=(i,k)=>game.readGame(F.TILE,i,k)
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const worlds=[...[0,1,3,4,5,7].map(i=>[F.SURFACE,i]),...[4,5,6,7].map(i=>[F.ASTEROID,i])]
let peak=0,picks=0,frames=0
function draw(c){
  const n=game.draw(...c.view,3.8,58,0,0)
  assert.ok(n>0&&n<319990&&n%3===0&&game.opaqueCount()<=n)
  peak=Math.max(peak,n)
  frames++
}
// Picking is a simulation query. Independently test for a nearer opaque
// natural prop or cliff covering the centre of any actor at belt or eye level.
function clear(c){
  const [w,h,x,y,zoom]=c.view
  const mesh=new Float32Array(game.memory.buffer,game.mesh(),game.opaqueCount()*4)
  const tags=new Uint8Array(game.memory.buffer,game.mesh(),mesh.byteLength)
  const camera=new Float32Array(game.memory.buffer,game.worldView(),8)
  const d=camera[2]**2+camera[3]**2
  const rows=Array.from({length:64},()=>[])
  for(let i=0;i<117;i++){
    const u=game.projectHex(i,F.X,...c.view), v=game.projectHex(i,F.Y,...c.view)
    assert.equal(game.pickObject(u,v,...c.view),i)
    picks++
    if(tile(i,F.OCCUPANT)<0)continue
    for(const level of [.61,1.12]){
      const head=v-zoom*.626*level
      assert.equal(game.pickObject(u,head,...c.view),i)
      picks++
      const forward=((tile(i,F.X)-x)*camera[3]+(tile(i,F.Z)-y)*camera[2])/d
      const depth=.5-.003*(.626*forward+.78*(tile(i,F.Y)+level))
      const row=Math.floor(64*head/h)
      if(rows[row])rows[row].push({i,x:u*2/w-1,y:1-head*2/h,depth})
    }
  }
  for(let j=0;j<mesh.length;j+=12){
    const tag=tags[4*j+15]
    if(tag<201||tag>229)continue
    const ax=mesh[j],ay=mesh[j+1],bx=mesh[j+4],by=mesh[j+5],cx=mesh[j+8],cy=mesh[j+9]
    const first=Math.max(0,Math.floor((1-Math.max(ay,by,cy))*32))
    const last=Math.min(63,Math.floor((1-Math.min(ay,by,cy))*32))
    for(let k=first;k<=last;k++)for(const p of rows[k]){
      if(p.x<Math.min(ax,bx,cx)||p.x>Math.max(ax,bx,cx))continue
      const det=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
      if(Math.abs(det)<1e-10)continue
      const a=((by-cy)*(p.x-cx)+(cx-bx)*(p.y-cy))/det
      const b=((cy-ay)*(p.x-cx)+(ax-cx)*(p.y-cy))/det
      if(a<0||b<0||a+b>1)continue
      const z=mesh[j+2]*a+mesh[j+6]*b+mesh[j+10]*(1-a-b)
      assert.ok(z>=p.depth-.00002,'terrain over actor in '+p.i+' at angle '+c.angle)
    }
  }
}
for(const [site,id] of worlds){
  assert.ok(game.startEncounter(42,site,id))
  const before=save()
  for(let i=0;i<24;i++){
    const c=i%2?camera(612,672):camera(1440,900)
    c.rotate(i*Math.PI/12)
    c.scale(.6)
    draw(c)
    clear(c)
  }
  assert.deepEqual(save(),before)
  for(let i=0;i<32;i++){
    const c=i%2?camera(612,672):camera(1440,900)
    c.rotate(i*2.39)
    c.scale(i%4===0?5:.6)
    if(i%3===0)c.pan(820,-560)
    assert.ok(game.startEncounter(i*3679143,site,id))
    draw(c)
  }
}
console.log('World scenes:',frames,'frames,',picks,'picks, actors clear, peak',peak,'vertices')
