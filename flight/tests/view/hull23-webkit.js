// Two independent routes, with the same title, manual save and report UI
// as the player. Time advances through the ordinary campaign commands.
window.uiTest=(()=>{
  const trip=window.packTrip,loss=trip==='loss'
  const check=(v,m)=>{if(!v)throw Error(trip+' · '+m)}
  const action=(...cmd)=>check(game.act(...cmd),'Command '+cmd)
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)
  const bytes=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  function click(selector){
    const b=document.querySelector(selector)
    check(b&&!b.disabled,'Disabled '+selector)
    b.scrollIntoView({block:'nearest'})
    const r=b.getBoundingClientRect()
    check(b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    b.click()
    paint()
  }
  function fly(){
    for(let i=0;i<80&&ship(F.UNDERWAY)&&pending()<0;i++){
      if(ship(F.PAUSED))action(F.PAUSE_FLIGHT)
      action(F.ADVANCE,3600)
      journey.checkpoint()
    }
    update()
    paint()
  }
  function manual(){
    check(journey.saveManual(),'Manual write')
    const copy=new WebAssembly.Instance(flightModule).exports
    check(restoreCampaignBytes(copy,journey.slots.loadManual()),'Manual load')
    check(bytes()===new Uint8Array(copy.memory.buffer,copy.savePtr(),copy.saveSize()).join(','),'Manual changed')
  }
  function finish(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<60;i++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    check(!tactical.playing,'Playback')
    paint()
  }
  function step(){
    check(read(F.AUTOMATIC)&&tactical.advance(F.AUTO_STEP),'Automatic step')
    finish()
  }
  function landing(){
    check($('boardingNotice').open&&defendingDeck(),'Briefing')
    click('#boardingStart')
    tactical.skipEntry()
    paint()
    check(!$('deckState').hidden&&!read(F.INFILTRATION),'Deck readout')
    for(let n=0;n<40&&read(F.AUTOMATIC);n++)step()
    camera.showMap()
  }
  function choice(retreat){
    click('#fightOptions')
    click(retreat?'#retreat':'#voyageAuto')
    check($('retreatPrompt').open&&!$('retreatHull').hidden,'Warning missing')
  }
  function commit(){
    click('#confirmRetreat')
    for(let i=0;i<300&&!read(F.OUTCOME);i++)step()
    check(!$('battleResult').hidden&&!$('reportHull').hidden,'Report missing')
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=loss?'23':'6'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    fly()
    click('#dock')
    click('#portShip')
    click('#hullInfirmary')
    click('#hullInstall')
    click('#shipClose')
    click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    click('.jobMain')
    click('.jobMain')
    fly()
    check($('boardingHull').innerText.includes('лазарет'),'No warning for ward')
    if(!loss)yield 'brief'
    landing()
    if(!loss)yield 'field'
    choice(loss)
    check($('retreatHull').innerText.includes('50/100'),'No retreat cost')
    if(!loss)yield 'auto'
    commit()
    check(read(F.OUTCOME)===(loss?F.RETREATED:F.VICTORY),'Unexpected result')
    const bill=loss?160:100
    check($('reportHull').innerText.includes(bill+' кр.'),'Repair costs')
    if(!loss)yield 'report'
    click('#backToMap')
    check(hullStatus(F.HULL_HP)===(loss?50:80)&&read(F.CAN_DEPART),'Broken ship should still fly')
    manual()
    action(F.SELECT,0)
    fly()
    click('#dock')
    if(!loss){
      click('#portShip')
      check($('hullWardState').innerText==='Повреждён','No failed module')
      yield 'ship'
      click('#shipWardTab')
      check($('wardBenefit').innerText.includes('60 кр.'),'Ward still advertises a bonus')
      yield 'ward'
      click('#shipHullTab')
      click('#hullToYard')
      check($('yardTerms').innerText.includes('1260 кр.'),'Wrong trade-in')
      yield 'yard'
      const before=bytes(),cash=read(F.CREDITS)
      click('#patchHull')
      yield 'confirm'
      click('#yardBack')
      check(bytes()===before,'Cancelled repair changed state')
      click('#patchHull')
      click('#yardAccept')
      check(hullStatus(F.HULL_HP)===100&&hullStatus(F.HULL_BILL)===60,'Partial repair')
      check($('yardTerms').innerText.includes('1300 кр.'),'Unchanged trade-in')
      click('#patchWard')
      click('#yardAccept')
      check(hullStatus(F.HULL_BILL)===0&&read(F.CREDITS)===cash-bill,'Double charged')
      yield 'paid'
      click('#shipClose')
      click('#leavePort')
      manual()
    }else{
      click('#leavePort')
      action(F.SELECT,3)
      fly()
      check($('boardingHull').innerText.includes('уничтожит корабль'),'Critical warning')
      yield 'danger'
      landing()
      check($('deckFailure').innerText.includes('потеря корабля'),'Critical forecast')
      yield 'field'
      const before=bytes()
      choice(false)
      check($('retreatHull').innerText.includes('завершит рейс'),'Auto risk')
      click('#cancelRetreat')
      check(bytes()===before,'Auto cancellation')
      choice(true)
      check($('retreatHull').innerText.includes('завершит рейс'),'Retreat risk')
      yield 'retreat'
      commit()
      check($('outcomeName').innerText==='Корабль потерян'&&$('toCrew').hidden,'Lost')
      yield 'wreck'
      click('#backToMap')
      check($('titleScreen').open&&$('titleContinue').disabled&&hullStatus(F.HULL_HP)===0,'Resumed wreck')
      yield 'menu'
      click('#titleSlots')
      click('#slotLoad')
      click('#slotLoad')
      check(!menu.active&&hullStatus(F.HULL_HP)===50&&read(F.CAN_DEPART),'Previous save lost')
    }
    paint()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#boardingNotice,.reportPanel,#shipDesk,#shipHull,#shipYard,#yardConfirm,#retreatPrompt')){
      if(!el.clientWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,
        'Overflow '+el.id+' '+el.className+' on '+name+' by '+(el.scrollHeight-el.clientHeight))
    }
    // Let WebKit decode the generated portraits before taking the snapshot.
    const portraits=[]
    for(const face of document.querySelectorAll('#participants .crewPortrait,#queue [data-actor],#turnFace,#autoFace')){
      const {x,y,width,height}=face.getBoundingClientRect()
      if(!width||!height||getComputedStyle(face).visibility!=='visible')continue
      const source=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      if(!source)continue
      const picture=new Image()
      picture.src=source[1]
      await picture.decode()
      if(face.matches('#participants .crewPortrait'))portraits.push([x,y,width,height])
    }
    if(name==='report'||name==='wreck')check(portraits.length===read(F.CREW_COUNT),'Report portraits')
    return {name:trip+'-'+name,portraits}
  }
})()
void 0
