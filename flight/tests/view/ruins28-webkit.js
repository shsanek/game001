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
  const district=['','front','empty','yards'].indexOf(window.packTrip)
  const name=window.packTrip
  const label=['','Лазарет','Подстанция','Водоразбор'][district]
  function near(i,angle,zoom){
    camera.home(tile(i,F.X),tile(i,F.Z))
    camera.scale(Math.min(zoom,innerWidth/12)/camera.zoom)
    camera.rotate(angle)
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#urbanMaps')
    check(!$('urbanSites').hidden,'City practice')
    click('#urbanSites button:nth-child('+(district+1)+')')
    $('fieldSeed').value='0'
    $('fieldSeed').oninput()
    click('#beginMap')
    tactical.skipEntry()
    wait()
    check(read(F.URBAN_KIND)===district&&read(F.SEED)===0,'Exercise')
    check(read(F.ROSTER_ORIGIN)===F.TRAINING,'Practice roster')
    camera.showMap()
    yield name+'-plan'
    const zone=v=>Array.from({length:read(F.TILES)},(_,i)=>i).filter(i=>tile(i,F.DISTRICT_ZONE)===v)
    if(district===1){
      near(zone(17)[2],-.29,74)
      yield 'capsule'
      near(zone(43).find(i=>Math.floor(i/39)===14),.21,53)
      yield 'breach'
    }
    if(district===2){
      near(zone(29)[0],-.38,71)
      yield 'dock'
      near(zone(27)[1],.32,54)
      yield 'flats'
    }
    if(district===3){
      near(zone(36).find(i=>i%39>7&&i%39<28),2.79,64)
      yield 'market'
      near(zone(33)[0],tile(zone(33)[0],F.Z)>0?Math.PI-.75:-.59,73)
      yield 'tank'
    }
    click('#resume')
    click('#titleNew')
    // The safe inner capital no longer issues orders for war damage.
    const last=district===3
    $('worldSeed').value=!last?'2':'1'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    const system=last?2:1
    click('#atlas')
    atlas.select(system);paint()
    click('#transfer')
    for(let i=0;i<40&&read(F.DESTINATION)>=0;i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Transfer')
      journey.checkpoint();atlas.sync();update();paint()
    }
    check(read(F.SYSTEM_ID)===system,'Frontier')
    check(game.act(F.SELECT,0,0,0),'Choose capital')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint();atlas.sync();update();paint()
    }
    click('#dock')
    click('#portOrders')
    check(!document.querySelector('[data-job="'+F.JOB_SHIFT+'"]'),'No workshop')
    check(!$('portJobs').innerText.includes('Пустые койки'),'No hospital')
    check($('portJobs').innerText.includes('склады закрыты'),'Closure notice')
    if(district===1)yield 'closed'
    click('.urbanLink')
    check($('urbanDistrict').value==='1','First valid district on the board')
    click('#portBack')
    click('#portBack')
    click('#portUrban')
    check([...$('urbanDistrict').options].map(v=>v.value).join(',')==='1,2,3','Frontier districts')
    check(!game.act(F.JOB_ORDER,F.JOB_ACCEPT,game.readGame(F.JOB,F.JOB_URBAN,F.JOB_ID),0),'No centre')
    $('urbanDistrict').value=String(district)
    $('urbanDistrict').onchange()
    check($('urbanDistrict').value===String(district),'District')
    yield name+'-offer'
    const before=read(F.CREDITS)
    click('.jobMain')
    const total=job(F.JOB_TOTAL)
    click('.jobMain')
    check(tactical&&read(F.URBAN_KIND)===district,'Campaign area')
    tactical.skipEntry()
    wait()
    for(let i=0;i<6&&read(F.AUTOMATIC);++i){
      check(tactical.advance(F.AUTO_STEP),'AI')
      wait()
    }
    yield name+'-arrival'
    const mover=read(F.ACTIVE),next=Array.from({length:6},(_,d)=>game.neighbor(cell(mover),d)).find(v=>v>=0&&tile(v,F.COVER)===F.OPEN&&tile(v,F.OCCUPANT)<0)
    const x=game.projectHex(next,F.X,...camera.view),y=game.projectHex(next,F.Y,...camera.view)
    check(document.elementFromPoint(x,y)===canvas&&tactical.pick(x,y)===next,'Street picking')
    const event={clientX:x,clientY:y,isPrimary:true,button:0,pointerId:22}
    canvas.setPointerCapture=()=>{}
    try{canvas.onpointerdown(event);canvas.onpointerup(event)}finally{delete canvas.setPointerCapture}
    paint()
    check(read(F.SELECTED)===next,'Route')
    yield name+'-advance'
    click('#move')
    wait()
    check(cell(mover)===next,'Crossing')
    camera.showMap()
    yield name+'-streets'
    click('#urbanFocus')
    check($('urbanPoint').textContent===label,'Target caption')
    yield name+'-control'
    const slot=read(F.ACTIVE)
    check(journey.saveManual(),'Manual')
    click('#fightOptions');click('#voyageAuto')
    click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Victory')
    yield name+'-won'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    click('.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    yield name+'-paid'
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&read(F.ACTIVE)===slot,'Load')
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
