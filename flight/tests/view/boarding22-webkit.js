// Same first bounty, two real flights: pursue the signal or keep course
// until the hunting ship makes contact. Each starts in a fresh WKWebView.
window.uiTest=(()=>{
  const trip=window.packTrip,pursue=trip==='pursuit'
  const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' '+message)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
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
  function finish(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<40;i++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    check(!tactical.playing,'Animation did not finish')
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=pursue?'5':'41'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<30&&ship(F.UNDERWAY);i++)advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    check($('portJobs').innerText.includes('При абордаже бой начнётся сразу'),'Missing terms')
    if(pursue)yield 'terms'
    click('.jobMain');click('.jobMain')
    let tracked=false
    for(let i=0;i<50&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(pursue&&fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      if(fleet(-1,F.FLEET_TRACK)===0)tracked=true
      advance()
    }
    check(tracked===pursue&&fleet(0,F.FLEET_STATE)===(pursue?F.PATROLLING:F.HUNTING),'Wrong pursuit')
    check(fleet(-1,F.FLEET_SITE)===F.DECK&&!!$('boardingNotice').open===pursue,'No boarding')
    check(!read(F.INFILTRATION)&&$('boardingApproach').hidden,'Unexpected approach')
    check(!$('boardingNotice').getAttribute('aria-describedby').includes('boardingApproach'),'Silent approach in accessible text')
    check(engagement(F.EN_OBJECTIVE)===1,'Missing objective')
    if(pursue)check($('boardingOrigin').innerText.includes('Маяк на борту.')&&$('navalRisk').innerText.includes('открытый бой'),'Missing briefing')
    else check(menu.naval.encounter&&defendingDeck(),'Automatic attack')
    yield 'brief'
    dock31(game,F,click)
    tactical.skipEntry();paint()
    check(read(F.ROUND)===1&&read(F.ACTIVE)===(pursue?2:12)&&read(F.SITE)===F.DECK,'Opening turn')
    check(!read(F.INFILTRATION)&&$('mapCaption').textContent==='Абордаж','Wrong state')
    check(read(F.BEACON_HOLDER)===(pursue?12:-1)&&read(F.BEACON_CELL)===cell(12),'Carrier visibility')
    check(journey.saveManual(),'Landing save')
    click('#fightHelp')
    check($('surveyGuide').offsetHeight&&!$('approachGuide').offsetHeight,'Guide')
    click('#closeGuide')
    camera.showMap()
    yield 'field'
    if(pursue){
      const target=cell(12)
      check(game.previewAttack(2,target),'First attack unavailable')
      const centre=k=>(game.readGame(F.TILE,cell(2),k)+game.readGame(F.TILE,target,k))/2
      camera.home(centre(F.X),centre(F.Z))
      camera.scale(Math.min(96,innerWidth/15)/camera.zoom)
      click('#orders [data-order="1"]')
      if(read(F.SELECTED)!==target)tactical.select(target)
      paint()
      check(!$('move').disabled&&!$('route').innerText.includes('Тревога'),'Unexpected alarm '+$('route').innerText)
      yield 'aim'
      click('#move')
      finish()
      check(read(F.ATTEMPTS)===1&&read(F.ROUND)===1&&!read(F.INFILTRATION),'First salvo')
      yield 'shot'
    }else{

      check(read(F.ACTIVE)===12&&tactical.advance(F.AUTO_STEP),'Pirate turn')
      finish()
      check(game.readGame(F.LOG,0,F.AI_INTENT)===F.INTENT_CARRY&&read(F.ROUND)===1,'Bounty AI')
      check(read(F.BEACON_CELL)===cell(12)&&read(F.BEACON_CELL)===555,'New beacon position')
      click('#results')
      check($('battleLog').innerText.includes('Уносит маяк в укрытие'),'Missing log entry')
      yield 'beacon'
      click('#results')
      for(let n=0;n<6 && read(F.AUTOMATIC);n++){check(tactical.advance(F.AUTO_STEP),'End pirate turn');finish()}
    }
    check(!read(F.INFILTRATION)&&!$('error').textContent,'After action')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name:trip+'-'+name,portraits:[]}
  }
})()
void 0
