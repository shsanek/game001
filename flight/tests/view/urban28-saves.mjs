// Recreate urban28-saves.json only from the archived v28 game.
// Entries 0..7 are the WKWebView trips, 8 is the alternate tower in world 3.
const dir=process.argv[2]
if(!dir)throw Error("Supply an archived v28 dist directory")
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gzipSync} from 'node:zlib'
const F=runInNewContext(readFileSync(dir+'/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(dir+'/game.wasm'))).exports
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const send=(cmd,...args)=>assert.equal(g.act(cmd,...args),1)
const job=(key,i=-1)=>g.readGame(F.JOB,i,key)
const snapshots=[]
for(const [i,[seed,star,port]] of [[1,0,0],[2,1,0],[2,1,0],[1,2,0],[1,0,0],[1,0,0],[2,1,1],[1,0,0],[3,0,0]].entries()){
 const kind=i===8?7:i
 assert.ok(g.startCampaign(seed,F.START_FOUNDERS))
 function tick(){if(ship(F.PAUSED))send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600)}
 if(star){
  send(F.TRANSFER,star)
  for(let n=0;n<40&&read(F.DESTINATION)>=0;++n)tick()
 }
 assert.equal(read(F.SYSTEM_ID),star)
 send(F.SELECT,port)
 for(let n=0;n<40&&ship(F.UNDERWAY);++n)tick()
 assert.equal(read(F.DOCKED),port)
 send(F.PORT,1)
 const id=job(F.JOB_ID,F.JOB_URBAN)
 send(F.JOB_ORDER,F.JOB_ACCEPT,id,kind)
 assert.equal(job(F.JOB_DISTRICT),kind)
 const snapshot=Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
 const compressed=gzipSync(snapshot,{level:9}).toString('base64')
 snapshots.push(compressed)
 console.log({kind,seed,star,port,id,bytes:snapshot.length,gz:compressed.length})
}
writeFileSync('tests/view/urban28-saves.json',JSON.stringify(snapshots,null,2)+'\n')
