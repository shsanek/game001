// Offscreen WKWebView. Two contracts in the same world, from the title
// through the actual tactical buttons, a fitting or sale and a manual slot.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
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
    click('.jobSpecial summary')
    click('[data-job="6"]')
    check($('portJobs').innerText.includes('Право на лом'),'Posting')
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
  function until(actor,round){
    for(let i=0;i<100&&(read(F.ACTIVE)!==actor||read(F.ROUND)!==round);i++)step()
    check(read(F.ROUND)===round&&read(F.ACTIVE)===actor,'Turn '+actor+' in '+round)
  }
  function* scenes(){

    const core=window.packTrip==='core',part=core?2:0
    arrive(1)
    const before=read(F.CREDITS)
    if(!core)yield 'posting'
    click('.jobMain')
    const total=job(F.JOB_TOTAL)
    check(job(F.JOB_ACTION)===F.JOB_LAND,'Signed')
    click('.jobMain')
    check(tactical,'Battle')
    tactical.skipEntry()
    settle()
    check(job(F.SALVAGE_CELL,0)===514&&job(F.SALVAGE_CELL,2)===599,'Board plan')
    if(!core){
      yield 'landing'
      click('#scrapRadio')
      check($('scrapList').open&&!$('scrapSplit').hidden,'Offer')
      yield 'radio'
      click('#scrapSplit')
      check(job(F.SALVAGE_PACT)===1,'Split')
      walk(514)
      check(job(F.SALVAGE_ACTION)===F.JOB_STRIP,'Med station')
      yield 'strip'
      click('#scrapAct')
      check(job(F.SALVAGE_CARRIER,0)===2,'Part carrier')
      until(12,1)
      const pump=job(F.SALVAGE_CELL,1)
      check(pump>=0,'Loose pump')
      step()
      check(job(F.SALVAGE_CARRIER,1)===-2&&job(F.SALVAGE_CELL,1)===-3,'Rival loading')
      camera.centre(pump,true)
      camera.scale(innerWidth>720?.77:.68)
      camera.pan(-innerWidth*.11,0)
      yield 'pump'
      until(2,2)
      check(job(F.SALVAGE_HOLD,1)===2,'Rival deposit')
      walk(512)
    }else{
      until(0,1)
      walk(554)
      until(0,2)
      walk(558)
      until(0,3)
      walk(599)
      check(job(F.SALVAGE_ACTION)===F.JOB_STRIP,'Air')
      yield 'core'
      click('#scrapAct')
      check(job(F.SALVAGE_PACT)<0&&job(F.SALVAGE_CARRIER,2)===0,'Dispute')
      walk(560)
      until(0,4)
      walk(556)
      until(0,5)
      walk(513)
      until(0,6)
      walk(512)
      yield 'dispute'
    }
    check(job(F.SALVAGE_ACTION)===F.JOB_STOW,'Unload')
    click('#scrapAct')
    check(job(F.SALVAGE_ACTION)===F.JOB_DEPART,'Return')
    check(journey.saveManual(),'Manual slot')
    click('#scrapAct')
    check($('scrapList').open&&!$('scrapLeave').hidden,'Crew')
    if(!core)yield 'aboard'
    click('#scrapLeave')
    check(read(F.OUTCOME)===F.VICTORY&&$('outcomeSummary').textContent.includes('Скат'),'Result')
    if(core)yield 'rivals'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM&&document.querySelector('.jobMain').disabled,'Cargo secured')
    yield core?'sell':'fit'
    click(core?'#sellPart2':'#fitPart0')
    check(!job(F.SALVAGE_HOLD)&&!document.querySelector('.jobMain').disabled,'Part spent')
    if(!core)check(game.readGame(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED),'Fitted')
    if(!core)yield 'installed'
    click('.jobMain')
    check(read(F.CREDITS)===before+total+(core?740:0)&&job(F.JOB_ID)<0,'Money')
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&job(F.SALVAGE_ACTION)===F.JOB_DEPART,'Restored')
    check(job(F.SALVAGE_HOLD)===(1<<part),'Restored part')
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
    for(const el of document.querySelectorAll('#scrapPanel,#scrapList,#scrapMarks span,.scrapPay,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.matches('#scrapMarks span')||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
