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
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#urbanMaps')
    check(!$('urbanSites').hidden,'City practice')
    check(document.querySelectorAll('#urbanSites button').length===8,'All eight training districts')
    yield 'choose'
    click('#urbanSites button')
    $('fieldSeed').value='0'
    $('fieldSeed').oninput()
    click('#beginMap')
    tactical.skipEntry()
    wait()
    check(read(F.URBAN_KIND)===0&&read(F.SEED)===0,'Exercise')
    check(read(F.ROSTER_ORIGIN)===F.TRAINING,'Practice roster')
    yield 'exercise'
    camera.showMap()
    yield 'layout'
    const cot=Array.from({length:read(F.TILES)},(_,i)=>i).find(i=>tile(i,F.DISTRICT_ZONE)===57)
    check(cot!==undefined,'Clinic')
    camera.home(tile(cot,F.X),tile(cot,F.Z))
    camera.scale(Math.min(69,innerWidth/13.8)/camera.zoom)
    camera.rotate(tile(cot,F.Z)>0?Math.PI-.3:-.23)
    yield 'clinic'
    click('#chooseMap')
    click('#usualMaps')
    click('#shipSites button')
    click('#beginMap')
    tactical.skipEntry()
    check(read(F.URBAN_KIND)<0&&read(F.SITE)===F.DECK,'Back to ship')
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
    const choices=()=>[...$('urbanDistrict').options].map(v=>v.value).join(',')
    check(choices()==='0,4,5,7','Inner districts on board')
    check($('urbanDistrict').value==='0','Urban offer from the board')
    click('#portBack')
    click('#portBack')
    click('#portUrban')
    check(choices()==='0,4,5,7','Inner districts by shortcut')
    const call=game.readGame(F.JOB,F.JOB_URBAN,F.JOB_ID)
    check(!game.act(F.JOB_ORDER,F.JOB_ACCEPT,call,1)&&job(F.JOB_ID)<0,'Forbidden district')
    check($('urbanDistrict').value==='0','District')
    yield 'order'
    const before=read(F.CREDITS)
    click('.jobMain')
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
    const mover=read(F.ACTIVE),next=cell(mover)+1
    const x=game.projectHex(next,F.X,...camera.view),y=game.projectHex(next,F.Y,...camera.view)
    check(document.elementFromPoint(x,y)===canvas&&tactical.pick(x,y)===next,'Street picking')
    const event={clientX:x,clientY:y,isPrimary:true,button:0,pointerId:22}
    canvas.setPointerCapture=()=>{}
    try{canvas.onpointerdown(event);canvas.onpointerup(event)}finally{delete canvas.setPointerCapture}
    paint()
    check(read(F.SELECTED)===next,'Route')
    yield 'advance'
    click('#move')
    wait()
    check(cell(mover)===next,'Crossing')
    camera.showMap()
    yield 'plan'
    click('#urbanFocus')
    yield 'control'
    const slot=read(F.ACTIVE)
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
