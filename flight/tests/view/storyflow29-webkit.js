// Earn the lead in a normal raid, read the follow-up, and move real
// operators onto the studio terminal. The test only advances the clock
// and skips camera transitions in this offscreen view.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k),echo=k=>storyRead(k,F.STORY_ECHO)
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
      if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
        if(ground.active)check(game.act(F.AVOID),'Wildlife')
        else{
          update();paint();dock31(game,F,click)
          tactical.skipEntry();paint()
          click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
          check(read(F.OUTCOME)===F.VICTORY,'Boarding')
          click('#backToMap')
        }
        continue
      }
      if(!ship(F.UNDERWAY)){update();paint();return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,1800),'Travel')
      journey.checkpoint()
    }
    throw Error('Route stalled')
  }
  function arrive(){
    main()
    for(let leg=0;leg<12&&!read(F.PORT_OPEN);++leg){
      flight()
      click('#jobRoute')
    }
    check(read(F.PORT_OPEN)&&echo(F.STORY_HERE),'No destination')
  }
  function settle(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<24;i++)tactical.tickEntry(.1,2)}
    finally{delete document.hidden}
    paint()
  }
  function step(){
    check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Step')
    settle()
  }
  function walk(cell){
    tactical.select(cell)
    check(read(F.SELECTED)===cell,'Selection '+cell)
    click('#move')
    settle()
    check(game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)===cell,'Movement '+cell)
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='5'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    flight();click('#dock');click('#portOrders')
    check(!document.querySelector('[data-story]'),'Unsolicited follow-up')
    click('#portBack');click('#leavePort')
    signedJob31(F.JOB_DOWNLOAD,check,click)
    const source=job(F.JOB_ID),total=job(F.JOB_TOTAL)
    main()
    if(ground.active){
      click('#jobRoute')
      flight()
      click('#jobRoute')
    }
    tactical.skipEntry();settle()
    click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY&&$('outcomeSummary').innerText.includes('Сев'),'Discovery in the field')
    yield 'discovery'
    click('#backToMap');click('#jobRoute')
    if(ground.active){flight();click('#jobRoute')}
    check($('portJobs').innerText.includes('Сев')&&!echo(F.STORY_OFFERED),'No early claim')
    main()
    check(echo(F.STORY_SOURCE)===source&&read(F.REWARDS)===total,'Missing receipt')
    check(document.querySelectorAll('[data-story]').length===1,'Duplicate lead')
    click('[data-story="'+F.STORY_ECHO+'"]')
    check(document.querySelector('.jobSituation').innerText.includes('Выгрузка'),'Missing source')
    yield 'offer'
    main();arrive()
    check(echo(F.STORY_STAGE)===F.STORY_STAGE_ECHO&&!document.querySelector('.storyOption'),'No early fork')
    yield 'studio'
    main();tactical.skipEntry();settle()
    check(job(F.DATA_CELL)===635&&job(F.JOB_DURATION)===3,'Studio terminal')
    for(const to of [592,591,515,594,633,558,-1,-1]){
      if(to>=0)walk(to)
      step()
    }
    walk(635)
    click('#plugIn')
    for(let i=0;i<30&&(!job(F.DATA_PROGRESS)||read(F.AUTOMATIC));++i)step()
    check(job(F.DATA_PROGRESS)===1&&journey.saveManual(),'Hold')
    tactical.reveal(635,true)
    yield 'holding'
    for(let i=0;i<50&&!read(F.OUTCOME);++i)step()
    check(read(F.OUTCOME)===F.VICTORY&&job(F.DATA_PROGRESS)===3,'Recording')
    check($('outcomeName').innerText.includes('Запись')&&!$('outcomeSummary').innerText.includes('-1'),'Wrong terms')
    yield 'captured'
    click('#backToMap');click('#jobRoute')
    if(ground.active){flight();click('#jobRoute')}
    check(echo(F.STORY_RESULT)===32&&document.querySelectorAll('.storyOption').length===2,'Fork')
    yield 'fork'
    click('.storyOption')
    arrive()
    check(echo(F.STORY_STAGE)===F.STORY_STAGE_AIR,'Airwaves')
    main();tactical.skipEntry();settle()
    click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY&&job(F.DATA_PROGRESS)===3,'Transmission')
    click('#backToMap');click('#jobRoute')
    check(echo(F.STORY_AIR_PERCENT)===100&&read(F.REWARDS)===total,'Full transmission')
    main()
    check(echo(F.STORY_PHASE)===F.STORY_END_A&&read(F.REWARDS)===total+620,'Closing payment')
    yield 'paid'
    main();click('#portBack');click('#leavePort')
    check(journey.loadManual()&&job(F.DATA_PROGRESS)===1&&echo(F.STORY_RESULT)===31,'Mid-battle reload')
    settle()
  }
  const run=scenes()
  return async()=>{
    await prepareJob31(F.JOB_DOWNLOAD)
    const {value:name,done}=run.next()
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
