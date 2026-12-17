// The same world shader, geometry and depth buffers as the autonomous build.
// Contract diamonds are part of the 3D scene, not an HTML overlay.
import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
const script=file('dist/index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1]
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=\x60([\s\S]+?)\x60/)[1],
  script.match(/const skyShader=\x60([\s\S]+?)\x60/)[1],
  ...script.match(/const main=program\(\s*\x60([\s\S]+?)\x60,\s*\x60([\s\S]+?)\x60\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
function mission(w,h,index){
  store.clear()
  const page=loadPage(w,h)
  const {game,F,read,key,advance,click,snapshot}=page
  const get=k=>game.readGame(F.JOB,-1,k)
  const send=(cmd,a=0,b=0)=>assert.equal(game.act(cmd,a,b,0),1)
  function frame(name,view){
    const before=snapshot()
    page.paint()
    const n=view?game.draw(...view,read(F.WORLD_TICKS)/60,-1,0,0):page.lastDrawn(),solid=game.opaqueCount()
    assert.ok(n%3===0&&n<319990&&solid%3===0&&solid>0&&solid<n)
    const vertices=Buffer.from(game.memory.buffer,game.mesh(),n*16)
    for(let i=0;i<vertices.length;i+=16){
      for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
      const d=vertices.readFloatLE(i+8)
      assert.ok(d>=0&&d<=1)
    }
    assert.deepEqual(snapshot(),before)
    console.log('11A-'+name,n,'vertices')
    if(process.platform==='darwin'){
      const input=Buffer.concat([word(w),word(h),word(n),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),192)])
      assert.equal(spawnSync('./build/render',['snapshots/11A-'+name+'.png'],
        {input,stdio:['pipe','inherit','inherit']}).status,0)
    }
  }
  key('Digit1');advance(45);key('KeyD')
  send(F.JOB_ORDER,F.JOB_ACCEPT,game.readGame(F.JOB,index,F.JOB_ID))
  click('leavePort')
  if(index===F.JOB_DELIVERY){
    click('jobRoute');advance(12)
    frame('delivery',[w,h,4.2,9.85,35,.23])
  }else if(index===F.JOB_ARCHIVE){
    key('KeyG');frame('archive')
  }else{
    click('jobRoute');advance(66)
    assert.equal(game.readGame(F.FLEET,0,F.FLEET_VISIBLE),1)
    const x=(game.readGame(F.SHIP,0,F.SHIP_X)+get(F.JOB_X))/2
    const z=(game.readGame(F.SHIP,0,F.SHIP_Z)+get(F.JOB_Z))/2
    frame('patrol',[w,h,x,z,52,.52])
  }
}
mission(1440,900,1)
mission(612,672,0)
mission(612,672,2)
