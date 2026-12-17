// Real standalone page, nonpersistent WebKit. All movement goes through
// the canvas pointer handler or the confirmation button.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function tick(count=64){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<count;i++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    paint()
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
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }

  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  function inspect(id,angle=.06,scale=11.4){
    camera.home(tile(id,F.X),tile(id,F.Z))
    camera.rotate(angle)
    camera.scale(Math.min(96,innerWidth/scale)/camera.zoom)
    paint()
  }
  function preview(id){
    tap(id)
    check(!$('move').disabled,'Unavailable '+id+' '+$('details').innerText+' '+$('route').innerText)
    check($('details').scrollHeight<=$('details').clientHeight+1,'Vertical overflow')
    check($('intent').scrollWidth<=$('intent').clientWidth+1,'Horizontal overflow')
  }
  function exercise(seed,land=false){
    click('#chooseMap')
    click(land?'#landSites button':'#shipSites button:nth-child(2)')
    $('fieldSeed').value=String(seed)
    $('fieldSeed').oninput()
    $('approachLayout').checked=false
    $('approachLayout').onchange()
    click('#beginMap')
    tactical.skipEntry()
    check(read(F.ACTIVE)===0,'Exercise start')
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    exercise(12)
    inspect(513)
    preview(513)
    click('#move')
    tick()
    inspect(474,.14,10)
    preview(474)
    check($('move').innerText==='Открыть'&&$('route').innerText.includes('2 ОД'),'Open button')
    yield 'panel'
    click('#move')
    tick(4)
    yield 'sliding'
    tick()
    check(tile(475,F.COVER)===F.OPEN,'Door shut')
    preview(475)
    yield 'threshold'
    click('#cancelOrder')
    preview(474)
    check($('move').innerText==='Закрыть','Close button')
    click('#move')
    tick()
    check(tile(475,F.COVER)===F.HIGH_COVER,'Door open')
    exercise(236,true)
    inspect(670)
    preview(670)
    click('#move')
    tick()
    for(let i=0;i<24&&read(F.ACTIVE)!==9;i++){
      if(read(F.AUTOMATIC))check(tactical.advance(F.AUTO_STEP),'Automatic')
      else click('#endTurn')
      tick()
    }
    check(read(F.ACTIVE)===9&&cell(0)===670,'Firing position')
    inspect(631,.03,13)
    preview(631)
    check($('details').innerText.includes('Свои № 1')&&$('details').innerText.includes('Враги № 2'),'Friendly warning '+$('details').innerText)
    yield 'risk'
    click('#cancelOrder')
    check(tile(631,F.PROP_KIND)===F.PULSE_DRUM,'Early explosion')
    preview(631)
    click('#move')
    tick(7)
    yield 'pulse'
    tick()
    check(unit(0,F.STUN_TURNS)&&unit(13,F.STUN_TURNS)&&tile(631,F.TERRAIN)===F.DIFFICULT,'Impact')
    inspect(631)
    yield 'debris'
    click('#resume')
    click('#titleTraining')
    tactical.skipEntry()
    tick()
    check(unit(0,F.STUN_TURNS)&&unit(13,F.STUN_TURNS)&&tile(631,F.PROP_KIND)===F.BURNT_DRUM,'Restored exercise')
    click('#results')
    check($('battleLog').innerText.includes('Взрыв бочки'),'History')
    yield 'log'
    tactical.showJournal(false)
    click('#resume')
    click('#titleNew')
    $('worldSeed').value='38'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort')
    while(ship(F.UNDERWAY))advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    check($('portJobs').innerText.includes('скрытно'),'Bounty terms')
    click('.jobMain');click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<30&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&!$('boardingApproach').hidden,'Encounter dialog')
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.DISTRICT_LAYOUT)===19,'Missing approach')
    check(cell(2)===589&&cell(12)===-1&&!tile(749,F.EXPLORED),'First sight')

    inspect(352)
    preview(352)
    check($('route').innerText.includes('Тревога'),'Alarm')
    yield 'contract'
    check(journey.saveManual(),'Store barrel order')
    click('#move')
    tick()
    check(read(F.INFILTRATION)===2&&tile(352,F.COVER)===F.OPEN,'Shot raised alarm')
    click('#resume')
    check(journey.loadManual(),'Return before shot')
    tactical.skipEntry()
    tick()
    check(read(F.INFILTRATION)===1&&tile(352,F.COVER)===F.HIGH_COVER&&read(F.SELECTED)===352,'Restored warning')
    click('#cancelOrder')
    inspect(513)
    preview(513)
    click('#move')
    tick()
    inspect(474)
    preview(474)
    yield 'console'
    click('#move')
    tick()
    check(tile(475,F.COVER)===F.OPEN&&read(F.INFILTRATION)===1,'Silent gate')
    for(let i=0;i<6;i++){
      if(read(F.AUTOMATIC))check(tactical.advance(F.AUTO_STEP),'Patrol circuit')
      else click('#endTurn')
      tick()
    }
    check(read(F.ACTIVE)===2&&read(F.INFILTRATION)===1,'Silent return')
    inspect(475,.01)
    preview(475)
    click('#move')
    tick()
    check(cell(2)===475,'Through the door')
    check(journey.saveManual(),'Manual slot')
    inspect(474)
    tap(474)
    check($('move').disabled&&$('route').innerText.includes('занят'),'Occupied')
    yield 'occupied'
    click('#cancelOrder')
    click('#resume')
    check(journey.loadManual(),'Manual reload')
    tactical.skipEntry()
    tick()
    check(cell(2)===475&&tile(475,F.PROP_KIND)===F.DOOR_OPEN,'Open after manual reload')
    tactical.update()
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
    return {name,portraits:[]}
  }
})()
void 0
