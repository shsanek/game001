// Offscreen WKWebView. Run with the roleui18-webkit suite in webkit.m.
// End inside a live campaign so the harness also reloads the pinned order.
window.uiTest=(()=>{
  let scene='boot'
  function check(condition,message){if(!condition)throw Error(innerWidth+' · '+scene+' · '+message)}
  const get=selector=>document.querySelector(selector)
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  function wearer(kind){
    for(let id=0;id<read(F.CREW_COUNT);id++)if(game.itemInfo(id,F.MODULE,F.KIND)===kind)return id
    check(false,'Missing module '+kind)
  }
  function click(selector){
    const el=get(selector)
    check(el&&!el.disabled,'Disabled '+selector)
    const r=el.getBoundingClientRect()
    check(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    el.click()
    paint()
  }
  function change(selector,value,event='change'){
    const el=get(selector)
    el.value=value
    el.dispatchEvent(new Event(event,{bubbles:true}))
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Flight stalled')
    journey.checkpoint()
    update()
    paint()
  }
  function turn(round,id){
    for(let i=0;i<100&&(read(F.ACTIVE)!==id||read(F.ROUND)!==round);i++)
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Next turn')
    check(read(F.ACTIVE)===id&&read(F.ROUND)===round,'Missed turn '+round+' / '+id)
    tactical.update()
    tactical.locate()
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    check(read(F.DISTRICT_LAYOUT)===19,'Training layout')
    const hidden=get('#queue .unseen')
    check(hidden&&hidden.disabled&&!hidden.querySelector('.role-icon,[data-actor]'),'Hidden role')
    yield 'training'
    click('#orders [data-order="2"]')
    check(game.actionInfo(F.SELF_TARGET)===1,'Missing preview')
    yield 'wall'
    click('#move')
    check(unit(0,F.PROTECTION)===30&&unit(1,F.PROTECTION)===15,'Field')
    tactical.tickEntry(.1,10)
    click('#queue [data-unit="1"]')
    check($('details').innerText.includes('Заслон +15'),'Source')
    yield 'covered'
    click('#targetFace')
    yield 'profile'
    click('#statusPanel [data-dismiss]')
    click('#inHand')
    yield 'gear'
    click('#closeGear')
    turn(1,wearer(F.MOD_GLINT))
    click('#orders [data-order="1"]')
    check($('orders').innerText.includes('2–6'),'Ranged label')
    yield 'ranged'
    turn(1,wearer(F.MOD_WHIP))
    click('#orders [data-order="3"]')
    check(game.actionInfo(F.SELF_TARGET)===1,'Third action preview')
    yield 'counter'
    click('#resume')
    click('#titleNew')
    change('#worldSeed','42','input')
    click('#originSettlers')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<9&&read(F.DOCKED)!==0;i++)advance()
    click('#dock')
    click('#portHire')
    check(get('.candidateRole').innerText.includes('гекс'),'Hire card')
    if(game.readGame(F.APPLICANT,0,F.COMBAT_ROLE)===F.ROLE_RANGED)
      check(get('.candidateRole').innerText.includes('2–'),'Minimum range')
    yield 'hire'
    click('#portBack')
    click('#portMarket')
    change('.exchangeSide .stockFilter','reach')
    click('.shopList [aria-label*="Пика"]')
    check(get('.shopInfo').innerText.includes('−15'),'Pike')
    yield 'shop'
    click('.stockClose')
    change('.exchangeSide .stockFilter','guard')
    click('.shopList [aria-label*="Щит"]')
    yield 'shield'
    click('#portBack')
    click('#leavePort')
    click('#descend')
    check(journey.pursue(0),'Pursuit')
    for(let i=0;i<9&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++)advance()
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.DISTRICT_LAYOUT)===19,'Campaign layout')
    const guard=wearer(F.MOD_GUARD),pike=wearer(F.MOD_PIKE)
    turn(2,guard)
    const guardName=$('turnName').innerText
    check(guardName,'Guard name')
    click('#orders [data-order="2"]')
    click('#move')
    for(let i=0;i<15;i++)tactical.tickEntry(.1,4)
    check(unit(pike,F.GUARD_SOURCE)===guard&&unit(pike,F.PROTECTION)===15,'Campaign cover')
    turn(3,pike)
    click('#orders [data-order="1"]')
    const foe=Array.from({length:read(F.UNITS)},(_,id)=>id).find(id=>{
      const cell=unit(id,F.CELL)
      return id>=read(F.BATTLE_LIMIT)&&cell>=0&&game.readGame(F.TILE,cell,F.VISIBLE)&&
        game.hexDistance(unit(pike,F.CELL),cell)===2
    })
    check(foe!==undefined,'No visible target at distance two')
    tactical.focus(foe)
    paint()
    check(read(F.SELECTED)===unit(foe,F.CELL)&&!$('move').disabled,'Unconfirmed target')
    check(game.actionInfo(F.REACH_CELL)===unit(guard,F.CELL),'Bridge')
    check($('details').innerText.includes('Через союзника · '+guardName),'Path description')
    check($('details').innerText.includes('Выпад 52%'),'Odds')
    yield 'reach'
    click('#targetFace')
    yield 'odds'
    click('#statusPanel [data-dismiss]')
    check(journey.saveManual(),'Manual slot')
    tactical.update()
    paint()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    scene=name
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const visible=selector=>Array.from(document.querySelectorAll(selector)).filter(el=>el.clientWidth)
    for(const el of visible('#commandDeck,#actionBar,#inHand,#orders,#orders button,#intent,#details,#route,#roleHint,#portScroll,.candidateList,.candidateKit,#portNotice,.locker,.shopHeading,.shopInfo,#statusPanel')){
      check(el.scrollWidth<=el.clientWidth+1,'Width '+(el.id||el.className)+' '+el.scrollWidth+' / '+el.clientWidth)
      if(!el.matches('.shopInfo,#statusPanel'))check(el.scrollHeight<=el.clientHeight+1,'Height '+(el.id||el.className)+' '+el.scrollHeight+' / '+el.clientHeight)
    }
    const portraits=[]
    await Promise.all(visible('#turnFace,.statusFace,.candidateHead .candidateFace').map(async el=>{
      const source=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(source,'portrait')
      const picture=new Image()
      picture.src=source[1]
      await picture.decode()
      const {x,y,width,height}=el.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }))
    return {name,portraits}
  }
})()
void 0
