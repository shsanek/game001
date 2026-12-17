import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
const script=file('dist/index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1]
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
assert.deepEqual(binary,file('dist/game.wasm'))
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
const shaders=[
  script.match(/const screen=\x60([\s\S]+?)\x60/)[1],
  script.match(/const skyShader=\x60([\s\S]+?)\x60/)[1],
  ...script.match(/const main=program\(\s*\x60([\s\S]+?)\x60,\s*\x60([\s\S]+?)\x60\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
function frame(page,name){
  if(process.argv.length>2&&!process.argv.slice(2).includes(name))return
  const {game,F,read,snapshot}=page
  const [w,h]=page.view()
  assert.equal(read(F.TILES),609)
  const before=snapshot()
  page.paint()
  const count=page.lastDrawn(),solid=game.opaqueCount()
  assert.ok(count%3===0&&count<319990&&solid%3===0&&solid>0&&solid<=count)
  const vertices=Buffer.from(game.memory.buffer,game.mesh(),count*16)
  for(let i=0;i<vertices.length;i+=16){
    for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
    const depth=vertices.readFloatLE(i+8)
    assert.ok(depth>=0&&depth<=1)
  }
  assert.deepEqual(snapshot(),before)
  console.log('wide-'+name,count,'vertices')
  if(process.platform==='darwin'){
    const blocks=[word(w),word(h),word(count),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),192)]
    const result=spawnSync('./build/render',['snapshots/wide-'+name+'.png'],
      {input:Buffer.concat(blocks),stdio:['pipe','inherit','inherit']})
    assert.equal(result.status,0)
  }
}
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const small=w===612
  const page=loadPage(w,h)
  const {$,F,read,game,key,advance,click}=page
  function map(id,i){
    key('KeyM')
    $(id).children[i].onclick()
    click('beginMap')
  }
  click('training')
  advance(31)
  frame(page,small?'alta-small':'alta')
  key('Home')
  frame(page,small?'field-small':'field')
  key('Home')
  key('KeyF')
  click('in')
  click('in')
  key('KeyQ')
  advance(11)
  if(!small)frame(page,'company')
  map('shipSites',1)
  advance(9)
  frame(page,small?'gate-small':'gate')
  advance(12)
  if(!small)frame(page,'deck')
  key('Home')
  if(!small)frame(page,'ship')
  map('beltSites',0)
  advance(30)
  if(!small)frame(page,'crater')
  key('Home')
  click('out')
  frame(page,small?'belt-small':'belt')
  if(!small){
    map('landSites',1)
    advance(30)
    frame(page,'grove')
    map('landSites',2)
    key('Home')
    frame(page,'lava')
    map('landSites',0)
    for(let i=0;i<640;i++){
      if(!read(F.AUTOMATIC))key('Space')
      advance(1)
      if(!read(F.AUTOMATIC)||game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)<0)continue
      advance(7)
      frame(page,'watch')
      break
    }
  }
  // Real campaign encounter, including saved navigation between stars.
  store.clear()
  const trip=loadPage(w,h)
  trip.key('KeyG')
  trip.key('Digit2')
  trip.click('transfer')
  trip.advance(90)
  trip.key('Digit2')
  trip.advance(60)
  trip.key('Space')
  trip.advance(60)
  assert.ok(trip.$('boardingNotice').open)
  trip.click('boardingStart')
  assert.equal(trip.read(F.CREW_COUNT),3)
  trip.advance(31)
  frame(trip,small?'landing-small':'landing')
}
