// Real signed v28 campaigns, port closed, before the first landing. See
// urban28-saves.mjs for the exact itinerary of each embedded gzip stream.
let saved28
async function prepareDistrict28(district){
  if(saved28)return
  const data=Uint8Array.from(atob(saves28[district]),c=>c.charCodeAt(0))
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  saved28=new Uint8Array(await new Response(stream).arrayBuffer())
}
function signedDistrict28(district,check,click){
  const job=k=>game.readGame(F.JOB,-1,k)
  const berth=[F.WORLD_SEED,F.SYSTEM_ID,F.DOCKED,F.WORLD_DAY]
  const expected=berth.map(read),balance=read(F.CREDITS)
  check(journey.manual(saved28),'Load signed contract')
  check(berth.every((k,i)=>read(k)===expected[i]),'Same world, system, port and day')
  check(job(F.JOB_KIND)===F.JOB_URBAN&&job(F.JOB_DISTRICT)===district,'Signed v28 district')
  check(read(F.CREDITS)===balance+job(F.JOB_ADVANCE),'Advance paid once')
  click('#dock');click('#portOrders')
  check(document.querySelector('.jobPlace').innerText.includes(urbanAreas[district][0]),'Venue')
  check(!$('urbanDistrict')&&document.querySelector('.jobMain').innerText==='Высадиться','No picker')
}
void 0
