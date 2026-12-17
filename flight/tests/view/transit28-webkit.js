window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k)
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
  function* scenes(){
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
    click('#portOrders')
    check(!$('portUrban')&&!document.querySelector('#portJobs select'),'One board')
    const before=read(F.CREDITS)
    click('#portBack');click('#leavePort')
    signedDistrict28(0,check,click)
    yield 'order'
    const total=job(F.JOB_TOTAL)
    click('.jobMain')
    check(tactical&&read(F.URBAN_KIND)===0,'Centre')
    tactical.skipEntry()
    wait()
    for(let i=0;i<6&&read(F.AUTOMATIC);++i){
      check(tactical.advance(F.AUTO_STEP),'AI')
      wait()
    }
    yield 'arrival'
    camera.showMap()
    yield 'plan'
    const ids=Array.from({length:read(F.TILES)},(_,i)=>i)
    function look(zone,zoom,angle){
      const sites=ids.filter(i=>tile(i,F.DISTRICT_ZONE)===zone)
      check(sites.length>0,'Missing site '+zone)
      const id=sites[sites.length>>1]
      camera.showMap()
      camera.rotate(angle)
      camera.scale(zoom/camera.zoom)
      camera.centre(id)
    }
    look(36,innerWidth<750?24:42,2.97)
    camera.pan(0,innerHeight*.075)
    yield 'terminal'
    look(41,innerWidth<750?66:109,-.54)
    yield 'clinic'
    look(36,innerWidth<750?48:93,.48)
    yield 'ramp'
    look(36,innerWidth<750?42:78,-2.61)
    yield 'reverse'
    look(43,innerWidth<750?55:96,-.41)
    tacticalTime=.55
    yield 'cargo'
    tacticalTime=3.82
    yield 'transfer'
    tacticalTime=7
    yield 'shaft'
    tacticalTime=9.05
    yield 'empty'
    look(37,innerWidth<750?68:98,2.52)
    yield 'garage'
    look(45,innerWidth<750?72:102,-.54)
    yield 'lift'
    camera.showMap()
    click('#urbanFocus')
    yield 'control'
    const slot=read(F.ACTIVE)
    check(journey.saveManual(),'Manual')
    click('#fightOptions');click('#voyageAuto')
    click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Victory')
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    click('.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&read(F.ACTIVE)===slot,'Load')
    wait()
  }
  const run=scenes()
  return async()=>{
    await prepareDistrict28(0)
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
