// The same contracts, maps, crews and camera positions. Only helm,
// shields and fire orders differ before actual manual docking.
window.uiTest=(()=>{
  const trip=window.packTrip,pursue=['enemy','starboard'].includes(trip)
  const engine=['intact','stern'].includes(trip)
  const seed=pursue||engine?11:4
  let flight
  const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const n=(k,i=0,g=0)=>game.readNaval(i,g,k)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' '+message)}
  const order=(code,a=0,b=0)=>check(game.navalOrder(code,a,b),'Naval command '+code)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Flight stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    // Already signed in the first port, before local patrols changed.
    // Depart and fly the entire approach, duel and boarding on this build.
    check(journey.manual(flight),'Signed flight')
    check(read(F.WORLD_SEED)===seed&&read(F.DOCKED)===0,'Berth')
    check(game.readGame(F.JOB,-1,F.JOB_KIND)===F.JOB_HUNT,'Contract')
    paint()
    click('#dock');click('#portOrders')
    click('.jobMain')
    for(let i=0;i<50&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(pursue&&fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check(engagement(F.EN_OBJECTIVE)===1&&defendingDeck()!==pursue,'Contact')
    if(pursue)click('#openNaval')
    check(menu.naval.encounter&&n(F.NAV_PAUSED),'Live encounter')
    click('#nhAuto') // hold fire for boarding, order single shots on attack
    const [throttle,centre,ahead]={
      clean:[0,17.5,15],left:[.5,2.5,20],right:[0,13.5,25],
      enemy:[0,1,20],starboard:[-.3,2,5],intact:[1,0,0],stern:[-.3,7.5,20]
    }[trip]
    order(F.NAV_RUDDER,1)
    order(F.NAV_THROTTLE,throttle)
    if(!pursue)order(F.NAV_SHIELD,engine?F.NAV_BOW:F.NAV_STERN,85)
    if(trip==='intact'){
      order(F.NAV_PRIORITY,F.PW_CLOAK)
      order(F.NAV_CLOAK,1)
    }
    order(F.NAV_PAUSE)
    for(let step=0;step<110&&!n(F.NAV_CAN_DOCK);step++){
      if(step===centre*2)order(F.NAV_RUDDER)
      if(step===ahead*2)order(F.NAV_THROTTLE,1)
      if(pursue)for(let k=0;k<4;k++)if(!n(F.NAV_REASON,0,k))order(F.NAV_FIRE,k)
      check(game.navalStep(500),'Time')
    }
    check(n(F.NAV_CAN_DOCK),'Docking')
    const holes=[0,1,2,3].map(g=>n(F.NAV_BREACH,+pursue,g))
    const [index,minimum]={clean:[0,0],left:[3,80],right:[1,49],enemy:[0,0],starboard:[1,85],intact:[0,0],stern:[2,53]}[trip]
    check(minimum?holes[index]>minimum:holes.every(x=>!x),'Sector '+holes)
    paint()
    click('#navalPause')
    click('#nhSave')
    check(journey.slots.hasManual,'Manual slot')
    click('#nhAction')
    check($('nhConfirm').open&&n(F.NAV_PAUSED),'Confirmation')
    click('#nhAccept')
    check(n(F.NAV_RESULT)===F.NAV_BOARDED,'Outcome')
    click('#nhReturn')
    check(tactical&&read(F.SITE)===F.DECK&&read(F.ROUND)===1&&!read(F.INFILTRATION),'Open deck')
    tactical.skipEntry()
    for(let i=0;i<4;i++)check(game.readGame(F.BREACH,i,F.DECK_SECTOR)===holes[i],'Wrong hull')
    const row=game.readGame(F.BREACH,0,F.DECK_KEEL)
    const centreCell=row*read(F.COLUMNS)+6
    function frame(angle){
      camera.home(tile(centreCell,F.X),tile(centreCell,F.Z))
      camera.rotate(angle)
      camera.scale(innerHeight/20/camera.zoom)
      tacticalTime=1.6
      paint()
    }
    frame(-.15)
    yield 'deck'
    if(engine){
      // A real survey. Nia takes the pipe on her second turn and
      // approaches the drive without changing the map or fog mask.
      function complete(){
        Object.defineProperty(document,'hidden',{value:false,configurable:true})
        try{for(let i=0;i<40;i++)tactical.tickEntry(.1,1)}
        finally{delete document.hidden}
        check(!tactical.playing,'Transit')
        paint()
      }
      function waitTurn(round){
        for(let i=0;i<50&&(read(F.ACTIVE)!==2||read(F.ROUND)!==round);i++){
          check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Turn')
          complete()
        }
        check(read(F.ROUND)===round&&read(F.ACTIVE)===2,'Turn '+round)
      }
      function walk(to){
        camera.centre(to)
        tactical.select(to)
        paint()
        check(read(F.SELECTED)===to&&game.routeInfo(0,F.PATH_STEPS)>0,'Path '+to)
        click('#move')
        complete()
        check(game.readGame(F.UNIT,2,F.CELL)===to,'Arrival '+to)
      }
      waitTurn(1)
      walk(746)
      waitTurn(2)
      check(game.readGame(F.PIPE,0,F.PIPE_EXIT)===829,'Hatch')
      click('#orders [aria-keyshortcuts="U"]')
      complete()
      click('#move')
      complete()
      check(game.readGame(F.UNIT,2,F.CELL)===829,'Transit')
      walk(793)
      waitTurn(3)
      walk(638)
      waitTurn(4)
      walk(562)
      check(tile(601,F.VISIBLE)&&tile(601,F.DISTRICT_ZONE)===F.BAY_DRIVE,'Drive visibility')
      check((game.readGame(F.BREACH,F.PW_DRIVE,F.DECK_PART)>28)===(trip==='stern'),'Drive damage')
      camera.home(tile(601,F.X),tile(601,F.Z))
      camera.rotate(-.27)
      camera.scale(innerHeight/13/camera.zoom)
      tacticalTime=1.6
      paint()
      yield 'drive'
      journey.save()
      return
    }
    frame(Math.PI-.15)
    yield 'reverse'
    frame(-.15)
    const actor=read(F.ACTIVE),cell=game.readGame(F.UNIT,actor,F.CELL)
    const xy=[F.X,F.Y].map(axis=>game.projectHex(cell,axis,...camera.view))
    check(tactical.pick(...xy)===cell,'Actor picking')
    if(!read(F.AUTOMATIC)){
      let destination=-1
      for(let d=0;d<6;d++){
        const next=game.neighbor(cell,d)
        if(tile(next,F.COVER)===F.OPEN&&tile(next,F.OCCUPANT)===-1&&tile(next,F.VISIBLE)){
          destination=next
          break
        }
      }
      check(destination>=0,'Adjacent destination')
      tactical.select(destination)
      check(read(F.SELECTED)===destination,'Selection')
      paint()
      check(game.routeInfo(0,F.PATH_STEPS)>0,'Path')
      yield 'path'
    }
    journey.save()
  }
  const run=scenes()
  return async()=>{
    if(!flight){
      const data=Uint8Array.from(atob(flights31[seed]),c=>c.charCodeAt(0))
      const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
      flight=new Uint8Array(await new Response(stream).arrayBuffer())
    }
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name:trip+'-'+name,portraits:[]}
  }
})()
void 0
