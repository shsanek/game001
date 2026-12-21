// Rebuild the pinned tactical fixtures with a browser bundle from before
// local patrols. Each save stops at the issuing port, before any pursuit.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const dir=process.argv[2]
if(!dir)throw Error('Supply the previous dist directory')
const F=runInNewContext(readFileSync(dir+'/abi.js','utf8')+';F')
assert.equal(F.JOB_HUNT_TICKS,undefined)
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(dir+'/game.wasm'))).exports
const ship=k=>g.readGame(F.SHIP,0,k),send=(...a)=>assert.ok(g.act(...a))
function tick(ticks){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,ticks)
}
const saves={}
for(const seed of [13,20,23,38,42,58,197]){
  const crew=[20,23,58,197].includes(seed)?F.START_SETTLERS:F.START_FOUNDERS
  assert.ok(g.startCampaign(seed,crew))
  if(seed===58)send(F.ARRANGE_ROLES)
  send(F.SELECT,0)
  for(let i=0;i<30&&ship(F.UNDERWAY);i++)tick(3600)
  assert.equal(g.readGame(F.GAME,0,F.DOCKED),0)
  if(seed===42)tick(22)
  send(F.PORT,1)
  send(F.JOB_ORDER,F.JOB_ACCEPT,g.readGame(F.JOB,F.JOB_HUNT,F.JOB_ID))
  send(F.PORT)
  const data=new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize())
  saves[seed]=gzipSync(data,{level:9}).toString('base64')
}
writeFileSync('tests/view/patrol31-saves.json',JSON.stringify(saves,null,2)+'\n')
