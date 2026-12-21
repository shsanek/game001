// Take one real source order, fly to the site, then use the visible
// movement, pickup, manifest, launch and receipt controls.
window.uiTest=(()=>{
  const trip=window.packTrip,cold=trip==='cold',reserve=trip==='reserve'
  const id=cold?F.STORY_SALT:F.STORY_WARDS
  const story=k=>storyRead(k,id),job=k=>game.readGame(F.JOB,-1,k)
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)
  const check=(ok,why)=>{if(!ok)throw Error(trip+' · '+why)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  const main=()=>click('.jobMain')
  function flight(){
    for(let i=0;i<200;i++){
      if(pending()>=0)check(ground.active&&game.act(F.AVOID),'Contact '+pending())
      if(!ship(F.UNDERWAY)){update();paint();return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,1800),'Flight')
      journey.checkpoint()
    }
    throw Error('Route stalled')
  }
  function arrive(){
    for(let leg=0;leg<8&&!read(F.PORT_OPEN);leg++){
      flight()
      click('#jobRoute')
    }
    check(read(F.PORT_OPEN)&&story(F.STORY_HERE),'Destination')
  }
  function settle(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<36;i++)tactical.tickEntry(.1,2)}
    finally{delete document.hidden}
    paint()
  }
  function until(actor,r){
    for(let i=0;i<30&&(read(F.ACTIVE)!==actor||read(F.ROUND)!==r);i++){
      check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Step')
      settle()
    }
    check(read(F.ROUND)===r&&read(F.ACTIVE)===actor,'Turn '+actor+' in '+r)
  }
  function walk(cell){
    const actor=read(F.ACTIVE)
    if(read(F.SELECTED)!==cell)tactical.select(cell)
    check(read(F.SELECTED)===cell,'Selection '+cell)
    click('#move')
    settle()
    check(game.readGame(F.UNIT,actor,F.CELL)===cell,'Movement '+cell)
  }
  function launch(stage){
    check(story(F.STORY_STAGE)===stage&&!document.querySelector('.storyOption'),'Premature choice')
    main();tactical.skipEntry();settle()
    check(supplyField()===stage&&!$('supplyLabel').hidden,'Markers')
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=cold?'13':reserve?'38':'26'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    flight();click('#dock')
    storyPlay29(game,F,id)
    const paid=read(F.REWARDS)
    paint();click('#portOrders');click('[data-story="'+id+'"]')
    main();main();arrive()
    if(cold){
      main()
      check(read(F.TRADE_LOAD)===1,'Purchase')
      yield 'cold-terms'
      launch(F.STORY_STAGE_COLD)
      until(2,1);walk(907)
      until(2,2);walk(949)
    }else{
      launch(F.STORY_STAGE_BEDS)
      if(reserve){
        click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
        check(read(F.OUTCOME)===F.VICTORY,'Village')
        click('#backToMap');click('#jobRoute')
        click('.clinicFork .storyOption:nth-child(3)')
        check(story(F.STORY_SUPPLY_VILLAGE)===2,'Village stock')
        main();arrive()
        yield 'reserve-terms'
        launch(F.STORY_STAGE_RESERVE)
        until(2,1);walk(554);until(2,2);walk(555)
      }else{
        until(2,1);walk(672)
        until(2,2);walk(712)
      }
    }
    check(job(F.SHUTTLE_ACTION)===F.JOB_PICKUP,'Primary')
    yield trip+'-site'
    click('#crateAction');click('#crateAction')
    check(job(F.SHUTTLE_CALLED)===2&&job(F.SHUTTLE_CARRIER)===2,'Pickup and call')
    check(journey.saveManual(),'Manual save')
    if(cold){
      walk(948);until(2,3);walk(1023)
      check(job(F.SHUTTLE_ACTION)===F.JOB_PICKUP,'Coolant')
      yield 'cold-second'
      click('#crateAction')
      check(story(F.STORY_SUPPLY_COUNT)===4&&$('supplyLabel').hidden,'Both nodes')
      until(2,4);walk(983)
      until(2,7)
      check(story(F.STORY_SUPPLY_COUNT)===3,'Partial lot')
    }else{
      until(2,3);walk(reserve?512:670)
      check(story(F.STORY_SUPPLY_COUNT)===1,'One crate')
    }
    check(job(F.SHUTTLE_ACTION)===F.JOB_LIFTOFF,'Boarding')
    click('#crateAction')
    if(cold||reserve)yield trip+'-load'
    click('#liftOff')
    check(read(F.OUTCOME)===F.VICTORY,'Victory')
    if(!reserve)yield trip+'-report'
    click('#backToMap')
    check(read(F.REWARDS)===paid,'Early payment')
    click('#jobRoute');arrive()
    if(!reserve){
      const options=document.querySelectorAll('.storyOption')
      check(options.length===2,'Available recipients')
      if(!cold)check(!document.querySelector('.clinicFork').innerText.includes('Оставить один ящик'),'No split')
      yield trip+'-fork'
      click('.storyOption:first-child')
      main();arrive()
    }
    const fee=story(F.STORY_PAY),sale=story(F.STORY_RESALE)
    check(fee===(cold?232:reserve?320:410),'Partial fee '+fee)
    main()
    check(read(F.REWARDS)===paid+fee&&story(F.STORY_PHASE)===(reserve?F.STORY_END_C:F.STORY_END_A),'Final receipt')
    check(storyRead(F.CLINIC_BEDS,F.STORY_WARDS)===(cold?3:2),'Beds')
    if(cold)check(read(F.TRADE_SALES)===sale&&sale===345,'Partial sale')
    yield trip+'-paid'
    main();click('#portBack');click('#leavePort')
    check(journey.loadManual()&&read(F.ROUND)===2&&job(F.SHUTTLE_CALLED)===2&&
      job(F.SHUTTLE_CARRIER)===2&&story(F.STORY_SUPPLY_EXTRA)>=0,'Restored action')
    settle()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#shuttlePanel,#shuttleManifest,#shuttleMarkers span,#shiftPanel,#shiftPin,.jobMain,#portScroll')){
      if(!el.clientWidth||el.closest('dialog:not([open])'))continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1,'Width '+name+' '+(el.id||el.className))
    }
    if($('portPanel').open)check($('portScroll').scrollHeight<=$('portScroll').clientHeight+1,'Overflow '+name)
    return {name,portraits:[]}
  }
})()
void 0
