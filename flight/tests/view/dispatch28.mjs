// Take an ordinary direct route to a suitable port. Every retry starts
// a fresh voyage. No edits to saves, patrols, travel clocks or supplies.
export function dispatchPort(g,F,seed,district,origin=F.START_FOUNDERS){
  // A district can exist without a current request. Sample independent
  // voyages instead of camping indefinitely in a peaceful settlement.
  for(let offset=0;offset<32;offset++){
    const order=findDispatch(g,F,seed+1024*offset,district,origin)
    if(order)return order
  }
  throw Error('Could not reach district '+district+' from '+seed)
}
function findDispatch(g,F,seed,district,origin){
  const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
  const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
  const send=(cmd,a=0)=>{if(g.act(cmd,a,0,0)!==1)throw Error('Rejected '+[cmd,a,seed,district])}
  const tick=()=>{if(ship(F.PAUSED))send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600)}
  function visit(system){
    if(!g.startCampaign(seed,origin))throw Error('Launch '+seed)
    if(system){
      send(F.TRANSFER,system)
      for(let n=0;n<40&&read(F.DESTINATION)>=0;++n)tick()
    }
    if(read(F.SYSTEM_ID)!==system)throw Error('Transfer '+system)
  }
  visit(0)
  for(let system=0;system<read(F.SYSTEMS);system++){
    const state=g.readGame(F.SYSTEM,system,F.WAR_STATE)
    if(!state&&[1,2,3,6].includes(district))continue
    if(system)visit(system)
    let retry=false
    for(const port of [0,1,3,4,5,7]){
      const mask=g.readGame(F.TILE,port,F.WAR_DISTRICTS)
      if(!(mask&(1<<district)))continue
      if(retry)visit(system)
      retry=true
      if(pending())continue
      send(F.SELECT,port)
      for(let n=0;n<40&&!pending()&&ship(F.UNDERWAY);++n)tick()
      if(pending()||read(F.DOCKED)!==port)continue
      send(F.PORT,1)
      // Camp in port using actual rations and payroll.
      for(let day=0;day<16&&!read(F.UNPAID)&&!read(F.HUNGER);day++){
        for(const kind of [F.JOB_DOWNLOAD,F.JOB_SHUTTLE])if(g.readGame(F.JOB,kind,F.JOB_DISTRICT)===district)
          return {system,port,mask,kind,day:read(F.WORLD_DAY)}
        send(F.PORT)
        send(F.CAMP)
        while(read(F.CAMP_TICKS)&&!pending())tick()
        if(pending())break
        send(F.PORT,1)
      }
    }
  }
}
