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
const tile=(id,k)=>game.readGame(F.TILE,id,k)
function frame(name,site,id,x=0,z=-.1,yaw=0,ratio=1,w=1440,h=900){
  if(process.argv.length>2 && !process.argv.slice(2).includes(name))return
  assert.ok(game.startEncounter(42,site,id))
  const before=save()
  const c=camera(w,h)
  c.home(x,z)
  c.rotate(yaw)
  c.scale(ratio)
  const n=game.draw(...c.view,7.5,-1,0,0,0),solid=game.opaqueCount()
  assert.ok(n%3===0 && n<319990 && solid%3===0 && solid>0 && solid<n)
  for(let i=0;i<117;i++){
    const u=game.projectHex(i,F.X,...c.view), v=game.projectHex(i,F.Y,...c.view)
    for(const level of tile(i,F.OCCUPANT)<0?[0]:[0,.73,1.19,1.45]){
      const head=v-c.zoom*.626*level
      if(u>=0&&u<w&&head>=0&&head<h)assert.equal(game.pickObject(u,head,...c.view),i)
    }
  }
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),n*16)
  let parts=0,suits=0,was=false
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
    const tagged=i<solid*16 && vertices[i+15]>=233 && vertices[i+15]<=238
    if(tagged)parts++
    if(!was&&tagged)suits++
    was=tagged
  }
  if(ratio===1)assert.equal(suits,18)
  assert.ok(suits>0&&parts<=suits*(ratio===1?4824:10290))
  const pose=Buffer.from(vertices)
  game.draw(...c.view,8.12,-1,0,0,0)
  assert.ok(!pose.equals(vertices),'breathing and cloth should change with time')
  assert.equal(game.draw(...c.view,7.5,-1,0,0,0),n)
  assert.ok(pose.equals(vertices),'returning to the same time restores the pose')
  assert.deepEqual(save(),before)
  console.log(name,n,'vertices,',suits,'figures,',parts,'character vertices')
  if(process.platform==='darwin'){
    const input=Buffer.concat([word(w),word(h),word(n),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),32)])
    const result=spawnSync('./build/render',['snapshots/figures-'+name+'.png'],{input,stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
frame('crew',F.DECK,0,-7.75,-.87,1.08,5,1820,1320)
frame('pirates',F.DECK,0,7.27,-1.43,-.83,5,1780,1360)
frame('mantles',F.REEF,0,-8.12,-.71,-.86,5,1520,1050)
frame('field',F.SURFACE,0)
frame('small',F.DECK,0,0,-.1,0,1,612,672)

// Stress the shared, screen-space helmet selection on all 13 fields.
if(process.argv.includes('--stress')){
  const worlds=[[F.DECK,0],[F.DECK,1],[F.REEF,0],...[0,1,3,4,5,7].map(i=>[F.SURFACE,i]),...[4,5,6,7].map(i=>[F.ASTEROID,i])]
  let peak=0,picks=0,frames=0,visors=0
  for(const [site,id] of worlds) {
    for(let i=0;i<72;i++){
      assert.ok(game.startEncounter(i<24?42:Math.floor(3147123*i),site,id))
      const [w,h]=[[612,672],[1440,900],[1920,1080],[2560,1440],[3840,2160]][i%5]
      const before=save()
      const c=camera(w,h)
      c.home(i<24?0:Math.sin(i*3.13)*7,i<24?0:Math.cos(i*13.8)*4)
      c.rotate(i*Math.PI/12)
      c.scale(i<24?.6:[.8,1,1.33,1.65,2.1,3.8,5][i%7])
      const n=game.draw(...c.view,i*1.1,54,0,0,0)
      assert.ok(n<319990&&n%3===0)
      peak=Math.max(peak,n)
      for(let k=0;k<117;k++){
        const u=game.projectHex(k,F.X,...c.view), v=game.projectHex(k,F.Y,...c.view)
        const levels=tile(k,F.OCCUPANT)<0||!tile(k,F.VISIBLE)?[0]:[0,.73,1.19,1.45,1.54]
        for(const level of levels){
          const y=v-c.zoom*.626*level
          if(u>=0&&u<w&&y>=0&&y<h){
            assert.equal(game.pickObject(u,y,...c.view),k,'site '+site+'/'+id+' rotation '+i+' tile '+k+' y '+level)
            picks++
          }
        }
      }
      // Each tagged lens is part of the actual pressure helmet. Recover
      // its tile from world space, independently of the picker's prisms.
      const bytes=new Uint8Array(game.memory.buffer,game.mesh(),game.opaqueCount()*16)
      const xyz=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4)
      const [,,cos,sin,x,z]=new Float32Array(game.memory.buffer,game.worldView(),8)
      for(let j=0;j<bytes.length;j+=48){
        if(bytes[j+15]!==238||(j>0&&bytes[j-48+15]===238))continue
        const u=(xyz[j/4]+1)*w/2,v=(1-xyz[j/4+1])*h/2
        if(u<0||u>=w||v<0||v>=h)continue
        const depth=(.5-xyz[j/4+2])/.003
        const ahead=((v-h*.4875)/c.zoom*.78+depth*.626)/(.78**2+.626**2)
        const side=(u-w/2)/c.zoom
        const tx=x+side*cos+ahead*sin,tz=z+ahead*cos-side*sin
        const k=game.pick(tx,tz)
        assert.ok(k>=0&&tile(k,F.OCCUPANT)>=0)
        assert.equal(game.pickObject(u,v,...c.view),k,'lens on tile '+k+' at yaw '+i)
        visors++
      }
      frames++
      assert.deepEqual(save(),before)
    }
  }
  assert.ok(visors>60000)
  console.log('Figures',frames,'draws',picks,'picks',visors,'visor samples, peak',peak)
}
