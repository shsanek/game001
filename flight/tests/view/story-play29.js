// Use the same signed commission in WebKit and the packaged Wasm tests.
// The caller starts at the counter. No edited saves, resources or victories.
function storyPlay29(game,F,story,requestedKind){
  const read=k=>game.readGame(F.GAME,0,k),ship=k=>game.readGame(F.SHIP,0,k)
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const act=(...args)=>{if(!game.act(...args))throw Error('Rejected '+args)}
  const battle=()=>{
    if(!game.voyageAuto()||read(F.OUTCOME)!==F.VICTORY)throw Error('Defeat '+story+' · '+read(F.OUTCOME))
    act(F.RETURN_CREW)
  }
  function advance(){
    if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
      if(read(F.GROUND_PLANET)>=0)act(F.AVOID)
      else {dock31(game,F);battle()}
    }else{
      if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
      act(F.ADVANCE,1800)
    }
  }
  function sail(uid){
    if(read(F.PORT_OPEN))act(F.PORT,0)
    if(read(F.SYSTEM_ID)!==(uid>>16)){
      act(F.TRANSFER,uid>>16)
      for(let i=0;i<100&&read(F.DESTINATION)>=0;++i)advance()
    }
    const n=uid&255
    if(read(F.DOCKED)!==n)act(F.SELECT,n)
    for(let i=0;i<125&&read(F.DOCKED)!==n;++i)advance()
    act(F.PORT,1)
  }
  const kind=requestedKind??[F.JOB_HUNT,F.JOB_DELIVERY,F.JOB_DOWNLOAD,F.JOB_SHIFT,F.JOB_SHUTTLE,F.JOB_SALVAGE][story]
  const order=job(F.JOB_ID,kind)
  act(F.JOB_ORDER,F.JOB_ACCEPT,order)
  if(kind===F.JOB_HUNT){
    act(F.PORT,0)
    for(let i=0;i<100&&!job(F.JOB_RETURNING);i++){
      if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0){
        const id=job(F.JOB_TARGET)&255
        if(game.readGame(F.FLEET,id,F.FLEET_VISIBLE)){
          if(game.readGame(F.FLEET,-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
        }else if(!i)act(F.COURSE,Math.round(job(F.JOB_X)*1000),Math.round(job(F.JOB_Z)*1000))
      }
      advance()
    }
    sail(job(F.JOB_GOAL))
  }else if(kind===F.JOB_DELIVERY)sail(job(F.JOB_GOAL))
  else if(kind===F.JOB_ARCHIVE){
    sail(job(F.JOB_GOAL))
    act(F.JOB_ORDER,F.JOB_COLLECT,order)
    sail(job(F.JOB_GOAL))
  }else{
    surfaceLeg30(game,F)
    act(F.JOB_ORDER,F.JOB_LAND,order)
    battle()
    surfaceLeg30(game,F,true)
    act(F.PORT,1)
  }
  if(kind===F.JOB_SALVAGE)for(let i=0;i<3;i++)
    if(job(F.SALVAGE_HOLD)&(1<<i))act(F.JOB_ORDER,F.JOB_SCRAP_SELL,order,i)
  act(F.JOB_ORDER,F.JOB_CLAIM,order)
  return order
}

// Both WebKit and Node dispatch cases use public ship controls only.
// Keep station and pre-flight orders at the original counter.
function surfaceLeg30(game,F,back=false){
  const read=k=>game.readGame(F.GAME,0,k),ship=k=>game.readGame(F.SHIP,0,k)
  const job=k=>game.readGame(F.JOB,-1,k)
  if((job(F.JOB_TARGET)>>8&255)!==F.URBAN_PAD)return
  const send=(...args)=>{if(!game.act(...args))throw Error('Rejected '+args)}
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
  if(read(F.PORT_OPEN))send(F.PORT)
  if(back)send(F.SELECT,0)
  else{
    send(F.DESCEND)
    send(F.COURSE,...[F.JOB_X,F.JOB_Y,F.JOB_Z].map(k=>Math.round(job(k)*1e6)))
  }
  for(let i=0;i<80&&(ship(F.UNDERWAY)||pending());i++){
    if(pending())send(F.AVOID)
    else{
      if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,1800)
    }
  }
  if(back)send(F.ASCEND)
  if(job(F.JOB_ACTION)!==(back?F.JOB_CLAIM:F.JOB_LAND))throw Error('No action at destination')
}

// Bridge earlier tactical regressions through a real campaign encounter.
// A failed stealth attempt and an incoming attack both need a physical
// docking. In WebKit, leave the encounter through the actual result button.
function dock31(game,F,click,render){
  const read=k=>game.readGame(F.GAME,0,k)
  const result=()=>game.readGame(F.ENCOUNTER,0,F.EN_RESULT)
  const check=(ok,step)=>{if(!ok)throw Error('Docking '+step+' world '+read(F.WORLD_SEED))}
  if(result()!==F.NAV_LIVE){
    const radio=game.readGame(F.FLEET,game.readGame(F.FLEET,-1,F.FLEET_PENDING),F.FLEET_BOARDING)===1
    if(click)click(radio?'#openNaval':'#boardingStart')
    else check(game.act(radio?F.OPEN_NAVAL:F.INTERCEPT),'entry')
  }
  if(result()===F.NAV_LIVE){
    const order=(cmd,a=0)=>check(game.navalOrder(cmd,a,0),'order '+cmd)
    order(F.NAV_PRIORITY,F.PW_CLOAK)
    if(!game.readPower(0,0,F.PW_CLOAK_REASON))order(F.NAV_CLOAK,1)
    order(F.NAV_BOARD)
    order(F.NAV_PAUSE)
    for(let i=0;i<180&&result()===F.NAV_LIVE;i++)check(game.navalStep(1000),'advance')
    check(result()===F.NAV_BOARDED,'outcome '+result())
    if(click){(render||paint)();click('#nhReturn')}
    else check(game.act(F.END_NAVAL,F.NAV_BOARDED),'landing')
  }
  check(read(F.SCENARIO)===F.TACTICAL,'tactical')
}
