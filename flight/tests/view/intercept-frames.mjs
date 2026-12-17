// Render actual campaign snapshots from the embedded Wasm. Requires the
// native off-screen helper built by test-view.sh for PNG output on macOS.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {Script} from 'node:vm'
import assert from 'node:assert/strict'
const script=file('dist/index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1]
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const F=JSON.parse(script.match(/const F=Object.freeze\((.+)\);/)[1])
const game=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const read=key=>game.readGame(F.GAME,0,key)
const act=(cmd,a=0,b=0)=>assert.equal(game.act(cmd,a,b,0),1)
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=\x60([\s\S]+?)\x60/)[1],
  script.match(/const skyShader=\x60([\s\S]+?)\x60/)[1],
  ...script.match(/const main=program\(\s*\x60([\s\S]+?)\x60,\s*\x60([\s\S]+?)\x60\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
const cameras=new Script(['camera','tactical'].map(name=>file('web/'+name+'.js','utf8')).join('\n')+
  '\n;({orbitCamera,dockCamera,boardingView})').runInNewContext({})
function frame(name,w,h,x=0,z=-.1,scale=1,yaw=0,entry=0){
  if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
  const orbit=read(F.SCENARIO)===F.ORBIT
  const camera=orbit?cameras.orbitCamera():cameras.dockCamera(w,h)
  camera.resize(w,h)
  camera.home(x,z)
  camera.scale(scale)
  camera.rotate(yaw)
  const before=save()
  const view=entry?cameras.boardingView(camera.view,entry):camera.view
  const count=game.draw(...view,entry||read(F.WORLD_TICKS)/60,-1,0,0,entry)
  const solid=game.opaqueCount()
  assert.ok(count%3===0&&count<319990&&solid%3===0&&solid>0&&solid<count)
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),count*16)
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
  }
  assert.deepEqual(save(),before)
  console.log('10B-'+name,count,'vertices')
  if(process.platform==='darwin'){
    const blocks=[word(w),word(h),word(count),word(solid),...shaders,vertices]
    if(!orbit)blocks.push(Buffer.from(game.memory.buffer,game.worldView(),32))
    const result=spawnSync('./build/render',['snapshots/10B-'+name+'.png'],
      {input:Buffer.concat(blocks),stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
function depart(cmd,x=0,z=0){
  game.start(42,F.CAMPAIGN)
  act(cmd,x,z)
  act(F.ADVANCE,3600)
  assert.equal(game.readGame(F.FLEET,-1,F.FLEET_PENDING),-1)
}
function board(site){
  act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
  act(F.INTERCEPT)
  assert.equal(read(F.SITE),site)
}
depart(F.SELECT)
assert.equal(game.readGame(F.FLEET,0,F.FLEET_BASE),1)
frame('watch',1440,900,-9.6,4.2,5.25,.04)
frame('watch-small',612,672,-9.6,4.2,3.8,.04)
act(F.PURSUE,0)
act(F.PAUSE_FLIGHT)
act(F.ADVANCE,20)
assert.equal(game.readGame(F.FLEET,0,F.FLEET_STATE),F.HUNTING)
frame('chase',1440,900,-10.6,6.1,6.9,.45)
depart(F.SELECT)
board(F.SURFACE)
frame('landing',612,672)
depart(F.SELECT,1)
board(F.DECK)
frame('gate',1440,900,0,-.1,1,0,.62)
depart(F.COURSE,2000,26000)
board(F.ASTEROID)
frame('belt',1440,900)
