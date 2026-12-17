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
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector+' r '+read(F.ROUND)+' a '+read(F.ACTIVE)+' hidden '+button.hidden+' vis '+read(F.INFILTRATION)+' by '+document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id)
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
    camera.centre(cell)
    paint()
    const [x,y]=[F.X,F.Y].map(axis=>game.projectHex(cell,axis,...camera.view))
    check(document.elementFromPoint(x,y)===canvas,'Hidden by HUD '+cell)
    check(tactical.pick(x,y)===cell,'Picking '+cell)
    const p={clientX:x,clientY:y,isPrimary:true,button:0,pointerId:85}
    canvas.setPointerCapture=()=>{}
    try{canvas.onpointerdown(p);canvas.onpointerup(p)}finally{delete canvas.setPointerCapture}
    paint()
    check(read(F.SELECTED)===cell,'Selection '+cell)
    for(const id of ['details','route','equipment','intent','actionBar','orders']){
      const el=$(id)
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'Overflow '+id+' '+el.scrollWidth+' '+el.clientWidth)
    }
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='20'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers');click('#startWorld');click('#firstPort')
    while(ship(F.UNDERWAY))advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]');click('.jobMain');click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<40&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(1,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==1)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&!$('boardingApproach').hidden,'Encounter dialog')
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.CREW_COUNT)===12&&read(F.SEED)===2761700836,'Mission')
    check(journey.saveManual(),'Landing save')
    camera.centre(238);paint()
    yield '_ready'
    click('#orders [data-order="0"]')
    check($('details').innerText.includes('свободный гекс'),'Movement hint')
    aim(238)
    check($('move').disabled&&$('route').innerText.includes('Клетка занята'),'No stop on ally')
    check(tile(238,F.ACTION_ZONE)===0&&tile(161,F.ACTION_ZONE)===1,'Zone')
    yield 'ally'
    aim(122)
    check($('move').disabled&&$('details').innerText.includes('Между союзниками'),'Pair blocks the short route')
    check(game.routeInfo(0,F.PATH_AP)===10&&tile(122,F.ACTION_ZONE)===0,'Detour')
    yield 'detour'
    aim(161)
    camera.centre(239)
    check(!$('move').disabled&&$('route').innerText.includes('8 ОД'),'Budget')
    check($('details').innerText.includes('Через своих № 5, 1'),'Name both allies')
    check([276,238,239,199,161].every((c,i)=>game.routeInfo(i,F.PATH_CELL)===c),'Path')
    check(read(F.PLANNED_COMMAND)===F.MOVE,'Saved order')
    const before=[4,0].map(cell)
    yield 'path'
    click('#move')
    check(cell(9)===161&&unit(9,F.AP)===1&&unit(9,F.FATIGUE)===16,'Move')
    check(before.every((c,i)=>cell([4,0][i])===c),'Occupants')
    function progress(n){
      Object.defineProperty(document,'hidden',{value:false,configurable:true})
      try{for(let i=0;i<n;i++)tactical.tickEntry(.02,1)}
      finally{delete document.hidden}
      check(tactical.playing,'Walk skipped')
    }
    progress(41)
    camera.centre(238)
    camera.scale(108/camera.zoom)
    yield 'first'
    progress(68)
    camera.centre(199)
    yield 'second'
    finishAnimation()
    check(cell(9)===161&&tile(199,F.OCCUPANT)===0&&tile(238,F.OCCUPANT)===4,'After')
    camera.centre(161)
    yield 'arrived'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const portraits=[]
    if(!$('marchPrompt').open&&tactical&&!read(F.AUTOMATIC)){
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
