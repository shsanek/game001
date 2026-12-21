// One isolated WKWebView per route. The host reloads each final screen.
window.uiTest=(()=>{
  const trip=window.packTrip,removed=trip==='removed',upgrade=trip==='upgrade'
  const incoming=trip==='incoming',fail=trip==='failed'
  const fleet=(i,k)=>game.readGame(F.FLEET,i,k)
  const pending=()=>fleet(-1,F.FLEET_PENDING)
  const chance=()=>game.readGame(F.CLOAK,F.PW_CLOAK,F.CLOAK_CHANCE)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' · '+message)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function advance(ticks=3600){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
    check(game.act(F.ADVANCE,ticks),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=incoming?'4':fail?'5':'11'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<30&&ship(F.UNDERWAY);i++)advance()
    click('#dock')
    if(removed||upgrade){
      click('#portShip')
      click('#hullToYard')
      click('#yardRig')
      click('#rigCloak')
      click(removed?'#rigRemove':'#rigThree')
      check($('rigSpecs').innerText.includes('68%')&&$('rigSpecs').innerText.includes(removed?'0%':'84%'),'Quote')
      check(chance()===68,'Preview changed ship')
      yield 'quote'
      click('#rigAccept')
      check(chance()===(removed?0:84),'Installation')
      click('#shipClose')
    }
    click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    click('.jobMain');click('.jobMain')
    for(let i=0;i<60&&fleet(0,F.FLEET_VISIBLE)!==1;i++)advance()
    check(fleet(0,F.FLEET_STATE)===F.PATROLLING&&pending()<0,'Signal')
    if(!incoming){
      click('#jobRoute')
      advance(40)
      check(fleet(-1,F.FLEET_TRACK)===0&&pending()<0&&!menu.naval.active&&!$('boardingNotice').open,'Pursuit')
      check($('pirateOrder').innerText.includes(removed?'Модуль маскировки снят':'обнаружат с'),'Scanner')
      check(!$('message').textContent.includes('Дождитесь патруля'),'Stale pursuit order')
      check(journey.save()&&journey.saveManual(),'Pursuit save')
      if(trip==='pursuit'||removed||upgrade)yield 'chart'
      if(trip==='pursuit')return
    }
    for(let i=0;i<60&&pending()<0;i++)advance()
    check(pending()===0&&engagement(F.EN_OBJECTIVE)===1,'Beacon')
    if(!incoming&&!removed){
      const choice=()=>check($('boardingNotice').open&&!$('approachNaval').hidden&&
        $('boardingStart').innerText==='Скрытная стыковка · '+chance()+'%'&&$('openNaval').innerText==='Атаковать','Choice')
      choice()
      check($('dockingField').innerText.includes('МВт')&&$('navalRisk').innerText.includes('маяка'),'Risk')
      yield 'choice'
      if(trip==='covert'||fail){
        click('#boardingCrew')
        check(!game.act(F.INTERCEPT),'Roster bypass')
        click('#crewDone')
        choice()
      }
      click(trip==='attack'?'#openNaval':'#boardingStart')
    }
    check(!$('boardingNotice').open&&!game.act(F.INTERCEPT),'Repeated approach')
    if(trip==='covert'||upgrade){
      check(tactical&&!menu.naval.active&&!read(F.INFILTRATION)&&read(F.ROUND)===1&&read(F.SITE)===F.DECK,'Open deck')
      tactical.skipEntry()
      camera.showMap()
      check(journey.save()&&journey.saveManual(),'Deck save')
      yield 'deck'
    }else{
      check(menu.naval.encounter&&engagement(F.EN_RESULT)===F.NAV_LIVE&&game.readNaval(0,0,F.NAV_PAUSED),'Automatic battle')
      check(defendingDeck()===(incoming||removed),'Initiator')
      check(journey.saveManual(),'Battle save')
      yield 'duel'
    }
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL')
    for(const node of document.querySelectorAll('#boardingNotice,#boardingNotice button,#rigShop,#rigShop button,#rigShop>div')){
      if(!node.offsetWidth)continue
      check(node.scrollWidth<=node.clientWidth+1&&node.scrollHeight<=node.clientHeight+1,'Clipped '+node.id)
    }
    return {name:trip+'-'+name,portraits:[]}
  }
})()
void 0
