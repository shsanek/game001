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
  const kind={farm:4,works:5,irt:6}[window.packTrip]
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#urbanMaps')
    const index=[...document.querySelectorAll('#urbanSites button')].findIndex(b=>b.querySelector('b').textContent===urbanAreas[kind][0])
    check(index>=0,'Missing training field')
    click('#urbanSites button:nth-child('+(index+1)+')')
    $('fieldSeed').value='0'
    $('fieldSeed').oninput()
    click('#beginMap')
    tactical.skipEntry()
    wait()
    check(read(F.URBAN_KIND)===kind&&read(F.SEED)===0,'Exercise')
    camera.showMap()
    yield 'practice'
    click('#resume')
    click('#titleNew')
    // The safe inner capital no longer issues orders for war damage.
    const frontier=kind===6
    $('worldSeed').value=frontier?'2':'1'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    if(frontier){
      const system=1
      click('#atlas')
      atlas.select(system);paint()
      click('#transfer')
      for(let i=0;i<40&&read(F.DESTINATION)>=0;i++){
        if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
        check(game.act(F.ADVANCE,3600,0,0),'Transfer')
        journey.checkpoint();atlas.sync();update();paint()
      }
      check(read(F.SYSTEM_ID)===system,'Frontier')
      check(game.act(F.SELECT,1,0,0),'Choose capital')
    }else click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint();atlas.sync();update();paint()
    }
    click('#dock')
    click('#portOrders')
    check(!$('portUrban')&&!document.querySelector('#portJobs select'),'One board')
    const before=read(F.CREDITS)
    click('#portBack');click('#leavePort')
    signedDistrict28(kind,check,click)
    yield 'order'
    const total=job(F.JOB_TOTAL)
    click('.jobMain')
    check(tactical&&read(F.URBAN_KIND)===kind,'District')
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
    const ids=Array.from({length:read(F.TILES)},(_,i)=>i)
    const area=z=>ids.filter(i=>tile(i,F.DISTRICT_ZONE)===z)
    const small=innerWidth<750
    function look(i,zoom,angle,pan=0){
      check(i!==undefined,'Vacant lot')
      camera.showMap()
      camera.rotate(angle)
      camera.scale(zoom/camera.zoom)
      camera.centre(i)
      camera.pan(0,innerHeight*pan)
    }
    if(kind===4){
      const sprayer=area(12)[1]
      look(sprayer,small?52:92,-.42)
      yield 'shuttle'
      look(area(3).find(i=>tile(i,F.DISTRICT_PART)===F.LOT_HALL)+41,small?35:56,.37)
      yield 'house'
      look(area(14).at(-2),small?37:55,.26)
      yield 'beds'
      look(area(19)[1]+2,small?41:72,-.34)
      yield 'yard'
    }else if(kind===5){
      look(area(25)[0]+1,small?32:59,-2.72,.084)
      tacticalTime=.39
      yield 'pickup'
      tacticalTime=4.5
      yield 'hoist'
      tacticalTime=8.5
      yield 'bay'
      look(area(30)[1]+2*39,small?25:44,.68,.054)
      yield 'frame'
      click('#catwalk')
      check(read(F.CAMERA_FLOOR)===1,'Upper deck')
      look(1133,small?29:51,-.39,.039)
      yield 'walk'
      click('#mineFloor')
      check(read(F.CAMERA_FLOOR)===0,'Ground')
      yield 'under'
    }else{
      const nests=area(45).sort((a,b)=>Math.abs(a-555)-Math.abs(b-555))
      look(nests[0],small?43:77,-.31,.08)
      yield 'nest'
      look(area(48)[0],small?55:82,-2.91,.09)
      yield 'fork'
    }
    camera.showMap()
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
    await prepareDistrict28(kind)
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
    return {name:window.packTrip+'-'+name,portraits:[]}
  }
})()
void 0
