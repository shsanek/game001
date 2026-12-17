// Run in the non-persistent WebKit harness. Everything through landing is
// the normal journey, including the stop at the signal and resuming chase.
window.uiTest=(()=>{
  function check(condition,description){if(!condition)throw Error(description)}
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  const cell=id=>unit(id,F.CELL)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click();paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function finishAnimation(){
    // This view has no window. Tick the regular foreground camera clock.
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let n=0;n<40;n++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    check(!tactical.playing,'Movement still playing')
    paint()
  }
  function aim(cell){
    check(tile(cell,F.EXPLORED),'Uncharted selection '+cell)
    const [x,y]=[F.X,F.Y].map(axis=>game.projectHex(cell,axis,...camera.view))
    check(x>0&&x<W&&y>0&&y<H,'Offscreen '+cell)
    check(tactical.pick(x,y)===cell,'Picking '+cell)
    tactical.select(cell)
    paint()
    check(read(F.SELECTED)===cell,'Selection '+cell)
  }
  function walk(actor,to){
    check(read(F.ACTIVE)===actor,'Wrong turn '+to)
    camera.centre(to)
    aim(to)
    const steps=game.routeInfo(0,F.PATH_STEPS)
    check(steps>0&&!game.routeInfo(0,F.PATH_EXPOSURE),'Exposed route '+to)
    for(let i=1;i<=steps;i++)check(tile(game.routeInfo(i,F.PATH_CELL),F.EXPLORED),'Route enters fog')
    click('#move')
    finishAnimation()
    check(cell(actor)===to&&read(F.INFILTRATION)===1,'Quiet step '+to)
  }
  function pass(){
    click('#endTurn')
    finishAnimation()
    for(let i=0;i<5&&read(F.AUTOMATIC);i++){
      check(tactical.advance(F.AUTO_STEP),'Patrol circuit')
      finishAnimation()
    }
    check(!read(F.AUTOMATIC)&&read(F.INFILTRATION)===1,'Patrol turn')
  }
  function target(id){
    check(read(F.ACTIVE)===2&&cell(12)===id&&tile(id,F.VISIBLE),'Missing patrol '+id)
    camera.centre(id)
    aim(id)
    check(game.previewAttack(2,id)&&$('route').innerText.includes('−1 заряд'),'Unavailable action '+id)
    check(!read(F.ATTEMPTS)&&unit(2,F.CHARGES)===10,'Premature cost')
  }
  function attack(round,from,ap){
    click('#move')
    finishAnimation()
    check(read(F.INFILTRATION)===2&&read(F.ATTEMPTS)===1,'Attack')
    check(read(F.SEED)===2329596763&&read(F.ROUND)===round&&cell(2)===from,'Battle changed')
    check(unit(2,F.AP)===ap&&unit(2,F.CHARGES)===9&&read(F.USED_CHARGES)===1,'Attack cost')
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#beltSites button')
    click('#approachLayout')
    check($('approachLayout').checked,'Layout not selected')
    yield 'practice'
    click('#beginMap')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.SITE)===F.ASTEROID,'Belt layout')
    camera.scale(.66)
    yield 'belt'
    click('#resume')
    click('#titleNew')
    $('worldSeed').value='13'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort')
    while(ship(F.UNDERWAY))advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    check($('portJobs').innerText.includes('скрытно'),'Bounty terms')
    yield 'terms'
    click('.jobMain');click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<30&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&!$('boardingApproach').hidden,'Encounter dialog')
    yield 'boarding'
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.DISTRICT_LAYOUT)===19,'Missing approach')
    check(cell(2)===903&&cell(12)===-1&&!tile(749,F.EXPLORED),'First sight')
    yield 'arrival'
    walk(2,906)
    check(cell(12)===795&&tile(749,F.VISIBLE),'Patrol in view')
    yield 'patrol'
    for(let i=0;i<4;i++)pass()
    check(read(F.ACTIVE)===2&&read(F.ROUND)===2&&cell(12)===793,'Quiet after patrol')
    camera.scale(.63)
    camera.rotate(-.27)
    camera.centre(828)
    click('#orders [data-order="0"]')
    aim(749)
    check(game.routeInfo(0,F.PATH_AP)===9&&game.routeInfo(0,F.PATH_EXPOSURE)===2,'Four-step path')
    check($('route').innerText.includes('Тревога на шаге 2')&&$('route').innerText.includes('4 ОД'),'Warning on path')
    check($('details').innerText.includes('Остановка на гексе 829'),'Wrong stop')
    yield 'before'
    check(journey.saveManual(),'manual slot')
    click('#move')
    finishAnimation()
    check(read(F.INFILTRATION)===2&&cell(2)===828&&unit(2,F.AP)===5,'Early stop and remaining AP')
    yield 'after'
    target(793)
    yield 'aim'
    attack(2,828,1)
    click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Unfinished encounter')
    click('#backToMap')
    check(!read(F.INFILTRATION)&&$('jobDestination').textContent.includes('За оплатой'),'Job return')
    yield 'return'
    // Load the same unconfirmed order from the normal slot. This time move
    // the whole squad north and reach the side hall before the alarm.
    check(journey.loadManual(),'manual load')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.SELECTED)===749&&cell(2)===906&&cell(12)===793,'Manual branch')
    check(read(F.PLANNED_COMMAND)===F.MOVE&&!tile(595,F.EXPLORED),'Manual order')
    walk(2,826)
    check(cell(12)===-1&&tile(793,F.EXPLORED)&&!tile(793,F.VISIBLE)&&tile(793,F.OCCUPANT)===-1,'Lost contact')
    for(const [actor,to] of [[0,747],[1,746],[2,710]]){
      pass()
      walk(actor,to)
    }
    pass();pass()
    walk(2,633)
    check(cell(1)===746&&cell(0)===747&&tile(595,F.EXPLORED)&&read(F.ROUND)===4&&tile(633,F.DISTRICT_PART)===F.LOT_HALL,'Squad route')
    camera.scale(.57)
    camera.rotate(-.16)
    target(794)
    check(unit(2,F.AP)===5&&$('route').innerText.includes('Тревога'),'Follow-up action')
    yield 'room'
    // Let the harness reload a live alarm and the separate manual order.
    // The packed test also finishes the second branch and returns to the chart.
    attack(4,633,1)
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const portraits=[]
    if(tactical&&!read(F.AUTOMATIC)){
      const face=$('turnFace'),src=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(src,'Active portrait')
      const png=new Image()
      png.src=src[1]
      await png.decode()
      const {x,y,width,height}=face.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }
    return {name,portraits}
  }
})()
void 0
