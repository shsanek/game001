// Run from flight/ after ./build.sh and test-view.sh (which builds render).
// Use exactly the embedded binary and WebGL shaders. No DOM overlays.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const html=file('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const F=JSON.parse(script.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=`([\s\S]+?)`/)[1],
  script.match(/const skyShader=`([\s\S]+?)`/)[1],
  ...script.match(/const main=program\(\s*`([\s\S]+?)`,\s*`([\s\S]+?)`\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
const camera=new Script(['camera','tactical'].map(name=>file('web/'+name+'.js','utf8')).join('\n')+'\n;dockCamera').runInNewContext({})
let max=0
for(const [site,id,name] of [[F.REEF,0,'reef'],[F.DECK,0,'strizh'],[F.DECK,1,'volna']]){
  assert.equal(game.startEncounter(42,site,id),1)
  const before=save()
  function frame(title,x=0,z=-.1,scale=1,yaw=0,w=1440,h=900){
    const c=camera(w,h)
    c.home(x,z);c.scale(scale);c.rotate(yaw)
    const n=game.draw(...c.view,1.35,-1,0,0),solid=game.opaqueCount()
    assert.ok(n%3===0 && n<319998 && solid%3===0 && solid>0 && solid<n)
    max=Math.max(max,n)
    for(let i=0;i<117;i++){
      const u=game.projectHex(i,F.X,...c.view), v=game.projectHex(i,F.Y,...c.view)
      if(u>=0&&u<w&&v>=0&&v<h)assert.equal(game.pickObject(u,v,...c.view),i)
    }
    if(!title)checkCutaway(game,F,c)
    if(!title)return
    const vertices=Buffer.from(game.memory.buffer,game.mesh(),n*16)
    for(let i=0;i<vertices.length;i+=16){
      for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
      const depth=vertices.readFloatLE(i+8)
      assert.ok(depth>=0&&depth<=1)
    }
    console.log(title,n,'vertices,',solid,'opaque')
    if(process.platform==='darwin'){
      const input=Buffer.concat([word(w),word(h),word(n),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),32)])
      const result=spawnSync('./build/render',['snapshots/ship-'+title+'.png'],{input,stdio:['pipe','inherit','inherit']})
      assert.equal(result.status,0)
    }
  }
  frame(name)
  frame(name+'-small',0,-.1,1,0,612,672)
  if(site===F.REEF){
    frame('airlock',11,0,2.52,-1.34)
    frame('cutaway',0,-.1,.78,-.51)
    frame('steel',-.5,-1,2.22,.42)
  }
  for(let i=0;i<48;i++)frame(null,0,0,.60,i*Math.PI/24)
  assert.deepEqual(save(),before)
}
console.log('Ship scenes OK, maximum',max,'vertices')

// Pick tests alone cannot catch a wall drawn in front of a cell. Intersect
// the actual exterior triangles with sight lines to the outermost centres.
function checkCutaway(game,F,c){
  const first=game.mesh(), count=game.opaqueCount()
  const v=new Float32Array(game.memory.buffer,first,4*count)
  const u=new Uint8Array(game.memory.buffer,first,16*count)
  const [w,h]=c.view
  const camera=new Float32Array(game.memory.buffer,game.worldView(),8)
  const scale=1/(camera[2]**2+camera[3]**2)
  const samples=[]
  for(let i=0;i<117;i++){
    if(i>12&&i<104&&i%13!==0&&i%13!==12)continue
    const sx=game.projectHex(i,F.X,...c.view)*2/w-1
    const sy=1-game.projectHex(i,F.Y,...c.view)*2/h
    const dx=game.readGame(F.TILE,i,F.X)-c.view[2]
    const dz=game.readGame(F.TILE,i,F.Z)-c.view[3]
    const forward=(dx*camera[3]+dz*camera[2])*scale
    const depth=.5-.003*(forward*.626+game.readGame(F.TILE,i,F.Y)*.78)
    samples.push({sx,sy,depth,i})
  }
  for(let j=0;j<count;j+=3){
    const tag=u[j*16+15]
    if(tag>=244&&tag<=246&&u[j*16+14]!==83)break
    const k=j*4
    const ax=v[k],ay=v[k+1],bx=v[k+4],by=v[k+5],cx=v[k+8],cy=v[k+9]
    const minX=Math.min(ax,bx,cx),maxX=Math.max(ax,bx,cx)
    const minY=Math.min(ay,by,cy),maxY=Math.max(ay,by,cy)
    const d=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
    if(Math.abs(d)<1e-10)continue
    for(const s of samples){
      if(s.sx<minX||s.sx>maxX||s.sy<minY||s.sy>maxY)continue
      const a=((by-cy)*(s.sx-cx)+(cx-bx)*(s.sy-cy))/d
      const b=((cy-ay)*(s.sx-cx)+(ax-cx)*(s.sy-cy))/d
      if(a<0||b<0||a+b>1)continue
      const z=v[k+2]*a+v[k+6]*b+v[k+10]*(1-a-b)
      assert.ok(z>=s.depth-1e-5,'Wall over cell '+s.i+' at yaw '+c.view[5])
    }
  }
}
