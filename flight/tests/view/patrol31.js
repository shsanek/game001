// Pinned patrols for tests of specific maps. See patrol31-saves.mjs.
// These records have the job, but the pursuit has not started yet.
let storedHunt31
async function prepareHunt31(seed){
  if(storedHunt31)return
  const data=Uint8Array.from(atob(patrolSaves31[seed]),c=>c.charCodeAt(0))
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  storedHunt31=new Uint8Array(await new Response(stream).arrayBuffer())
}
function signedHunt31(check,click){
  const keys=[F.WORLD_SEED,F.WORLD_TICKS,F.SYSTEM_ID,F.DOCKED,F.ROSTER_COUNT]
  const before=keys.map(read),balance=read(F.CREDITS)
  check(journey.manual(storedHunt31),'Load earlier contract')
  check(keys.every((k,i)=>read(k)===before[i]),'Same world, time, berth and crew')
  check(game.readGame(F.JOB,-1,F.JOB_KIND)===F.JOB_HUNT,'Hunt')
  check(read(F.CREDITS)===balance+game.readGame(F.JOB,-1,F.JOB_ADVANCE),'Single advance')
  paint()
  click('#dock');click('#portOrders')
}
void 0
