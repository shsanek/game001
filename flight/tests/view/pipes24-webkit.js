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
  const pipe=(end,k)=>game.readGame(F.PIPE,end,k)
  function plan(from,to,occupied=false){
    check(cell(read(F.ACTIVE))===from,'Not on entrance')
    const before=read(F.REVISION)
    click('#orders [aria-keyshortcuts="U"]')
    finishAnimation()
    check(read(F.REVISION)===before&&$('details').innerText.includes('гекс '+(to+1)),'Outlet name')
    check($('route').innerText.includes('3 ОД')&&$('route').innerText.includes('+8 уст.'),'Cost')
    check(!!$('move').disabled===occupied&&$('details').innerText.includes(occupied?'занят':'свободен'),'Busy status')
    check(!$('pipeTrace').hidden&&!$('pipeSignB').hidden,'Exit chart')
    check($('details').scrollHeight<=$('details').clientHeight+1,'Preview overflow')
    for(const action of document.querySelectorAll('#orders button')){
      const button=action.getBoundingClientRect()
      const labels=[...action.querySelectorAll('kbd,b,small')].filter(el=>el.textContent)
      const placed=[]
      for(const label of labels){
        const r=label.getBoundingClientRect()
        check(r.width>0&&r.left>=button.left-1&&r.right<=button.right+1&&
          r.top>=button.top-1&&r.bottom<=button.bottom+1&&label.scrollWidth<=label.clientWidth+1,
          'Clipped action label '+label.textContent)
        for(const other of placed)
          check(r.left>=other.right||r.right<=other.left||r.top>=other.bottom||r.bottom<=other.top,
            'Overlapping action label '+label.textContent)
        placed.push(r)
      }
    }
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#landSites button')
    $('fieldSeed').value='3'
    $('fieldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#approachLayout')
    click('#beginMap')
    tactical.skipEntry()
    const inlet=pipe(0,F.PIPE_CELL)
    check(read(F.SEED)===3&&read(F.SITE)===F.SURFACE&&inlet===476&&read(F.ACTIVE)===0,'Exercise')
    check(pipe(1,F.PIPE_CELL)<0&&pipe(0,F.PIPE_EXIT)<0,'Remote sensor')
    yield 'deck'
    camera.centre(inlet)
    camera.scale(1.45)
    yield 'hatch'
    walk(0,inlet)
    plan(inlet,442)
    check(!tile(442,F.EXPLORED)&&unit(0,F.AP)===7,'Uncommitted order')
    yield 'preview'
    click('#cancelOrder')
    check(!tile(442,F.EXPLORED)&&cell(0)===inlet&&unit(0,F.AP)===7,'Cancel')
    plan(inlet,442)
    click('#move')
    check(tactical.playing||matchMedia('(prefers-reduced-motion: reduce)').matches,'Transit')
    finishAnimation()
    check(cell(0)===442&&unit(0,F.AP)===4&&read(F.INFILTRATION)===1,'Quiet arrival')
    yield 'exit'
    pass()
    walk(3,inlet)
    plan(inlet,442,true)
    yield 'occupied'
    click('#cancelOrder')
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
    check(cell(2)===903&&cell(12)===-1&&!tile(749,F.EXPLORED),'First sight')
    const from=pipe(0,F.PIPE_CELL)
    walk(2,from)
    const to=pipe(0,F.PIPE_EXIT)
    plan(from,to)
    check(!tile(to,F.EXPLORED)&&read(F.PLANNED_COMMAND)===F.USE_PIPE,'Fog')
    check(journey.saveManual(),'Manual slot')
    yield 'contract'
    click('#move')
    finishAnimation()
    check(cell(2)===to&&game.readGame(F.LOG,0,F.EVENT)===F.USED_PIPE,'Contract crossing')
    yield 'arrival'
    click('#results')
    check($('battleLog').innerText.includes('Техническая труба'),'Log')
    yield 'journal'
    tactical.showJournal(false)
    click('#resume')
    check(journey.loadManual(),'Manual reload')
    tactical.skipEntry()
    finishAnimation()
    check(cell(2)===from&&read(F.PLANNED_COMMAND)===F.USE_PIPE&&!tile(to,F.EXPLORED),'Restored preview')
    click('#move')
    finishAnimation()
    check(cell(2)===to,'Restored order')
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
