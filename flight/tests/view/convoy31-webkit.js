// Four independent departures. Preserve one live turn, continue through
// the receipt, then restore that turn via the real manual slot.
window.uiTest=(()=>{
  const trip=window.packTrip,crash=trip==='crash',mine=trip==='mine',filters=trip==='filters'
  const id=crash||filters?F.STORY_CONVOY:F.STORY_SHAFT
  const story=k=>storyRead(k,id),job=k=>game.readGame(F.JOB,-1,k)
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)
  const check=(ok,why)=>{if(!ok)throw Error(trip+' · '+why)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    check(button.contains(hit),'Covered '+selector+' by '+hit?.id+' '+[r.x,r.y,r.width,r.height])
    button.click()
    paint()
  }
  const main=()=>click('.jobMain')
  function flight(){
    for(let i=0;i<200;i++){
      if(pending()>=0){
        if(!ground.active){
          check(filters&&story(F.STORY_PHASE)===F.STORY_RIGHT,'Patrol '+pending())
          update();paint()
          dock31(game,F,click,paint)
          return
        }
        check(game.act(F.AVOID),'Pack')
      }
      if(filters&&story(F.STORY_PHASE)===F.STORY_RIGHT){
        const band=story(F.STORY_GOAL)&255
        if(game.readGame(F.FLEET,band,F.FLEET_VISIBLE)&&game.readGame(F.FLEET,-1,F.FLEET_TRACK)!==band){
          check(game.act(F.PURSUE,band),'Pursuit')
        }
      }
      if(!ship(F.UNDERWAY)){update();paint();return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,1800),'Flight')
      journey.checkpoint()
    }
    throw Error('Route stalled')
  }
  function arrive(){
    for(let leg=0;leg<8&&!read(F.PORT_OPEN)&&!tactical;leg++){
      flight()
      if(!tactical)click('#jobRoute')
    }
    check(!!tactical||read(F.PORT_OPEN)&&story(F.STORY_HERE),'Destination')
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
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=mine?'12':trip==='proof'?'4':'11'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    flight();click('#dock')
    storyPlay29(game,F,id)
    const paid=read(F.REWARDS)
    paint();click('#portOrders')
    click('[data-story="'+id+'"]')
    main();main();arrive()
    if(crash)yield 'fork'
    click('.storyOption:nth-child('+(crash||mine?1:2)+')')
    main();arrive()
    if(mine){
      const tape=document.querySelector('.jobReceipt').innerText.split(' · ').slice(1).reverse().join(' · ')
      const i=Array.from(document.querySelectorAll('.storyRadio button')).findIndex(b=>b.innerText===tape)
      check(i>=0,'Signal')
      click('.storyRadio button:nth-child('+(i+1)+')')
      yield 'shaft'
    }
    if(!filters)main()
    check(tactical&&convoyStage(),'Missing landing')
    tactical.skipEntry();settle()
    if(crash){
      until(2,1);walk(826)
      until(1,1);walk(825)
      until(0,1);walk(787)
      until(2,2);walk(868)
      until(1,2);walk(827)
      until(0,2);walk(828)
      check(story(F.STORY_RESCUE_LOAD)===9&&job(F.SHUTTLE_ACTION)===F.JOB_PICKUP,'All pods')
      yield 'pods'
      click('#crateAction');click('#crateAction')
      check(job(F.SHUTTLE_CALLED)===2,'Beacon')
      yield 'beacon'
    }else if(mine){
      until(2,1);click('#shiftLocate');walk(job(F.SHIFT_LOWER))
      check(job(F.SHIFT_ACTION)===F.JOB_SHIFT_POWER,'Power')
      click('#shiftAction')
      until(0,1);click('#catwalk');click('#shiftLocate');walk(job(F.SHIFT_UPPER))
      check(job(F.SHIFT_ACTION)===F.JOB_SHIFT_LIFT,'Lift')
      yield 'lift'
      click('#shiftAction')
      until(0,2);walk(job(F.SHIFT_UPPER)+4)
      check(job(F.SHIFT_WORKERS)===job(F.SHIFT_UPPER)+4,'Follow')
      yield 'escort'
    }else if(filters){
      until(2,1);walk(554)
      until(2,2);walk(job(F.SHUTTLE_CRATE))
      click('#crateAction');click('#crateAction')
      check(job(F.SHUTTLE_CALLED)===2&&read(F.SITE)===F.DECK,'Locker')
      yield 'filters'
    }else{
      check(job(F.JOB_DURATION)===8,'Archive window')
      until(2,1)
      yield 'proof'
    }
    const turn=read(F.ROUND),expected=story(F.STORY_RESCUE_LOAD)
    check(journey.saveManual(),'Manual save')
    if(mine){
      until(0,3);click('#shiftLocate');walk(job(F.SHIFT_EXIT))
      check(job(F.SHIFT_ACTION)===F.JOB_SHIFT_EXIT&&story(F.STORY_RESCUE_LOAD)===6,'All workers')
      click('#shiftAction')
    }else{
      click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    }
    const n=story(F.STORY_RESCUE_LOAD)
    check(read(F.OUTCOME)===F.VICTORY&&n===(mine?6:crash?9:filters?4:1),'Saved '+n)
    check(!$('outcomeSummary').innerText.includes('-1'),'Invalid invoice')
    if(crash||filters)yield trip+'-return'
    click('#backToMap')
    check(read(F.REWARDS)===paid&&story(F.STORY_RESCUE_LOAD)===n,'Deferred settlement')
    click('#jobRoute');arrive()
    const pay=story(F.STORY_PAY)
    main()
    check(story(F.STORY_PHASE)===(mine||crash?F.STORY_END_A:F.STORY_END_B)&&read(F.REWARDS)===paid+pay,'Receipt')
    if(mine||trip==='proof')yield trip+'-paid'
    main();click('#portBack');click('#leavePort')
    check(journey.loadManual()&&story(F.STORY_RESCUE_LOAD)===expected&&read(F.ROUND)===turn,'Saved turn')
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
