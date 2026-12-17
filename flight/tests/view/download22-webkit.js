// A new campaign and real port, movement and payout controls in offscreen
// WebKit. Save in mid-transfer, collect the fee, then restore for reload.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    button.click()
    paint()
  }
  function arrive(seed){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint()
      update()
      paint()
    }
    click('#dock')
    click('#portOrders')
    click('[data-job="'+F.JOB_DOWNLOAD+'"]')
    check($('portJobs').innerText.includes('Скопировать журнал смены'),'Posting')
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
    if(window.packTrip==='pause'){
      arrive(9)
      click('.jobMain')
      click('.jobMain')
      tactical.skipEntry()
      settle()
      for(const cell of [124,123,85]){walk(cell);step()}
      walk(165)
      click('#plugIn')
      for(let i=0;i<30&&(read(F.ACTIVE)!==2||job(F.DATA_PROGRESS)<1);i++)step()
      walk(166)
      step()
      for(let i=0;i<30&&(read(F.ACTIVE)!==2||read(F.ROUND)!==4);i++)step()
      check(job(F.DATA_HOLDER)===-1&&job(F.DATA_PROGRESS)===1&&job(F.DATA_WAVE)===2,'Paused')
      check($('transferGoal').textContent.includes('Пауза')&&journey.saveManual(),'Pause indicator and save')
      tactical.reveal(165,true)
      yield 'paused'
      walk(165)
      check(job(F.DATA_HOLDER)===2&&job(F.DATA_CONNECTED)&&$('plugIn').hidden,'Recovered')
      for(let i=0;i<40&&!read(F.OUTCOME);i++)step()
      check(read(F.OUTCOME)===F.VICTORY,'Recovered victory')
      click('#backToMap')
      check(journey.loadManual()&&job(F.DATA_HOLDER)===-1&&job(F.DATA_PROGRESS)===1,'Paused reload')
      settle()
      return
    }
    arrive(13)
    const before=read(F.CREDITS)
    yield 'posting'
    click('.jobMain')
    const total=job(F.JOB_TOTAL),due=job(F.JOB_DUE)
    check(job(F.JOB_ACTION)===F.JOB_LAND,'Signed')
    click('.jobMain')
    check(tactical,'Battle')
    tactical.skipEntry()
    settle()
    check(job(F.DATA_CELL)===871&&job(F.DATA_PROGRESS)===0,'Fresh terminal')
    yield 'landing'
    for(const cell of [907,906,790]){walk(cell);step()}
    walk(871)
    check(!$('plugIn').hidden,'Link control')
    yield 'terminal'
    click('#plugIn')
    check(job(F.DATA_WAVE)===1,'Wave after link')
    for(let i=0;i<80&&(!read(F.OUTCOME))&&(job(F.DATA_PROGRESS)<2||read(F.AUTOMATIC));i++)step()
    check(job(F.DATA_PROGRESS)===2&&job(F.DATA_HOLDER)===2,'50%')
    check(journey.saveManual(),'Manual save')
    tactical.reveal(871,true)
    yield 'holding'
    for(let i=0;i<80&&!read(F.OUTCOME);i++)step()
    check(read(F.OUTCOME)===F.VICTORY&&job(F.DATA_PROGRESS)===4,'Victory')
    check($('outcomeName').textContent.includes('Данные')&&$('outcomeSummary').textContent.includes(due),'Payout')
    $('outcomeForces').open=true
    yield 'copied'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    click('.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    yield 'paid'
    click('#portBack')
    click('#portBack')
    check(journey.loadManual()&&job(F.DATA_PROGRESS)===2,'Restored')
    check(job(F.DATA_HOLDER)===2&&job(F.DATA_WAVE)===1&&job(F.DATA_ETA)===1,'Restored wave')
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
    for(const el of document.querySelectorAll('#transferPanel,#transferMarkers span,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.matches('#transferMarkers span')||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
