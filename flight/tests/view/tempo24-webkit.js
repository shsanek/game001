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
    for(const id of ['details','route','intent','actionBar','orders']){
      const el=$(id)
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'Overflow '+id+' '+el.scrollWidth+' '+el.clientWidth)
    }
  }
  function tickUntil(condition){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{
      for(let i=0;i<800&&!condition();i++){
        tactical.tickEntry(.1,automatic.rate)
        const ended=tactical.tickEnd(.1)
        automatic.tick(ended?0:.1)
      }
    }finally{delete document.hidden}
    check(condition(),'Stopped at round '+read(F.ROUND)+' actor '+read(F.ACTIVE))
    finishAnimation()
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
    aim(314)
    check($('details').innerText.includes('Останется 5 ОД')&&$('route').innerText.includes('4 ОД'),'Budget')
    yield 'path'
    click('#march')
    check($('marchCount').innerText.includes('12'),'Crew')
    yield 'gather'
    click('#marchConfirm')
    tickUntil(()=>read(F.ROUND)===2)
    check([198,354,316,276,238,275,197,236,315,314,196,237].every((to,id)=>cell(id)===to),'Formation')
    check(read(F.INFILTRATION)===1&&$('marchLabel').innerText==='Отряд','One round')
    camera.centre(237)
    yield 'assembled'
    click('#resume')
    check(journey.loadManual(),'Restore landing')
    tactical.skipEntry()
    for(const [turn,to] of [315,314,354].entries()){
      aim(to);click('#move')
      finishAnimation()
      click('#march')
      check($('marchConfirm').innerText==='Всем стоять','Hold')
      click('#marchConfirm')
      tickUntil(()=>read(F.ROUND)===turn+2&&!read(F.AUTOMATIC))
    }
    check(cell(12)===551&&$('march').hidden,'Contact')
    aim(393)
    check($('route').innerText.includes('Тревога')&&$('details').innerText.includes('5 ОД'),'Alarm')
    yield 'patrol'
    aim(473)
    check($('details').innerText.includes('Низкое укрытие'),'Low obstacle')
    yield 'cover'
    aim(393)
    click('#move')
    finishAnimation()
    check(read(F.INFILTRATION)===2&&unit(5,F.AP)===5,'Halt')
    for(let i=0;i<12;i++){
      click('#endTurn')
      tickUntil(()=>!read(F.AUTOMATIC))
    }
    check(read(F.ROUND)===5&&cell(12)===395,'Visible guard')
    camera.scale(1.3)
    aim(316)
    check($('details').innerText.includes('Импульс')&&$('details').innerText.includes('7 ОД'),'Follow up')
    yield 'attack'
    aim(432)
    check(game.reactionRisk()===0&&game.routeInfo(1,F.PATH_CELL)===393,'Safe via ally')
    aim(394)
    click('#move')
    finishAnimation()
    aim(432)
    check($('route').innerText.includes('Риск')&&$('details').innerText.includes('71%'),'Reaction')
    const costX=game.projectHex(432,F.X,...camera.view),costY=game.projectHex(432,F.Y,...camera.view)
    for(const text of document.querySelectorAll('#propMarks span:not([hidden]),#pipeMarks span:not([hidden])')){
      const r=text.getBoundingClientRect()
      check(costX<r.left-14||costX>r.right+14||costY<r.top-14||costY>r.bottom+14,'Route label collision')
    }
    yield 'reaction'
    click('#move')
    finishAnimation()
    check(cell(9)===432&&unit(9,F.AP)===5&&game.readGame(F.ACTION,0,F.EVENT)===F.REACTED,'Miss')
    aim(433)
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
