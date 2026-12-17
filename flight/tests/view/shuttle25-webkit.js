// A new campaign and real port, movement and payout controls in offscreen
// WebKit. Run direct extraction and a second pickup after a carrier casualty.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k)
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
    click('[data-job="'+F.JOB_SHUTTLE+'"]')
    check($('portJobs').innerText.includes('Вывезти фильтры на челноке'),'Posting')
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
    const direct=window.packTrip==='flight'
    arrive(3)
    const before=read(F.CREDITS)
    if(direct)yield 'posting'
    click('.jobMain')
    const total=job(F.JOB_TOTAL),due=job(F.JOB_DUE)
    check(job(F.JOB_ACTION)===F.JOB_LAND,'Signed')
    click('.jobMain')
    check(tactical,'Battle')
    tactical.skipEntry()
    settle()
    check(job(F.SHUTTLE_CRATE)===667&&job(F.SHUTTLE_CALLED)===0,'Fresh warehouse')
    if(direct)yield 'landing'
    until(0,1)
    walk(706)
    until(0,2)
    if(direct)yield 'find'
    walk(667)
    check(job(F.SHUTTLE_ACTION)===F.JOB_PICKUP,'Ready for pickup')
    click('#crateAction')
    check(job(F.SHUTTLE_CARRIER)===0&&job(F.SHUTTLE_ACTION)===F.JOB_CALL,'Carrier')
    click('#crateAction')
    check(job(F.SHUTTLE_CALLED)===2&&!job(F.SHUTTLE_READY),'Call')
    if(direct){
      yield 'call'
      click('#crewAboard')
      check($('liftOff').disabled&&$('shuttleCrew').innerText.includes('Вне зоны'),'Early departure blocked')
      click('#backToWarehouse')
      walk(744)
      step()
      check(job(F.SHUTTLE_READY)&&job(F.SHUTTLE_INSIDE)===7,'Arrival')
      camera.home(game.readGame(F.TILE,job(F.SHUTTLE_PAD),F.X)-2.5,game.readGame(F.TILE,job(F.SHUTTLE_PAD),F.Z)-(innerWidth>850?3.1:1))
      camera.scale(Math.min(innerWidth/25,innerHeight/19)/camera.zoom)
      yield 'shuttle'
    }else{
      until(1,8)
      check(job(F.SHUTTLE_CARRIER)===-1&&job(F.SHUTTLE_CRATE)===667&&job(F.SHUTTLE_READY),'Dropped')
      yield 'dropped'
      walk(706)
      until(1,9)
      walk(667)
      click('#crateAction')
      check(job(F.SHUTTLE_CARRIER)===1,'Second carrier')
      walk(744)
      check(job(F.SHUTTLE_INSIDE)===6,'Two aboard')
    }
    check(journey.saveManual(),'Manual save')
    click('#crateAction')
    check($('shuttleManifest').open&&!$('liftOff').disabled&&$('shuttleLoad').innerText.includes('на борту'),'Manifest')
    yield direct?'manifest':'recovered'
    click('#liftOff')
    check(read(F.OUTCOME)===F.VICTORY&&game.readGame(F.UNIT,12,F.HP)>0,'Escaped live guard')
    check($('outcomeName').textContent.includes('Груз')&&$('outcomeSummary').textContent.includes(due),'Payout')
    if(direct){
      $('outcomeForces').open=true
      yield 'success'
    }
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    click('.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    if(direct)yield 'paid'
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&job(F.SHUTTLE_ACTION)===F.JOB_LIFTOFF,'Restored')
    check(job(F.SHUTTLE_CARRIER)===(direct?0:1)&&job(F.SHUTTLE_CALLED)===2,'Restored carrier')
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
    for(const el of document.querySelectorAll('#shuttlePanel,#shuttleManifest,#shuttleMarkers span,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.matches('#shuttleMarkers span')||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
