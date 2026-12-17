// Run in the non-persistent WKWebView with --formation in the harness.
window.uiTest=(()=>{
  let scene='boot'
  const get=selector=>document.querySelector(selector)
  const check=(ok,message)=>{if(!ok)throw Error(innerWidth+' · '+scene+' · '+message)}
  const seat=i=>game.readGame(F.PERSON,i,F.LANDING_SLOT)
  const person=i=>game.readGame(F.PERSON,i,F.PERSON_ID)
  const unit=(i,key)=>game.readGame(F.UNIT,i,key)
  const cell=p=>'#crewLine [data-seat="'+p+'"]'
  const hole=p=>'#crewHoles [data-seat="'+p+'"]'
  const reserve=i=>'#crewReserve button:nth-child('+(i+1)+')'
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    const r=button.getBoundingClientRect()
    check(r.width&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function drag(from,to){
    const source=get(from),target=get(to),dataTransfer=new DataTransfer()
    for(const [type,button] of [['dragstart',source],['dragover',target],['drop',target],['dragend',source]])
      button.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}))
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#crew')
    yield 'crew'
    click('#crewMove')
    click('#crewAuto')
    check(seat(0)<6&&seat(1)>=6&&seat(2)>=6,'Role formation')
    click(cell(seat(2)))
    yield 'sparse'
    click(hole(11))
    check(seat(2)===11,'Empty seat')
    drag(cell(11),hole(6))
    check(seat(2)===6,'Drop to vacancy')
    click('#crewDone')
    click('#crewModes summary')
    click('#crewTraining')
    check(read(F.ROSTER_COUNT)===20&&game.readGame(F.PERSON,0,F.COMBAT_ROLE)===F.ROLE_GUARD,'Exercise')
    yield 'training'
    click('#crewMove')
    yield 'full'
    const a=person(0),b=person(12),p=seat(0)
    click(reserve(0))
    click(cell(p))
    check(person(0)===b&&person(12)===a,'Reserve exchange')
    drag(cell(p),reserve(0))
    check(person(0)===a&&person(12)===b,'Reverse drag')
    click(cell(p))
    yield 'guard'
    click('#crewDone')
    click('#crewModes summary')
    click('#crewVoyage')
    check(seat(2)===6,'Lost campaign plan')
    click('#crewBack')
    click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++)advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    click('.jobMain');click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<30&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&$('boardingApproach').hidden,'Encounter dialog')
    click('#boardingCrew')
    check(!$('crewPlanBar').hidden&&seat(2)===6,'Contact plan')
    click(cell(6));click(hole(11))
    click(cell(seat(1)))
    yield 'contact'
    click('#crewDone')
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===0&&read(F.SITE)===F.DECK,'Open boarding')
    const w=read(F.COLUMNS)
    for(let i=0;i<3;i++){
      const c=unit(i,F.CELL)
      check(c===unit(i,F.ENTRY_CELL),'Entry '+i)
      check(Math.floor(c/w)-Math.floor(unit(0,F.CELL)/w)===seat(i)%6-seat(0)%6,'Row '+i)
      check(unit(0,F.CELL)%w-c%w===Number(seat(i)>=6),'Rank '+i)
    }
    yield 'landing'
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
    for(const el of visible('#crewScreen,#crewPlanBar,#crewBoard,#crewLine,#crewReserve,#planDetail,.planRole,.planRange')){
      check(el.scrollWidth<=el.clientWidth+1,'Width '+(el.id||el.className)+' '+el.scrollWidth+' / '+el.clientWidth)
      check(el.scrollHeight<=el.clientHeight+1,'Height '+(el.id||el.className)+' '+el.scrollHeight+' / '+el.clientHeight)
    }
    const portraits=[]
    await Promise.all(visible('#crewLine .crewPortrait,#crewReserve .crewPortrait').map(async el=>{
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
