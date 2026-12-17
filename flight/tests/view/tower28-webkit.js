window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k)
  const cell=i=>game.readGame(F.UNIT,i,F.CELL)
  const tile=(i,k)=>game.readGame(F.TILE,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
    button.click()
    paint()
  }
  function wait(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<36;i++)tactical.tickEntry(.1,2)}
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

  function shot(cell,zoom,yaw){
    camera.home(tile(cell,F.X),tile(cell,F.Z))
    camera.scale(Math.min(zoom,innerWidth/12)/camera.zoom)
    camera.rotate(yaw)
    camera.centre(cell)
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#urbanMaps')
    click('#urbanSites button:last-child')
    $('fieldSeed').value='2'
    $('fieldSeed').oninput()
    click('#beginMap')
    tactical.skipEntry()
    wait()
    check(read(F.URBAN_KIND)===7&&read(F.SEED)===2,'Tower exercise')
    check(read(F.ROSTER_ORIGIN)===F.TRAINING,'Practice roster')
    yield 'arrival'
    camera.showMap()
    yield 'lobby'
    click('#towerMid')
    yield 'workshop'
    click('#towerHigh')
    yield 'upper'
    shot(2*377+6*29+25,68,-.46)
    yield 'shuttle'
    click('#towerLow')
    const who=read(F.ACTIVE)
    function next(actor=who){
      for(let i=0;i<60;i++){
        check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE)),'Next turn')
        if(read(F.ACTIVE)===actor)break
      }
      check(read(F.ACTIVE)===actor,'Return to walker')
      tactical.update()
      wait()
    }
    for(const to of [92,96]){
      shot(to,60,-.18)
      tap(to)
      click('#move')
      wait()
      check(cell(who)===to,'Advance to '+to+' got '+cell(who))
      next()
    }
    shot(96,70,-.34)
    const riser=97
    check(tactical.pick(game.projectHex(riser,F.X,...camera.view),game.projectHex(riser,F.Y,...camera.view))===96,'Clickable treads')
    yield 'stair'
    click('#towerStair')
    check(read(F.CAMERA_FLOOR)===1,'Stair floor')
    check($('details').innerText.includes('Подъём')&&$('route').innerText.includes('3 ОД'),'Climb preview')
    yield 'climb'
    click('#move')
    wait()
    check(cell(who)===474,'Climb')
    yield 'landing'
    click('#towerStair')
    check($('details').innerText.includes('Спуск'),'Descent preview')
    yield 'descent'
    click('#resume')
    click('#titleNew')
    $('worldSeed').value='1'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint();update();paint()
    }
    click('#dock')
    yield 'port'
    click('#portOrders')
    yield 'board'
    click('.urbanLink')
    check($('urbanDistrict').value==='0','Urban offer from the board')
    click('#portBack')
    click('#portBack')
    click('#portUrban')
    check($('urbanDistrict').value==='0','District')

    $('urbanDistrict').value='7'
    $('urbanDistrict').dispatchEvent(new Event('change',{bubbles:true}))
    yield 'order'
    const before=read(F.CREDITS)
    click('.jobMain')
    const total=job(F.JOB_TOTAL)
    click('.jobMain')
    check(tactical&&read(F.URBAN_KIND)===7,'Tower mission')
    tactical.skipEntry()
    wait()
    for(let i=0;i<6&&read(F.AUTOMATIC);++i){
      check(tactical.advance(F.AUTO_STEP),'AI')
      wait()
    }
    yield 'portside'
    click('#urbanFocus')
    check(read(F.CAMERA_FLOOR)===2,'Upper target')
    yield 'control'
    tap(read(F.URBAN_GOAL))
    check($('details').innerText.includes('Подъём'),'Cross-floor route preview')
    yield 'path'
    click('#towerMid')
    yield 'pathway'
    click('#towerLow')
    yield 'start'
    const slot=read(F.ACTIVE)
    check(slot===2,'Opening turn')
    for(const to of [93,474,477,858]){
      click(['#towerLow','#towerMid','#towerHigh'][tile(to,F.STOREY)])
      shot(to,60,-.33)
      tap(to)
      if(to===858)yield 'ascent'
      click('#move')
      wait()
      check(cell(slot)===to,'Advance to '+to+' got '+cell(slot))
      check(read(F.CAMERA_FLOOR)===tile(to,F.STOREY),'Follow the walker')
      if(to!==858)next(slot)
    }
    check(cell(12)===read(F.URBAN_GOAL),'Guard in control room')
    shot(860,79,-.3)
    yield 'guard'
    tap(cell(12))
    check(!game.previewAttack(slot,cell(12)),'Budget after ascent')
    yield 'contact'
    check(journey.saveManual(),'Manual')
    click('#fightOptions');click('#voyageAuto')
    click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Victory')
    yield 'won'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    click('.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    yield 'paid'
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&read(F.ACTIVE)===slot&&read(F.CAMERA_FLOOR)===2,'Load')
    wait()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#floorControls,#urbanFocus,#urbanPin,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.id==="urbanPin"||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
