// Real market, boarding and pointer selection in the packaged offscreen game.
window.uiTest=(()=>{
  const tile=(p,k)=>game.readGame(F.TILE,p,k)
  const field=k=>game.readGame(F.ACTION,0,k)
  function check(ok,why){if(!ok)throw Error(why)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
    button.click()
    paint()
  }
  function* arrive(seed,city){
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
    const index=read(F.CARGO_COUNT)
    click('#portMarket')
    click('.shopList [aria-label*="Д-1"]')
    const info=document.querySelector('.shopInfo')
    check(info.innerText.includes('Россыпь')&&info.innerText.includes('120°'),'Card '+info.innerText)
    const select=document.querySelector('.compareMember select')
    select.value='2'
    select.dispatchEvent(new Event('change',{bubbles:true}))
    if(window.packTrip==='ally')yield 'market'
    click('.shopActions button:nth-child(2)')
    const serial=game.readGame(F.CARGO,index,F.SERIAL)
    check(serial>=2**31&&$('kitInfo').innerText.includes('Россыпь'),'Preview D-1')
    click('#kitApply')
    check(game.personItem(2,F.MODULE,F.SERIAL)===serial,'Fit D-1')
    click('#crewBack')
    click('#portBack')
    click('#portOrders')
    click('[data-job="'+(city?F.JOB_SHUTTLE:F.JOB_SALVAGE)+'"]')
    click('.jobMain')
    click('.jobMain')
    if(city){
      for(let i=0;i<24;i++)ground.track(.1)
      paint()
      click('#jobRoute')
      for(let i=0;i<80;i++){
        if($('boardingNotice').open)click('#boardingAvoid')
        if(!ship(F.UNDERWAY))break
        if(ship(F.PAUSED))click('#pause')
        check(game.act(F.ADVANCE,1800),'Ground flight')
        journey.checkpoint()
        paint()
      }
      journey.arrived()
      for(let i=0;i<24;i++)ground.track(.1)
      paint()
      click('#jobRoute')
      check(read(F.URBAN_KIND)>=0,'City')
    }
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
  function tap(id){
    const x=game.projectHex(id,F.X,...camera.view)
    const y=game.projectHex(id,F.Y,...camera.view)
    check(document.elementFromPoint(x,y)===canvas,'Covered hex '+id)
    const hit=tactical.pick(x,y)
    check(hit===id,'Pick '+id+' got '+hit)
    const p={clientX:x,clientY:y,isPrimary:true,button:0,pointerId:85}
    // Offscreen WebKit cannot capture a hardware pointer.
    canvas.setPointerCapture=()=>{}
    try{canvas.onpointerdown(p);canvas.onpointerup(p)}finally{delete canvas.setPointerCapture}
    paint()
    check(read(F.SELECTED)===id,'Select '+id)
  }
  function* scenes(){
    const ally=window.packTrip==='ally',city=window.packTrip==='city'
    yield* arrive(ally?372:city?26:325,city)
    tactical.skipEntry()
    settle()
    if(city){
      for(const [i,n] of [356,242,206,210,135,139,140].entries()){until(2,i+1);walk(n)}
      until(2,8)
    }else if(ally)until(2,7)
    else{until(2,1);walk(398);until(2,2)}
    const from=ally?551:city?181:399,dest=ally?630:city?260:401
    walk(from)
    camera.home(tile(from,F.X)+.7,tile(from,F.Z)+(city?1.05:.4))
    camera.scale(Math.min(96,innerWidth/14)/camera.zoom)
    paint()
    const ammo=game.readGame(F.UNIT,2,F.CHARGES)
    check($('orders').innerText.includes('Россыпь'),'Weapon '+$('orders').innerText)
    click('#orders [data-order="1"]')
    tap(dest)
    const details=$('details').innerText
    check(details.includes('120°')&&details.includes(ally?'Свои 1':city?'мощь 70%':'проход 25%'),'Aim '+details)
    check($('move').innerText===(ally?'Рискнуть':'Атаковать'),'Warn')
    check(document.querySelectorAll('.sectorList span').length===(city?1:2),'Envelope')
    check(journey.save()&&journey.saveManual(),'Store aim')
    yield window.packTrip
    click('#move')
    settle()
    check(game.readGame(F.UNIT,2,F.CHARGES)===ammo-1,'Single charge')
    check(field(F.VICTIM)===(ally?0:city?12:13),'Last ray '+field(F.VICTIM))
    check(journey.save()&&journey.saveManual(),'Store result')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('.shopInfo,.shopActions,.shopActions button,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1,'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    for(const el of document.querySelectorAll('#commandDeck,#actionBar,#inHand,#orders,#orders button,#scrapAct,#intent,#details,#route')){
      if(!el.clientWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'Clipping '+(el.id||el.innerText)+' '+name+' '+[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
    }
    return {name,portraits:[]}
  }
})()
void 0
