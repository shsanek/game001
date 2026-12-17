// Run as packs18-webkit in the nonpersistent WebKit harness. Optional
// window.packTrip values are 'dome', 'pollen', 'twin' (default 'call').
window.uiTest=(()=>{
  const trip=window.packTrip||'call'
  const [seed,band,actor,round,label,effect]={
    call:[31,5,13,2,'Искролап-сигнальщик','Зов молодняка'],
    dome:[4,7,13,2,'Панцирник-купол','Защитный свод'],
    pollen:[25,5,14,2,'Иглоцвет-пыльник','Пыльца'],
    twin:[184,6,17,2,'Светоч-двойник','Парные искры']
  }[trip]
  const pack=(id,k)=>game.readGame(F.FLEET,id,k)
  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  function check(ok,msg){if(!ok)throw Error(trip+' · '+msg)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Flight stalled')
    journey.checkpoint()
    update()
    paint()
  }
  function turn(n){
    for(let i=0;i<240&&(read(F.AUTOMATIC)||read(F.ROUND)<n);++i)
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Turn')
    check(read(F.ROUND)===n&&unit(actor,F.CELL)>=0,'Hidden in round '+n)
    tactical.update()
    tactical.focus(actor)
    camera.scale(14)
    if(trip==='call' || trip==='pollen')camera.scale(.78)
    camera.rotate(trip==='pollen'?.53:-.72)
    camera.centre(unit(actor,F.CELL))
    paint()
    check($('details').innerText.includes(label),'Missing name '+$('details').innerText)
    if(n===round+2)return
    check($('details').innerText.includes(effect),'Missing signal')
    check($('details').querySelector('.role-icon'),'Missing signal icon')
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    click('#firstPort')
    for(let n=0;n<30&&read(F.DOCKED)!==0;++n)advance()
    click('#descend')
    click('#journal')
    click('[data-band="'+band+'"]')
    for(let n=0;n<30&&pack(-1,F.FLEET_PENDING)<0;++n)advance()
    check(pack(-1,F.FLEET_PENDING)===band&&$('boardingNotice').open,'Wrong band')
    check($('boardingOrigin').innerText.includes('2 молодых'),'Missing young')
    check($('boardingOrigin').innerText.includes(label.split('-')[1]),'Missing specialist')
    yield 'encounter'
    click('#boardingStart')
    tactical.skipEntry()
    turn(round)
    check(unit(actor,F.WILD_PHASE)===F.WILD_WARNING,'Warning')
    yield 'warning'
    click('#intel')
    check($('statusPanel').innerText.includes('в следующем раунде'),'Timing')
    check($('statusPanel').innerText.includes('Оглушение'),'Counterplay')
    yield 'profile'
    click('#statusPanel [data-dismiss]')
    turn(round+1)
    check(unit(actor,F.WILD_PHASE)===F.WILD_RELEASE,'Release')
    if(trip==='call')check(unit(12,F.WILD_FOLLOW)===actor&&unit(15,F.WILD_FOLLOW)===actor,'Call')
    if(trip==='dome')check(unit(actor,F.PROTECTION)===30,'Dome')
    if(trip==='twin')check(unit(actor,F.AVAILABLE_ACTIONS)&1<<F.PULSE,'Twin pulse')
    yield 'release'
    if(trip==='pollen'){
      check(unit(read(F.ACTIVE),F.WILD_POLLEN)===18,'Exposure')
      camera.scale(.42)
      camera.pan(0,-56)
      yield 'range'
    }
    if(trip==='call'){
      turn(round+2)
      const close=id=>game.hexDistance(unit(id,F.CELL),unit(actor,F.CELL))===1
      check(close(12)&&close(15),'Young did not converge')
      yield 'gathered'
    }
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
    const visible=selector=>Array.from(document.querySelectorAll(selector)).filter(el=>el.clientWidth)
    for(const el of visible('#boardingNotice,#intent,#details,#statusPanel')){
      check(el.scrollWidth<=el.clientWidth+1,'Width '+el.id)
      if(el.id!=='statusPanel')check(el.scrollHeight<=el.clientHeight+1,'Height '+el.id)
    }
    const portraits=[]
    await Promise.all(visible('#targetFace,.statusFace,#queue [data-actor]').map(async el=>{
      const source=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(source,'Portrait')
      const picture=new Image()
      picture.src=source[1]
      await picture.decode()
      if(el.classList.contains('statusFace')){
        const r=el.getBoundingClientRect()
        portraits.push([r.x,r.y,r.width,r.height])
      }
    }))
    return {name:trip+'-'+name,portraits}
  }
})()
void 0
