// Real file URL and isolated storage. The host reloads each final screen.
window.uiTest=(()=>{
  const trip=window.packTrip,irt=trip==='irt',pursue=trip==='pursuit'
  const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
  const n=k=>game.readNaval(0,0,k)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' '+message)}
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
    $('worldSeed').value=irt?'2':pursue?'11':'4'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    if(irt){
      click('#overview')
      click('#journal')
      click('#records [data-band="13"]')
      for(let i=0;i<60&&fleet(-1,F.FLEET_PENDING)<0;i++)advance()
      check($('irtRadio').open,'Call')
      yield 'radio'
      click('#irtClash')
    }else{
      click('#firstPort')
      for(let i=0;i<30&&ship(F.UNDERWAY);i++)advance()
      click('#dock');click('#portOrders')
      click('[data-job="'+F.JOB_HUNT+'"]')
      click('.jobMain');click('.jobMain')
      for(let i=0;i<50&&fleet(-1,F.FLEET_PENDING)<0;i++){
        if(pursue&&fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
        advance()
      }
      check(engagement(F.EN_OBJECTIVE)===1,'Missing objective')
    }
    check(defendingDeck()!==pursue,'Initiator')
    if(pursue||irt){
      check(!!$('boardingNotice').open&&!$('approachNaval').hidden,'No distant contact')
      check($('boardingStart').hidden===irt,'Docking after a hail')
      if(pursue)check($('navalRisk').textContent.includes('маяка'),'Missing warning')
      const distance=String(engagement(F.EN_DISTANCE)/10).replace('.',',')+' км'
      check($('navalRisk').textContent.includes('Начальная дистанция '+distance+'.'),'Initial distance')
      yield 'brief'
      click('#openNaval')
      check($('navalTarget').textContent===distance,'Marker differs from briefing')
    }else{
      check(!$('boardingNotice').open&&!game.act(F.INTERCEPT),'Automatic engagement')
      yield 'attack'
    }
    check(menu.naval.encounter&&n(F.NAV_PAUSED)&&!$('nhSave').hidden,'Live encounter')
    check(!$('nhSheet').open&&$('nhGrid').contains($('nhFeed3')),'Missing live bus')
    const feed=$('nhFeed3'),weights=()=>[F.PW_DRIVE,F.PW_CAPACITOR,F.PW_SHIELD].map(id=>game.readPower(0,id,F.PW_DISTRIBUTION)).join()
    feed.value='27'
    feed.dispatchEvent(new Event('input',{bubbles:true}))
    paint()
    check(game.readPower(0,F.PW_CAPACITOR,F.PW_DISTRIBUTION)===27,'Weapon allocation')
    const split=weights()
    click('#nhFirst'+F.PW_CLOAK)
    if(trip==='escape')click('#nhBoost'+F.PW_DRIVE)
    check(!$('nhSheet').open&&n(F.NAV_PAUSED),'Sheet or running')
    click('#nhCloak')
    if(!irt)check($('nhRisk').innerText.includes('маяка'),'No beacon risk on the bridge')
    check($('nhInitiative').innerText.includes(pursue?'Атака':irt?'Ирт':'Пираты'),'Missing attacker')
    const escape=trip==='escape'
    click(escape?'#nhCoast':'#nhAhead')
    const steer=type=>dispatchEvent(new KeyboardEvent(type,{code:irt?'KeyA':'KeyD'}))
    steer('keydown')
    const rudder=n(F.NAV_RUDDER_SET),throttle=n(F.NAV_THROTTLE_SET)
    check(rudder===(irt?-1:1)&&throttle===(escape?0:1),'Manual input')
    click('#navalPause')
    check(game.navalStep(824),'Step')
    click('#navalPause')
    const yaw=n(F.NAV_YAW)
    check(yaw*rudder>0&&!n(F.NAV_RUDDER_SET),'Pause keeps momentum only')
    steer('keyup')
    check(n(F.NAV_PAUSED)&&game.readPower(0,0,F.PW_HIDDEN),'Cloak')
    if(escape){
      click('#nhRefill')
      check(game.readPower(0,0,F.PW_CHARGING)===1,'Set manual charge')
    }
    const shields=()=>[0,1,2,3].map(g=>{
      const value=+$('nhSector'+g).value
      check(Math.round(game.readPower(0,g,F.PW_SHARE)*100)===value,'Stale shield slider')
      return value
    }).join()
    for(const [g,value] of [[F.NAV_BOW,0],[F.NAV_STERN,0],[F.NAV_RIGHT,63]]){
      const slider=$('nhSector'+g)
      slider.value=value
      slider.dispatchEvent(new Event('input',{bubbles:true}))
      paint()
    }
    check(shields()==='0,63,0,37','Set opposite shields')
    click('#nhSave')
    check(journey.slots.hasManual,'Save')
    yield 'pause'
    if(pursue){
      const paused=localStorage.getItem('astera.stellar.manual')
      click('#navalExit')
      check(!menu.naval.active&&$('titleVoyage').textContent.includes('Бой кораблей'),'Suspend')
      click('#titleNaval')
      click('#navalPause')
      game.navalStep(800)
      click('#navalExit')
      check(localStorage.getItem('astera.stellar')===paused,'Drill overwrote campaign')
      click('#titleContinue')
      check(menu.naval.encounter&&n(F.NAV_MODE)===F.NAV_HELM&&n(F.NAV_PAUSED),'Resume')
      check(game.readPower(0,0,F.PW_HIDDEN),'Lost cloak')
      check(!n(F.NAV_RUDDER_SET)&&n(F.NAV_YAW)===yaw&&n(F.NAV_THROTTLE_SET)===throttle,'Resumed steering')
      check(weights()===split&&$('nhFeed3').value==='27','Changed resumed shares')
      check(shields()==='0,63,0,37','Changed resumed shields')
      yield 'resumed'
      return
    }
    click('#navalPause')
    steer('keydown')
    // Match the heading by hand. The two targets approach from
    // opposite sides. Coasting cloaked is enough to lose pursuit.
    check(game.navalStep(1000)&&game.navalStep(irt?676:476),'Turn')
    steer('keyup')
    const ready=escape?F.NAV_CAN_LEAVE:F.NAV_CAN_DOCK
    for(let i=0;!n(ready)&&i<160;i++)check(game.navalStep(100),'Sail')
    paint()
    check(n(ready)&&n(F.NAV_RESULT)===F.NAV_LIVE&&!n(F.NAV_PAUSED),'Manual finish window')
    click('#nhAction')
    check($('nhConfirm').open&&n(F.NAV_PAUSED),'Confirmation does not hold time')
    if(escape)check($('nhTerms').innerText.includes('Маяк будет потерян'),'Missing beacon warning')
    else check($('nhTerms').innerText.includes('нашу палубу'),'Missing defence warning')
    yield 'confirm'
    click('#nhAccept')
    check(n(F.NAV_RESULT)===(escape?F.NAV_ESCAPED:F.NAV_BOARDED),'Wrong outcome')
    check(!$('nhResult').hidden&&$('nhAgain').hidden,'Campaign outcome')
    yield 'outcome'
    click('#nhReturn')
    if(trip==='escape'){
      check(!menu.active&&!tactical&&fleet(-1,F.FLEET_PENDING)<0,'Did not disengage')
      check(hullStatus(F.HULL_BILL)>0&&game.readGame(F.JOB,-1,F.JOB_ID)<0,'Wear and objective')
      click('#journal')
      check($('records').innerText.includes('Маяк потерян'),'Missing log')
      yield 'record'
      click('#records [data-chart="load"]')
      check(menu.naval.encounter&&n(F.NAV_PAUSED)&&Math.abs(n(F.NAV_SECONDS)-.82)<1e-8,'Manual restore')
      check(weights()===split&&$('nhFeed3').value==='27','Changed manual shares')
      check(game.readPower(0,0,F.PW_CHARGING)===1&&$('nhRefill').getAttribute('aria-pressed')==='true','Lost manual charge')
      check(n(F.NAV_MODE)===F.NAV_DRIFT&&!n(F.NAV_RUDDER_SET)&&n(F.NAV_YAW)===yaw&&n(F.NAV_THROTTLE_SET)===throttle,'Lost coast and helm')
      check(shields()==='0,63,0,37','Changed manual shields')
      yield 'restored'
    }else{
      check(tactical&&read(F.SITE)===F.DECK&&read(F.ROUND)===1&&!read(F.INFILTRATION),'Open deck')
      tactical.skipEntry()
      camera.showMap()
      yield 'deck'
    }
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
