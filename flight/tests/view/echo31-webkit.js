// Real job receipt, live landing buttons, movement and tactical actions.
// Restoring the manual slot returns to the field before the decision.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const air=window.packTrip==='air',tape=window.packTrip==='tape',late=window.packTrip==='late'
  const papers=!air&&!tape,id=papers?F.STORY_DEBT:F.STORY_ECHO
  const get=k=>storyRead(k,id),job=k=>game.readGame(F.JOB,-1,k)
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
    for(let i=0;i<100;i++){
      if(journey.pending())check(ground.active&&game.act(F.AVOID),'Intercept')
      if(!ship(F.UNDERWAY)&&read(F.DESTINATION)<0){atlas.sync();update();paint();return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,1800),'Travel')
      journey.checkpoint()
    }
    throw Error('Route stalled')
  }
  function arrive(){
    for(let leg=0;leg<12&&!read(F.PORT_OPEN);++leg){
      flight()
      click('#jobRoute')
    }
    check(read(F.PORT_OPEN)&&get(F.STORY_HERE),'No destination')
  }
  function settle(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<30;i++)tactical.tickEntry(.1,2)}
    finally{delete document.hidden}
    paint()
  }
  function until(test){
    for(let i=0;i<90&&!test()&&!read(F.OUTCOME);i++){
      check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Step')
      settle()
    }
    check(test(),'Unexpected stop at '+read(F.ROUND))
  }
  function move(round,cell){
    until(()=>read(F.ROUND)===round&&read(F.ACTIVE)===0)
    tactical.select(cell)
    check(read(F.SELECTED)===cell,'Selection '+cell)
    click('#move')
    settle()
    check(game.readGame(F.UNIT,0,F.CELL)===cell,'Movement '+cell)
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=papers?'17':'88'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    flight();click('#dock')
    storyPlay29(game,F,id)
    click('#leavePort');journey.save();update();paint();click('#dock')
    const earned=read(F.REWARDS)
    click('#portOrders');click('[data-story="'+id+'"]')
    main();main();arrive()
    if(!papers){
      main();tactical.skipEntry();settle()
      click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
      check(read(F.OUTCOME)===F.VICTORY,'Studio')
      click('#backToMap');click('#jobRoute')
      check(get(F.STORY_RESULT)===32&&document.querySelectorAll('.storyOption').length===2,'Choice')
      if(air)yield 'choice'
      click(tape?'.storyOption:last-child':'.storyOption:first-child')
      if(air){main();arrive()}
    }
    const kind=air?F.STORY_STAGE_AIR:tape?F.STORY_STAGE_TAPE:F.STORY_STAGE_PAPERS
    check(get(F.STORY_STAGE)===kind&&get(F.STORY_HERE)===1,'Field')
    if(!late)yield air?'antenna':tape?'vault':'archive'
    main();tactical.skipEntry();settle()
    if(air){
      move(1,280);move(2,399);click('#plugIn')
      until(()=>job(F.DATA_PROGRESS)===2&&!read(F.AUTOMATIC))
      check(journey.saveManual()&&$('transferPercent').textContent==='66%','Save broadcast')
      tactical.reveal(399,true)
      yield 'broadcast'
      click('#fightOptions');click('#retreat')
      check($('retreatDetail').textContent.includes('66%'),'Progress in warning')
      click('#confirmRetreat');settle()
      until(()=>read(F.OUTCOME)>0)
      check(read(F.OUTCOME)===F.RETREATED&&$('outcomeSummary').innerText.includes('66%'),'Interrupted')
      yield 'fragment'
      click('#backToMap')
      check(get(F.STORY_PHASE)===F.STORY_LOST&&get(F.STORY_AIR_PERCENT)===66&&read(F.REWARDS)===earned,'Lost')
      click('#journal')
      click('#records .jobRoad+.jobHistory summary')
      check($('records').innerText.includes('66%'),'Log')
      yield 'log'
      click('#journal')
      check(journey.loadManual()&&job(F.DATA_PROGRESS)===2,'Resume');settle()
      until(()=>read(F.OUTCOME)>0)
    }else{
      if(papers){
        move(1,554)
        check($('crateAction').textContent==='Сверить номер','Index')
        if(!late)yield 'index'
        click('#crateAction');settle()
        check(job(F.SHUTTLE_CARRIER)===-1&&job(F.SHUTTLE_CRATE)===437&&get(F.DEBT_PROOF)===0,'Find file')
        move(2,437)
      }else{move(1,514);move(2,555)}
      click('#crateAction');settle()
      check(job(F.SHUTTLE_CARRIER)===0&&journey.saveManual(),'Take')
      if(!late)yield papers?'file':'tape'
      click('#crateAction');settle()
      move(3,papers?473:512)
      if(late)until(()=>read(F.ROUND)===7&&!read(F.AUTOMATIC))
      click('#crateAction')
      check($('shuttleManifest').open&&!$('shuttleLoad').textContent.includes('Мембраны'),'Manifest')
      if(late)yield 'wet'
      click('#liftOff');settle()
    }
    check(read(F.OUTCOME)===F.VICTORY&&read(F.REWARDS)===earned,'Before payment')
    yield air?'sent':tape?'extracted':late?'copy':'deed'
    click('#backToMap')
    check(read(F.REWARDS)===earned,'No automatic payment')
    arrive()
    if(papers){
      const picks=document.querySelectorAll('.storyOption')
      check(picks.length===(late?1:2)&&picks[picks.length-1].innerText.includes('ссуду'),'Eligible deals')
      yield late?'clerk':'deals'
      click('.storyOption');main();arrive()
    }
    main()
    check(read(F.REWARDS)===earned+(air?620:tape?940:late?320:80),'Reward')
    check(get(F.STORY_PHASE)===(tape||late?F.STORY_END_B:F.STORY_END_A),'Closing')
    yield air?'heard':tape?'silenced':late?'loan':'seller'
    main();click('#portBack');click('#leavePort')
    if(!air){
      check(journey.loadManual()&&job(F.SHUTTLE_CARRIER)===0&&get(F.STORY_STAGE)===kind,'Reload in field')
      settle()
    }
  }
  const run=scenes()
  return async()=>{
    let next
    try{next=run.next()}catch(e){throw Error(e+' '+e.stack)}
    const {value:name,done}=next
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    if($('portPanel').open){
      const scroll=$('portScroll')
      check(scroll.scrollWidth<=scroll.clientWidth+1&&scroll.scrollHeight<=scroll.clientHeight+1,'Port overflow '+name)
    }
    return {name,portraits:[]}
  }
})()
void 0
