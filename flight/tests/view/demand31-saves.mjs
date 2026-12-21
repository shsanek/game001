// Run once with node tests/view/demand31-saves.mjs PATH_TO_PRE_DEMAND_FLIGHT.
// The snapshot must include its dist/game.wasm and original tests/view.
// Frozen placements in old combat tests depend on exact world, time and seed.
// Store only already signed, unlaunched contracts. All commands are public.
import {readFileSync as file,writeFileSync as write} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {surfaceLeg30} from './landing30.mjs'
const before=process.argv[2]
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(before+'/dist/game.wasm'))).exports
const saved={}
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args)
function sign(seed,kind,origin=F.START_FOUNDERS,equip=false,system=0,port=0){
  assert.ok(g.startCampaign(seed,origin))
  function tick(){
    if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
    send(F.ADVANCE,3600)
  }
  if(system){
    send(F.TRANSFER,system)
    while(g.readGame(F.GAME,0,F.DESTINATION)>=0)tick()
  }
  send(F.SELECT,port)
  for(let n=0;n<40&&g.readGame(F.SHIP,0,F.UNDERWAY);n++)tick()
  send(F.PORT,1)
  if(equip){
    send(F.BUY_CARGO,F.SUPPLY_COUNT+F.MOD_CORE)
    send(F.FIT_CARGO,0,F.MODULE,g.readGame(F.CARGO,0,F.SERIAL))
  }
  const id=g.readGame(F.JOB,kind,F.JOB_ID)
  assert.ok(id>0)
  send(F.JOB_ORDER,F.JOB_ACCEPT,id)
  send(F.PORT)
  const raw=new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize())
  saved[[seed,kind,origin,+equip].join('-')]=gzipSync(raw).toString('base64')
}
for(const seed of [0,1,3,25,34,40,46,53,72,80,126])sign(seed,F.JOB_SALVAGE)
sign(40,F.JOB_SALVAGE,F.START_FOUNDERS,true)
for(const seed of [5,9,11,13])sign(seed,F.JOB_DOWNLOAD)
sign(3,F.JOB_SHUTTLE)
sign(52,F.JOB_SHUTTLE,F.START_SETTLERS)
sign(1,F.JOB_SHIFT)
sign(2,F.JOB_SHUTTLE)
sign(2,F.JOB_DELIVERY)
for(const seed of [0,6])for(const kind of [F.JOB_DELIVERY,F.JOB_ARCHIVE])sign(seed,kind)
for(const [seed,s,p] of [[22,1,5],[24,5,3],[27,6,1]])sign(seed,F.JOB_DOWNLOAD,F.START_FOUNDERS,false,s,p)
// The second and third contracts below come from the original scripted
// salvages and escort returns. Each pair is keyed by the exact checksum
// immediately before the accept command and the type of the order.
const bytes=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const capture={...g,act(...args){
  const signing=args[0]===F.JOB_ORDER&&args[1]===F.JOB_ACCEPT
  const hash=signing?bytes().readUInt32LE(g.saveSize()-4):null
  const ok=g.act(...args)
  if(ok&&signing){
    const type=g.readGame(F.JOB,-1,F.JOB_KIND)
    saved[hash+'-'+type]=gzipSync(bytes()).toString('base64')
  }
  return ok
}}
// Run only the scripted part of the former suites, up to their sampling
// loops. No need for the rendering shell or a particular viewport.
for(const [name,stop] of [
  ['shift26','const maps=new Set()'],['shuttle25','// One compact and one full squad'],
  ['salvage26','for(const origin of [F.START_FOUNDERS,F.START_SETTLERS]'],
  ['download22','// Twelve real settlers']
]){
  const source=file(before+'/tests/view/'+name+'.mjs','utf8')
  assert.ok(source.includes(stop))
  runInNewContext(source.split(stop)[0].replace(/^import .*$/gm,''),{
    assert,Buffer,surfaceLeg30,loadPage:()=>({F,game:capture}),process:{argv:[]}
  })
}
const keys=Object.keys(saved).sort()
assert.ok(keys.length>24)
write('tests/view/demand31-saves.json',JSON.stringify(saved,keys,2)+'\n')
