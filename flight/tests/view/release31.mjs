// Run after ./build.sh. An optional path to the published 30 dist/ enables
// comparison of the public API and resuming real saves in the packed client.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {runInNewContext} from 'node:vm'
import {loadPage} from './packed.mjs'

function build(path,version){
  const read=(name,encoding)=>readFileSync(path+'/'+name,encoding)
  const wasm=read('game.wasm'),abi=read('abi.js','utf8'),html=read('index.html','utf8')
  const mod=new WebAssembly.Module(wasm)
  const fields=runInNewContext(abi+';F')
  assert.deepEqual(WebAssembly.Module.imports(mod),[])
  assert.ok(html.includes(abi))
  assert.ok(html.includes('<title>Пояс Астеры · Кампания '+version+'</title>'))
  assert.ok(html.includes('<small id="releaseNumber">'+version+'</small>'))
  assert.ok(!html.includes('__WASM__'))
  assert.ok(!/<(?:script|link)\b[^>]+\b(?:src|href)=/i.test(html))
  const embedded=html.match(/atob\('([A-Za-z0-9+/=]+)'\)/)
  assert.ok(embedded&&Buffer.from(embedded[1],'base64').equals(wasm))
  return {mod,fields,hash:createHash('sha256').update(wasm).digest('hex'),
    exports:WebAssembly.Module.exports(mod).map(e=>e.kind+' '+e.name)}
}
const now=build('dist',31)
console.log('Release 31. Embedded ABI and Wasm match. No imports.',now.hash)
const archive=process.argv[2]
if(!archive)process.exit(0)
const old=build(archive,30)
assert.equal(old.hash,'1f1440a43ad4d803a90599025b304e7202850c321c6e88eae123bf2dac898e09')
for(const [path,digest] of [
  ['abi.js','a9a52ad52067288c4d4047c3ef81a30557ca1ebed72f486c2221b4c3cdab36b9'],
  ['index.html','de1fc9358925fe5ae03929b9a67131d7a5c10acc8e050758583cb397b7146009']
])assert.equal(createHash('sha256').update(readFileSync(archive+'/'+path)).digest('hex'),digest,path)
for(const item of old.exports)assert.ok(now.exports.includes(item),item)
for(const name of ['startNaval','startNavalGroup','navalOrder','navalStep','readNaval','readPower','drawNaval'])
  assert.ok(now.exports.includes('function '+name),name)
const counts={ITEM_KIND_COUNT:43,ACTION_COUNT:37}
for(const [name,value] of Object.entries(old.fields))assert.equal(now.fields[name],counts[name]??value,name)
console.log('Wasm exports',old.exports.length,'→',now.exports.length,
  'ABI fields',Object.keys(old.fields).length,'→',Object.keys(now.fields).length,'preserved IDs, updated counts',counts)

const g=new WebAssembly.Instance(old.mod).exports,F=old.fields
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k),job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const send=(...args)=>assert.equal(g.act(...args),1,'archive command '+args)
function tick(n=3600){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,n)
}
function saved(){
  return {data:Buffer.from(g.memory.buffer,g.savePtr(),g.saveSize()).toString('base64'),
    state:signature(g)}
}
function signature(engine){
  const values=(section,i,keys)=>keys.map(k=>engine.readGame(section,i,F[k]))
  return [
    ...values(F.GAME,0,['WORLD_SEED','WORLD_TICKS','CAMPAIGN_ORIGIN','SCENARIO','CREDITS','ROSTER_COUNT','REWARDS','PROVISIONS','GROUND_PLANET']),
    ...values(F.SHIP,0,['SHIP_X','SHIP_Y','SHIP_Z','UNDERWAY']),
    ...values(F.JOB,-1,['JOB_ID','JOB_TARGET','JOB_TOTAL','JOB_DUE','JOB_RETURNING','JOB_KIND']),
    ...Array.from({length:engine.readGame(F.GAME,0,F.ROSTER_COUNT)},(_,i)=>engine.readGame(F.PERSON,i,F.PERSON_ID)),
    ...(engine.readGame(F.GAME,0,F.SCENARIO)===F.TACTICAL?
      values(F.GAME,0,['ROUND','ACTIVE','PLANNED_COMMAND','OUTCOME','TILES']):[])
  ]
}
let slots=0
function resume(auto,manual){
  const persistent=new Map([['astera.stellar',auto.data],['astera.stellar.manual',manual.data]])
  const load=()=>loadPage(1440,900,true,'',true,()=>42,persistent)
  const page=load()
  assert.equal(page.$('titleContinue').disabled,false)
  page.click('titleContinue')
  assert.deepEqual(signature(page.game),auto.state)
  assert.equal(persistent.get('astera.stellar.manual'),manual.data)
  const second=load()
  second.click('titleSlots')
  assert.equal(second.$('slotLoad').disabled,false)
  second.click('slotLoad')
  second.click('slotLoad')
  assert.deepEqual(signature(second.game),manual.state)
  assert.equal(persistent.get('astera.stellar.manual'),manual.data)
  const replay=load()
  replay.click('titleContinue')
  assert.deepEqual(signature(replay.game),manual.state)
  slots+=2
  return page
}
function start(seed,origin){
  assert.equal(g.startCampaign(seed,origin),1)
  send(F.SELECT,0)
  for(let i=0;i<30&&ship(F.UNDERWAY);i++)tick()
  assert.equal(read(F.DOCKED),0)
  send(F.PORT,1)
}
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  start(42,origin)
  const port=saved()
  const id=job(F.JOB_ID,F.JOB_HUNT)
  assert.ok(id>0)
  send(F.JOB_ORDER,F.JOB_ACCEPT,id)
  send(F.PORT)
  resume(saved(),port)
}
start(1,F.START_FOUNDERS)
const id=job(F.JOB_ID,F.JOB_DOWNLOAD)
assert.ok(id>0)
send(F.JOB_ORDER,F.JOB_ACCEPT,id)
const commission=saved()
send(F.PORT)
send(F.DESCEND)
send(F.COURSE,...[F.JOB_X,F.JOB_Y,F.JOB_Z].map(k=>Math.round(job(k)*1e6)))
tick(180)
assert.equal(ship(F.UNDERWAY),1)
const flight=saved()
const client=resume(flight,commission)
assert.equal(client.game.act(F.JOB_ORDER,F.JOB_LAND,id),0)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
for(let n=0;n<40&&(pending()||ship(F.UNDERWAY));n++){
  if(pending())send(F.AVOID)
  else tick()
}
assert.equal(job(F.JOB_ACTION),F.JOB_LAND)
send(F.JOB_ORDER,F.JOB_LAND,id)
const before=saved()
assert.equal(g.voyageAuto(),1)
assert.equal(read(F.OUTCOME),F.VICTORY)
const won=resume(saved(),before)
assert.equal(won.game.act(F.RETURN_CREW),1)
assert.equal(won.game.act(F.RETURN_CREW),0)
assert.equal(won.game.readGame(F.JOB,-1,F.JOB_ID),id)
assert.equal(won.game.readGame(F.JOB,-1,F.JOB_RETURNING),1)
console.log('Release 30 → 31. Slots restored',slots,'plus manual → automatic reload, three origins, patrol, flight and urban battle.')
