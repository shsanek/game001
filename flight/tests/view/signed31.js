// Only in the isolated WKWebView. Replay the actual former agreement on
// precisely the same crew, time and port. The flight has not yet started.
let signedSlots31={}
async function prepareJob31(kind){
  if(Object.keys(signedSlots31).length)return
  for(const [key,raw] of Object.entries(jobSaves31))if(+key.split('-')[1]===kind){
    const data=Uint8Array.from(atob(raw),c=>c.charCodeAt(0))
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    signedSlots31[key]=new Uint8Array(await new Response(stream).arrayBuffer())
  }
}
function signedJob31(kind,check,click){
  const keys=[F.WORLD_SEED,F.WORLD_TICKS,F.SYSTEM_ID,F.DOCKED,F.ROSTER_COUNT,F.PROVISIONS]
  const before=keys.map(read),balance=read(F.CREDITS)
  const bytes=signedSlots31[[before[0],kind,F.START_FOUNDERS,0].join('-')]
  check(bytes&&journey.manual(bytes),'Load signed contract')
  check(keys.every((k,i)=>read(k)===before[i]),'Same world, time, berth and crew')
  check(game.readGame(F.JOB,-1,F.JOB_KIND)===kind,'Signed order type')
  check(read(F.CREDITS)===balance+game.readGame(F.JOB,-1,F.JOB_ADVANCE),'Single advance')
  paint()
  click('#dock');click('#portOrders')
}
void 0
