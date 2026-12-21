// Isolated WKWebView. Real orders and deterministic Wasm time, no native events.
window.uiTest=(()=>{
  const scene=menu.naval
  const get=(k,s=0,g=0)=>game.readNaval(s,g,k)
  const check=(v,why)=>{if(!v)throw Error(why)}
  const draw=()=>scene.draw()
  const active=()=>get(F.NAV_RESULT)===F.NAV_LIVE
  function exposed(id){
    const button=$(id),r=button.getBoundingClientRect()
    check(r.width&&r.height&&r.left>=0&&r.top>=0&&r.right<=W+.5&&r.bottom<=H+.5,id+' outside')
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    check(!button.disabled&&button.contains(hit),id+' covered by '+hit?.id)
    return button
  }
  function click(id){
    if(!scene.active)$(id).scrollIntoView({block:'nearest'})
    exposed(id).click()
    if(scene.active)draw()
  }
  function key(code,type='keydown'){
    dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}))
    if(scene.active)draw()
  }
  function step(ms){
    while(ms>0&&active()){
      check(game.navalStep(Math.min(1000,ms)),'step')
      ms-=1000
    }
    draw()
  }
  function controls(){
    const boxes=[]
    for(const id of ['nhDeck','nhCourse','nhContact','nhSignal','nhSizes','nhStatus','navalTools','navalCamera',
        'navalTarget','navalTarget2','navalTarget3']){
      const el=$(id)
      if(!el.offsetWidth)continue
      const r=el.getBoundingClientRect()
      for(const [name,q] of boxes)
        check(r.bottom<=q.top+.1||q.bottom<=r.top+.1||r.right<=q.left+.1||q.right<=r.left+.1,id+' intersects '+name+' '+JSON.stringify([r,q]))
      boxes.push([id,r])
      if(id.startsWith('navalTarget'))exposed(id)
    }
    for(const el of document.querySelectorAll('#nhRoster button,#nhStatus button,#nhDeck button,#nhSignal,#nhHeld')){
      if(!el.offsetWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,el.id+' clipped '+el.innerText)
    }
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
  }
  function* tour(){
    click('titleNew')
    $('worldSeed').value='155'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('startWorld')
    check(journey.saveManual(),'manual slot')
    menu.show()
    const bytes=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
    const original=bytes()
    click('titleNaval')
    check(active()&&get(F.NAV_PAUSED)&&get(F.NAV_OPPONENTS)===1,'duel entry')
    controls()
    yield 'choose'
    click('nhSize2')
    check(get(F.NAV_OPPONENTS)===2&&$('navalTarget3').hidden,'pair')
    controls()
    yield 'pair'
    click('nhSize3')
    check(get(F.NAV_OPPONENTS)===3&&get(F.NAV_SELECTED)===1,'three')
    controls()
    yield 'group'
    click('nhHelp')
    check($('nhCount').value==='3'&&!$('nhRival3').disabled,'configuration')
    yield 'settings'
    click('nhRestart')
    click('nhAuto') // explicitly queue split shots and observe enemy timing
    click('nhFire')
    click('navalTarget2')
    check(get(F.NAV_SELECTED)===2&&get(F.NAV_QUEUED_TARGET)===1&&$('nhPrediction').innerText.includes('Стриж'),'queue retarget')
    check(scene.yaw===get(F.NAV_RELATIVE)&&$('nhEnemy').innerText.includes('Игла'),'marker lock')
    key('KeyG')
    check(get(F.NAV_SELECTED)===3&&$('nhEnemy').innerText.includes('Веспер'),'next target')
    click('nhTarget1')
    key('KeyF')
    check(get(F.NAV_SELECTED)===1&&!get(F.NAV_PENDING),'cancel')
    click('navalWide')
    const look=$('navalLook'),[x,y]=scene.project(get(F.NAV_X,2),get(F.NAV_Z,2))
    check(document.elementFromPoint(x,y)===look,'second ship hidden')
    look.setPointerCapture=()=>{}
    for(const name of ['pointerdown','pointerup'])look.dispatchEvent(new PointerEvent(name,
      {clientX:x,clientY:y,pointerId:6,pointerType:'mouse',button:0,bubbles:true}))
    delete look.setPointerCapture
    draw()
    check(get(F.NAV_SELECTED)===2,'click hull')
    for(let i=0;i<24;i++){
      scene.look(i*Math.PI/12,(i%6-2)*.44)
      draw()
      controls()
    }
    click('navalWide')
    key('Digit1')
    key('Space')
    step(2800)
    check(!get(F.NAV_PAUSED)&&$('nhSizes').hidden,'live')
    check([0,1,3].every(g=>get(F.NAV_INCOMING,0,g)),'three directions')
    check($('nhField1').classList.contains('nhUnderFire')&&$('nhField3').classList.contains('nhStruck'),'independent shields')
    controls()
    yield 'incoming'
    const shield=exposed('nhSector1')
    shield.value='54'
    shield.dispatchEvent(new Event('input',{bubbles:true}))
    step(3400)
    check($('nhPart1').innerText==='54%'&&get(F.NAV_SECONDS)===6.2,'shield order')
    controls()
    yield 'guard'
    key('KeyV')
    check(!$('nhConfirm').open&&get(F.NAV_ESCAPE_TIME)===0,'early escape')
    step(180000)
    check(get(F.NAV_RESULT)===F.NAV_DEFEAT&&$('nhScore').textContent.split('\n').length===4,'defeat '+JSON.stringify([get(F.NAV_RESULT),$('nhScore').innerText,get(F.NAV_SECONDS)]))
    yield 'defeat'
    click('nhAgain')
    check(get(F.NAV_OPPONENTS)===3&&get(F.NAV_PAUSED)&&!get(F.NAV_SECONDS),'replay')
    key('KeyP')
    key('KeyC')
    key('Space')
    step(3000)
    check($('nhRange').innerText.includes('13,5 км')&&!get(F.NAV_CAN_LEAVE),'cloak exit')
    controls()
    yield 'break'
    step(1000)
    key('KeyV')
    check($('nhConfirm').open&&$('nhTerms').innerText.includes('всех'),'leave')
    yield 'confirm'
    click('nhStay')
    check(active()&&get(F.NAV_PAUSED),'cancel')
    click('nhAction')
    click('nhAccept')
    check(get(F.NAV_RESULT)===F.NAV_ESCAPED,'leave all')
    yield 'escaped'
    click('nhAgain')
    click('nhAuto')
    click('nhTarget2')
    click('nhAhead')
    key('KeyA')
    key('Space')
    step(2400)
    key('KeyA','keyup')
    step(2600)
    key('KeyD')
    step(1500)
    key('KeyD','keyup')
    step(4500)
    key('KeyX')
    check(get(F.NAV_BOARD_GAP)<=0&&!get(F.NAV_CAN_DOCK),'fast pass')
    step(100)
    check(get(F.NAV_CAN_DOCK),'dock window')
    click('nhTarget1')
    check(!get(F.NAV_CAN_DOCK),'different hull')
    key('KeyB')
    check(!$('nhConfirm').open,'wrong dock')
    key('KeyG')
    key('KeyB')
    check($('nhConfirm').open&&$('nhTerms').innerText.includes('Игла'),'confirm dock')
    yield 'docking'
    click('nhAccept')
    check(get(F.NAV_RESULT)===F.NAV_BOARDED&&$('nhNote').innerText.includes('Игла'),'docked')
    click('nhAgain')
    click('nhHelp')
    $('nhVessel').value=F.NAV_SWIFT
    click('nhRestart')
    click('nhAuto')
    click('nhTarget3')
    click('nhAhead')
    key('KeyA')
    key('Space')
    step(5000)
    key('KeyA','keyup')
    step(3000)
    check($('nhHeld').innerText.endsWith('1, 2')&&get(F.NAV_DISTANCE)>295&&!get(F.NAV_ESCAPE_TIME),'others in range')
    step(11000)
    check($('nhHeld').innerText.endsWith('· 1')&&!get(F.NAV_ESCAPE_TIME),'last pursuer')
    controls()
    yield 'last'
    step(4460)
    key('KeyV')
    check(!$('nhConfirm').open,'early exit without cloak')
    step(20)
    key('KeyV')
    check($('nhConfirm').open,'exit without cloak')
    click('nhAccept')
    check(get(F.NAV_RESULT)===F.NAV_ESCAPED,'ordinary escape')
    click('nhAgain')
    click('nhHelp')
    $('nhCount').value=2
    $('nhCount').dispatchEvent(new Event('change'))
    check($('nhRival3').disabled,'inactive third slot')
    $('nhVessel').value=F.NAV_VESPER
    click('nhRestart')
    check(get(F.NAV_OPPONENTS)===2,'custom group')
    click('nhAuto') // manual retargeting sequence
    key('KeyX')
    key('KeyA')
    key('Space')
    // Drive the same UI controls without rendering every 200 ms. Check
    // switching the sight automatically after the first real kill.
    let firstLoss=false
    for(let i=0;i<900&&active();i++){
      const primary=get(F.NAV_SELECTED)
      for(const id of [1,2])if(game.readPower(id,0,F.PW_HULL)>0){
        $('nhTarget'+id).click()
        for(const g of [3,1,0,2])if(get(F.NAV_AIM_TARGET,0,g)===id&&get(F.NAV_REASON,0,g)===F.NAV_OK){
          $('nhGroup'+g).click()
          $('nhFire').click()
        }
      }
      $('nhTarget'+primary).click()
      check(game.navalStep(200),'advance guns')
      if(!firstLoss&&!game.readPower(1,0,F.PW_HULL)){
        firstLoss=true
        draw()
        check(active()&&get(F.NAV_SELECTED)===2,'auto target after kill')
        check($('navalTarget').hidden&&$('nhTarget1').disabled&&$('nhTarget1').innerText.includes('Разбит'),'dead ship active')
        key('KeyG')
        check(get(F.NAV_SELECTED)===2,'cycling dead ship')
        controls()
        yield 'survivor'
      }
    }
    draw()
    check(firstLoss&&get(F.NAV_RESULT)===F.NAV_VICTORY&&$('nhOutcome').innerText==='Победа','victory')
    yield 'victory'
    click('nhAgain')
    check(get(F.NAV_OPPONENTS)===2&&get(F.NAV_SELECTED)===1&&get(F.NAV_SECONDS)===0,'repeat after victory')
    click('navalExit')
    check(!scene.active&&bytes()===original,'campaign changed')
    click('titleContinue')
  }
  const flow=tour()
  return async()=>{
    const {value:name,done}=flow.next()
    if(done)return null
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name}
  }
})()
void 0
