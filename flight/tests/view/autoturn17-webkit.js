// Run in the nonpersistent offscreen WebKit test view with --autoturn.
// No user storage, file access or timers outside this test document.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(innerWidth+' · '+why)}
  function click(selector){
    paint()
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function frames(count,hidden=false){
    // Offscreen WKWebView suppresses animation frames. Supply timestamps
    // to the same loop in both visibility states and leave no callbacks.
    const raf=window.requestAnimationFrame
    window.requestAnimationFrame=()=>0
    Object.defineProperty(document,'hidden',{value:hidden,configurable:true})
    try{
      while(count-->0)animate((last??0)+100)
    }finally{
      delete document.hidden
      window.requestAnimationFrame=raf
    }
  }
  const actor=()=>read(F.ACTIVE)
  function destination(canSpend){
    check(read(F.DISTRICT_LAYOUT)===19,'District layout')
    const who=actor(),ap=game.readGame(F.UNIT,who,F.AP)
    for(let cell=0;cell<read(F.TILES);cell++){
      if(!game.readGame(F.TILE,cell,F.EXPLORED)||!game.previewPath(who,cell))continue
      if(canSpend(ap-game.routeInfo(0,F.PATH_AP)))return cell
    }
    check(false,'No suitable explored route')
  }
  function hint(text){
    const el=$('turnHint')
    check(el.innerText===text&&el.clientWidth>0,'Expected '+text+', got '+el.innerText)
    check(el.scrollWidth<=el.clientWidth+1,'Clipped '+text)
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    for(let i=0;game.readGame(F.PERSON,0,F.PERK_POINTS)<2;i++)check(i<40&&game.exercise(),'Practice')
    for(const id of [F.PERK_IGNITION,F.PERK_SWITCH])check(game.act(F.LEARN_PERK,0,id,0),'Skill')
    check(game.restartBattle(42,F.SURFACE,0),'Field')
    tactical.update()
    tactical.select(destination(left=>left===1))
    click('#move')
    frames(45)
    check(actor()===0&&!tactical.playing&&game.readGame(F.UNIT,actor(),F.AP)===1,'One point still usable')
    hint('Зажигание')
    yield 'perk'
    click('#orders [data-order="3"]')
    click('#move')
    frames(12)
    check(actor()===0&&$('ap').innerText==='0 ОД','Slot available with zero AP')
    hint('Смена · 0 ОД')
    yield 'exchange'
    click('#inHand')
    click('#equipModule')
    hint('Нет действий')
    frames(8,true)
    check(actor()===0,'Hidden tab')
    yield 'spent'
    click('#fightOptions')
    frames(9)
    check(actor()===0,'Fight menu')
    click('#fightOptions')
    const before=read(F.REVISION),next=game.readGame(F.QUEUE,1,F.ACTOR)
    check(next===3,'Formation order '+next)
    frames(6)
    check(actor()===next&&read(F.REVISION)===before+1,'Exactly one pass to '+next+', got '+actor())
    check(game.readGame(F.LOG,0,F.EVENT)===F.TURN_ENDED&&game.readGame(F.LOG,0,F.ACTOR)===0,'Regular end-turn command')
    yield 'next'
    click('#resume')
    click('#titleNew')
    $('worldSeed').value='1'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    click('#journal')
    click('#records [data-band="7"]')
    const group=(id,key)=>game.readGame(F.FLEET,id,key)
    for(let i=0;i<40&&group(-1,F.FLEET_PENDING)<0;i++){
      if(group(7,F.FLEET_VISIBLE)===1&&group(-1,F.FLEET_TRACK)!==7)click('#pirateTrack')
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint()
      update()
      paint()
    }
    click('#boardingStart')
    tactical.skipEntry()
    while(read(F.AUTOMATIC))check(game.act(F.AUTO_STEP,actor(),0,0),'AI')
    tactical.update()
    const old=actor()
    tactical.select(destination(left=>left<=1))
    click('#move')
    check(read(F.REMAINING_COMMAND)===F.END_TURN,'Empty turn')
    if(tactical.playing){
      frames(10)
      check(actor()===old,'No pass during playback')
    }
    click('#resume')
    frames(10)
    check(read(F.REMAINING_COMMAND)===-1,'Map inspection')
    click('#ongoing')
    check(actor()===old,'Restore before animation frames')
    frames(6)
    check(game.readGame(F.LOG,0,F.EVENT)===F.TURN_ENDED&&game.readGame(F.LOG,0,F.ACTOR)===old,'Campaign pass')
    check(journey.saveManual(),'Manual slot')
    yield 'campaign'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const face=$('turnFace'),src=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
    const portraits=[]
    if(src&&face.clientWidth){
      const image=new Image()
      image.src=src[1]
      await image.decode()
      const {x,y,width,height}=face.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }
    return {name,portraits}
  }
})()
void 0
