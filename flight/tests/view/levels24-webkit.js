// Real standalone page, nonpersistent WebKit. All movement goes through
// the canvas pointer handler or the confirmation button.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
  const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function tick(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<64;i++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    paint()
  }
  const upper=39*29
  function aim(yaw=-.18){
    camera.home(tile(upper,F.X)+1.4,tile(upper,F.Z))
    camera.rotate(yaw)
    camera.scale(Math.min(96,innerWidth/10.8)/camera.zoom)
    camera.pan(0,innerHeight*.032)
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
  function* pair(campaign){
    const pilot=read(F.ACTIVE),base=tile(upper,F.OTHER_FLOOR)
    check(read(F.CAMERA_FLOOR)===1&&base>=0,'Missing gallery')
    aim()
    tap(upper)
    check($('details').innerText.includes('Подъём')&&$('route').innerText.includes('5 ОД'),'Climb preview')
    if(!campaign)yield 'climb'
    click('#move')
    tick()
    check(cell(pilot)===upper,'Climb')
    click('#endTurn')
    tick()
    const other=read(F.ACTIVE)
    click('#mineFloor')
    aim(.17)
    tap(base)
    check($('details').innerText.includes('Под галереей')&&$('route').innerText.includes('6 ОД'),'Lower passage')
    if(!campaign)yield 'below'
    click('#move')
    tick()
    check(cell(pilot)===upper&&cell(other)===base,'Stacked')
    check($('floorHint').innerText.includes('внизу'),'Stack labels')
    aim(.09)
    if(campaign)yield 'mine'
    click('#catwalk')
    check(tactical.pick(game.projectHex(upper,F.X,...camera.view),game.projectHex(upper,F.Y,...camera.view))===upper,'Pick upper actor')
    if(campaign)yield 'gallery'
    else{
      click('#fightHelp')
      check($('floorGuide').innerText.includes('настиле'),'Instructions')
      click('#closeGuide')
      function nextTurn(){
        for(let i=0;i<60;i++){
          check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE)),'Next turn')
          if(read(F.ACTIVE)===pilot)break
        }
        check(read(F.ACTIVE)===pilot,'Return to walker')
        tactical.update()
        camera.home(tile(upper,F.X)+4.33,tile(upper,F.Z))
        camera.rotate(.15)
        camera.scale(Math.min(79,innerWidth/16)/camera.zoom)
        paint()
      }
      nextTurn()
      tap(upper+4)
      check($('route').innerText.includes('8 ОД'),'Upper path')
      yield 'crossing'
      click('#move')
      tick()
      check(cell(pilot)===upper+4&&cell(other)===base,'Crossing')
      nextTurn()
      tap(560)
      check($('details').innerText.includes('Спуск')&&$('route').innerText.includes('5 ОД'),'Descend preview')
      yield 'descent'
      click('#move')
      tick()
      check(cell(pilot)===560,'Descend')
      click('#resume')
    }
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    click('#chooseMap')
    click('#beltSites button:nth-child(2)')
    $('fieldSeed').value='1'
    $('fieldSeed').oninput()
    $('approachLayout').checked=true
    $('approachLayout').onchange()
    click('#beginMap')
    tactical.skipEntry()
    yield* pair(false)
    click('#titleNew')
    $('worldSeed').value='8'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    click('#overview')
    click('#journal')
    click('#records [data-band="7"]')
    for(let i=0;i<64&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(7,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==7)click('#pirateTrack')
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,3600),'Flight')
      journey.checkpoint()
      update()
      paint()
    }
    check(fleet(-1,F.FLEET_PENDING)===7&&$('boardingNotice').open,'Contact')
    click('#boardingStart')
    tactical.skipEntry()
    yield* pair(true)
    click('#mineFloor')
    check(journey.saveManual(),'Manual slot')
    tactical.update()
    paint()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name,portraits:[]}
  }
})()
void 0
