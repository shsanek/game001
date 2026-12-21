// Exercise the packaged UI against real Wasm orders, with a deterministic
// clock between frames. The offscreen view cannot capture OS pointer IDs.
window.uiTest=(()=>{
  const scene=menu.naval
  const get=(k,g=0,s=0)=>game.readNaval(s,g,k)
  const power=(k,id=0)=>game.readPower(0,id,k)
  const active=()=>get(F.NAV_RESULT)===F.NAV_LIVE
  const check=(v,why)=>{if(!v)throw Error(why)}
  const center=b=>[b.left+b.width/2,b.top+b.height/2]
  const draw=()=>scene.draw()
  function hit(id){
    const button=$(id),r=button.getBoundingClientRect()
    check(r.width&&r.height&&r.left>=-.5&&r.top>=-.5&&r.right<=W+.5&&r.bottom<=H+.5,id+' outside '+[r.left,r.top,r.width,r.height])
    const target=document.elementFromPoint(...center(r))
    check(!button.disabled&&button.contains(target),id+' covered by '+target?.id)
    return button
  }
  function click(id){
    if(!scene.active)$(id).scrollIntoView({block:'nearest'})
    hit(id).click()
    if(scene.active)draw()
  }
  function key(code,el=window){
    el.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}))
    if(scene.active)draw()
  }
  function steer(direction){
    const was=get(F.NAV_RUDDER_SET)
    if(was===direction)return
    if(was)dispatchEvent(new KeyboardEvent('keyup',{code:was<0?'KeyA':'KeyD'}))
    if(direction)key(direction<0?'KeyA':'KeyD')
    else draw()
  }
  function step(ms){
    while(ms>0&&active()){
      const amount=Math.min(1000,ms)
      check(game.navalStep(amount),'step')
      ms-=amount
    }
    draw()
  }
  function controls(){
    for(const id of ['nhHelp','nhEnemy','nhCompass','navalHome','navalPause','navalTarget'])hit(id)
    for(const el of $('nhDeck').querySelectorAll('button,input')){
      if(!el.offsetWidth)continue
      hit(el.id)
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,el.id+' clipped '+[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
    }
    for(const id of ['nhDeck','nhGrid','nhHelm','nhGuns','nhGuard','nhShield','nhSupply','nhReactor','nhBattery','nhRow0','nhRow3','nhRow4']){
      const box=$(id)
      check(box.scrollWidth<=box.clientWidth+1&&box.scrollHeight<=box.clientHeight+1,id+' overflow '+[box.clientWidth,box.scrollWidth,box.clientHeight,box.scrollHeight])
    }
    for(const item of $('nhDeck').querySelectorAll('.nhPair')){
      check(item.scrollWidth<=item.clientWidth+1,item.parentElement.id+' '+item.innerText+' exceeds row '+Array.from(item.children).map(child=>[child.id,child.clientWidth,child.scrollWidth])+' '+[item.clientWidth,item.scrollWidth])
    }
    for(const id of ['nhContact','nhCourse','nhRelative','nhGap','nhTurn','nhMotion','nhActual','nhSet']){
      const box=$(id)
      check(box.scrollWidth<=box.clientWidth+1&&box.scrollHeight<=box.clientHeight+1,id+' clipped')
    }
    const speeds=$('nhActual').parentElement
    check(speeds.scrollWidth<=speeds.clientWidth+1&&speeds.clientHeight<30,'helm speeds clipped '+[speeds.scrollWidth,speeds.clientWidth,speeds.clientHeight])
    check(document.elementFromPoint(W*.5,H*.42)===$('navalLook'),'view blocked')
  }
  function feed(id,pct){
    const paused=get(F.NAV_PAUSED),setting=get(F.NAV_TARGET_SPEED),course=get(F.NAV_HEADING)
    const slider=hit('nhFeed'+id)
    slider.value=String(pct)
    slider.dispatchEvent(new Event('input',{bubbles:true}))
    draw()
    check(power(F.PW_DISTRIBUTION,id)===pct&&$('nhShare'+id).textContent===pct+'%','split')
    check(!$('nhSheet').open&&get(F.NAV_PAUSED)===paused&&get(F.NAV_TARGET_SPEED)===setting&&get(F.NAV_HEADING)===course,'interrupted steering')
    const shares=[0,3,4].map(i=>+$('nhFeed'+i).value)
    check(shares.reduce((a,b)=>a+b)===100,'unbalanced controls')
    controls()
  }
  const sectors=()=>[0,1,2,3].map(g=>+hit('nhSector'+g).value)
  function shield(g,amount,type='mouse',release='up'){
    const slider=hit('nhSector'+g),r=slider.getBoundingClientRect()
    check(slider.type==='range'&&r.width>90&&r.height>=24,'shield handle '+g+' '+[r.width,r.height])
    const snapshot=()=>[scene.yaw,scene.pitch,scene.scale,get(F.NAV_HEADING),get(F.NAV_PAUSED),
      get(F.NAV_SECONDS),get(F.NAV_RESERVED),power(F.PW_CHARGE,2),power(F.PW_CHARGE,3)].join()
    const before=snapshot()
    function pointer(event,x){
      slider.dispatchEvent(new PointerEvent('pointer'+event,{pointerType:type,pointerId:51,bubbles:true,
        cancelable:true,button:0,buttons:1,clientX:r.left+r.width*x/100,clientY:r.top+r.height/2}))
    }
    pointer('down',+slider.value)
    pointer('move',amount)
    slider.value=amount
    slider.dispatchEvent(new Event('input',{bubbles:true}))
    pointer(release,amount)
    pointer('move',0)
    draw()
    check(before===snapshot()&&!$('nhSheet').open,'shield interrupted helm or spent energy')
    const shares=sectors()
    check(shares[g]===amount&&shares.reduce((a,b)=>a+b)===100,'shield budget')
    shares.forEach((value,i)=>{
      check(Math.round(100*power(F.PW_SHARE,i))===value&&$('nhPart'+i).textContent===value+'%','split '+i)
      check($('nhCharge'+i).textContent===String(Math.ceil(power(F.PW_FIELD,i))),'strength '+i)
      check($('nhSector'+i).getAttribute('aria-valuetext').includes(value+'%'),'accessible share '+i)
    })
    controls()
  }
  function* distances(){
    const text=id=>$(id).textContent
    check(text('nhRange')==='Отрыв от 29,5 км'&&text('nhReserve').includes('от 7,2 км'),'breakaway and cloak distances')
    check(text('nhRelative')==='1,9 / 1,2 км/с'&&$('nhAction').title.includes('1,2 км/с'),'relative speed')
    check(text('nhAction')==='До стыковки '+text('nhGap')&&text('nhGap').endsWith(' км'),'remaining gap')
    click('navalPause')
    step(3660)
    click('navalPause')
    check(Math.round(get(F.NAV_DISTANCE))===185&&text('navalTarget')==='18,5 км','target distance')
    check(get(F.NAV_SPEED)===9&&text('nhActual')==='0,9 км/с'&&text('nhSet')==='Задано 0,9 км/с','longitudinal speed')
    check(text('nhMotion')==='Скорость 0,9 км/с'&&text('nhTurn').endsWith('°/с'),'path speed and yaw')
    controls()
    yield 'distance'
    check(scene.start(31,F.NAV_ARGOS,F.NAV_SWIFT),'slow drill')
    const slider=hit('nhSpeed')
    slider.value=-1
    slider.dispatchEvent(new Event('input',{bubbles:true}))
    click('navalPause')
    step(2200)
    click('navalPause')
    check(Math.abs(get(F.NAV_SPEED)+.15)<1e-8&&text('nhActual')==='−0,015 км/с'&&text('nhSet')==='Задано −0,015 км/с','slow reverse')
    check(text('nhMotion')==='Скорость 0,015 км/с','unsigned path speed')
    controls()
    yield 'slow'
    check(scene.start(31,F.NAV_MANTLE,F.NAV_SWIFT),'turning drill')
    slider.value=-1
    slider.dispatchEvent(new Event('input',{bubbles:true}))
    steer(1)
    click('navalPause')
    step(1660)
    click('navalPause')
    check(get(F.NAV_SPEED)<0&&get(F.NAV_SPEED)>-.01&&text('nhActual')==='>−0,001 км/с','tiny reverse component')
    check(text('nhTurn').endsWith('°/с')&&text('nhMotion').endsWith(' км/с'),'turn and slip')
    controls()
    check(scene.start(31,F.NAV_VESPER,F.NAV_VESPER),'range drill')
    click('nhGroup'+F.NAV_STERN)
    steer(1)
    click('nhAhead')
    click('navalPause')
    for(let i=0;i<240&&get(F.NAV_REASON,F.NAV_STERN)!==F.NAV_FAR;i++){
      if(get(F.NAV_HEADING)>Math.PI*.72&&get(F.NAV_RUDDER_SET))steer(0)
      step(100)
    }
    click('navalPause')
    check(get(F.NAV_REASON,F.NAV_STERN)===F.NAV_FAR&&text('nhPrediction')==='Дальность 31,5 км','gun range')
    controls()
    yield 'range'
    check(scene.start(31,F.NAV_VESPER,F.NAV_SWIFT),'reset after distance drills')
  }
  function* tour(){
    click('titleNew')
    $('worldSeed').value='155'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('startWorld')
    check(journey.saveManual(),'manual slot')
    menu.show()
    const saved=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
    const original=saved()
    click('titleNaval')
    check(active()&&get(F.NAV_PAUSED)&&get(F.NAV_HULL,0,1)===F.NAV_SWIFT,'entry')
    check($('nhFire').classList.contains('nhReady')&&$('nhPrediction').textContent.includes('→'),'ready projection')
    controls()
    yield 'launch'
    yield* distances()
    click('nhGroup3')
    click('nhFire')
    check(get(F.NAV_LAST)===F.NAV_ARC&&$('nhSignal').innerText.includes('Вне дуги'),'fire denied')
    click('nhGroup0')
    click('nhFire')
    const charge=power(F.PW_CHARGE,F.PW_CAPACITOR)
    check(get(F.NAV_RESERVED)>0&&get(F.NAV_PENDING)&&$('nhFire').innerText.includes('Отменить'),'reservation')
    key('KeyF')
    check(!get(F.NAV_RESERVED)&&power(F.PW_CHARGE,F.PW_CAPACITOR)===charge,'free cancellation')
    click('nhFire')
    click('nhGroup1')
    check(!$('nhTrack')&&!$('nhBoard')&&!$('nhFlee'),'automatic button')
    key('KeyE')
    key('KeyG')
    check(get(F.NAV_TRACK_GROUP)===-1&&get(F.NAV_RUDDER_SET)===0,'weapon selection steered the ship')
    steer(-1)
    check(get(F.NAV_PLOT_HEADING,20)<get(F.NAV_HEADING),'port preview')
    const plot=$('nhRoute').getAttribute('d')
    yield 'queue'
    scene.look(-1.3,.55)
    draw()
    check($('nhRoute').getAttribute('d')===plot,'camera changed plot')
    controls()
    steer(-1)
    check(get(F.NAV_RUDDER_SET)===-1,'left')
    steer(1)
    check(get(F.NAV_RUDDER_SET)===1,'right')
    check(get(F.NAV_PLOT_HEADING,20)>get(F.NAV_HEADING)&&$('nhRoute').getAttribute('d')!==plot,'starboard preview')
    steer(0)
    const slider=hit('nhSpeed')
    slider.value=100
    slider.dispatchEvent(new Event('input',{bubbles:true}))
    draw()
    check(get(F.NAV_SPEED)!==get(F.NAV_TARGET_SPEED)&&get(F.NAV_THROTTLE_SET)===1,'throttle')
    steer(-1)
    scene.look(-.32,.83)
    scene.zoom(.6)
    draw()
    yield 'helm'
    steer(0)
    click('nhCoast')
    check(get(F.NAV_MODE)===F.NAV_DRIFT&&!power(F.PW_INPUT,0),'powered neutral')
    key('KeyX')
    check(get(F.NAV_MODE)===F.NAV_HELM&&get(F.NAV_THROTTLE_SET)===0&&get(F.NAV_SPEED)>0,'stop and inertia')
    click('nhBack')
    check(get(F.NAV_TARGET_SPEED)<0,'reverse')
    key('KeyW')
    check(get(F.NAV_THROTTLE_SET)>-.3,'speed key')
    click('nhAhead')
    controls()
    check(!$('nhRing')&&!$('nhDot')&&get(F.NAV_PENDING,F.NAV_BOW),'old focus or lost order')
    const [bow,right,stern,left]=[0,1,2,3].map(g=>hit('nhSector'+g).getBoundingClientRect())
    check(bow.bottom<left.top&&left.bottom<stern.top&&left.right<right.left&&right.top===left.top,'spatial layout')
    shield(F.NAV_STERN,100,'mouse','cancel')
    check(sectors().join()==='0,0,100,0','mouse to stern')
    shield(F.NAV_BOW,50,'touch')
    check(sectors().join()==='50,0,50,0','opposite shields')
    click('nhEqualize')
    check(sectors().join()==='25,25,25,25','reset')
    const keyboard=hit('nhSector1'),view=scene.yaw
    keyboard.focus()
    const arrow=new KeyboardEvent('keydown',{code:'ArrowRight',bubbles:true,cancelable:true})
    check(keyboard.dispatchEvent(arrow)&&scene.yaw===view,'keep native range keys')
    shield(F.NAV_LEFT,10)
    shield(F.NAV_RIGHT,85,'touch')
    check(power(F.PW_SHARE,1)>.84,'touch to starboard')
    yield 'guard'
    click('navalHome')
    check(!$('nhSheet').open&&get(F.NAV_PAUSED),'no power sheet')
    click('nhFirst5')
    check(power(F.PW_PRIORITY)===F.PW_CLOAK,'priority')
    click('nhBoost0')
    check(power(F.PW_BOOST_LEFT)>0&&power(F.PW_CONDITION)<100,'boost cost')
    click('nhBoost0')
    check($('nhSignal').textContent.includes('Уже включено'),'unavailable boost')
    controls()
    yield 'grid'
    check(scene.active&&!$('nhSheet').open,'direct power orders')
    click('nhCloak')
    check(power(F.PW_HIDDEN)&&$('nhSignal').textContent.includes('МВт'),'cloak forecast')
    check($('nhSignal').textContent.includes('запас 17,5 км')&&$('nhRange').textContent==='Отрыв от 13,5 км','cloak margin '+$('nhSignal').textContent)
    yield 'cloak'
    key('Space',$('nhFire'))
    step(420)
    key('Space')
    check(!power(F.PW_HIDDEN)&&get(F.NAV_SHOTS)===1&&get(F.NAV_PAUSED),'queued fire and reveal')
    click('nhHelp')
    check(!$('nhDrill').hidden&&$('nhDetails').scrollWidth<=$('nhDetails').clientWidth+1,'training controls')
    const manual=$('nhManual').textContent.replaceAll('\u00a0',' ')
    for(const hint of ['1,8 км','1,2 км/с','29,5 км','13,5 км'])check(manual.includes(hint),'manual '+hint)
    yield 'manual'
    $('nhVessel').value=F.NAV_ARGOS
    $('nhRival').value=F.NAV_NEEDLE
    click('nhRestart')
    check(get(F.NAV_HULL)===F.NAV_ARGOS&&get(F.NAV_HULL,0,1)===F.NAV_NEEDLE,'drill selection')
    key('KeyP')
    check(power(F.PW_PRIORITY)===F.PW_CLOAK,'priority shortcut')
    click('nhCloak')
    key('KeyV')
    check(get(F.NAV_MODE)===F.NAV_HELM&&power(F.PW_HIDDEN)&&!$('nhConfirm').open,'premature escape')
    key('KeyN')
    click('navalPause')
    step(2800)
    click('nhAction')
    check(!get(F.NAV_CAN_LEAVE)&&!$('nhConfirm').open&&$('nhSignal').innerText.includes('13,5 км'),'premature exit')
    step(2000)
    check(get(F.NAV_CAN_LEAVE)&&active()&&!get(F.NAV_PAUSED),'unannounced escape')
    click('nhAction')
    check($('nhConfirm').open&&get(F.NAV_PAUSED),'confirm escape')
    click('nhStay')
    check(active()&&get(F.NAV_CAN_LEAVE),'cancel escape')
    key('KeyV')
    click('nhAccept')
    check(get(F.NAV_RESULT)===F.NAV_ESCAPED,'escape')
    yield 'escape'
    click('nhAgain')
    click('nhBack')
    key('Space')
    step(3200)
    key('Space')
    scene.look(.75,.85)
    scene.zoom(.54)
    draw()
    check(get(F.NAV_SPEED)<0&&get(F.NAV_TARGET_SPEED)<0,'reverse inertia')
    check($('nhVelocity').getAttribute('transform').includes('180'),'reverse vector')
    controls()
    yield 'reverse'
    check(scene.start(31,F.NAV_ARGOS,F.NAV_NEEDLE),'dock drill')
    click('nhFirst5')
    click('nhCloak')
    click('nhAhead')
    steer(-1)
    click('navalPause')
    step(3000)
    steer(0)
    for(let i=0;i<100&&get(F.NAV_BOARD_GAP)>0;i++)step(100)
    check(get(F.NAV_BOARD_GAP)<=0&&get(F.NAV_RELATIVE_SPEED)>get(F.NAV_DOCK_SPEED),'fast pass')
    key('KeyB')
    check(active()&&!get(F.NAV_PAUSED)&&!$('nhConfirm').open,'unsafe dock')
    check($('nhSignal').textContent.includes('1,2 км/с'),'unsafe docking speed notice')
    for(let i=0;i<45&&!get(F.NAV_CAN_DOCK);i++)step(100)
    check(get(F.NAV_CAN_DOCK)&&active(),'dock window')
    click('nhAction')
    check($('nhConfirm').open&&get(F.NAV_PAUSED),'confirm boarding')
    yield 'lock'
    click('nhStay')
    check(active()&&get(F.NAV_CAN_DOCK),'cancel boarding')
    key('KeyB')
    click('nhAccept')
    check(get(F.NAV_RESULT)===F.NAV_BOARDED,'boarding')
    yield 'board'
    click('nhReturn')
    click('titleNaval')
    key('Space')
    step(180000)
    check(get(F.NAV_RESULT)===F.NAV_DEFEAT&&$('nhOutcome').textContent==='Поражение','defeat')
    yield 'defeat'
    click('nhAgain')
    click('nhAuto') // precise timing of a manual broadside
    click('nhFire')
    click('nhGroup1')
    steer(-1)
    shield(F.NAV_RIGHT,85,'touch')
    click('navalTarget')
    click('navalPause')
    let shot=false
    while(active()){
      const offset=get(F.NAV_OFFSET,1)
      const rudder=Math.abs(offset)<.2?0:Math.sign(offset)
      if(rudder!==get(F.NAV_RUDDER_SET))steer(rudder)
      check(get(F.NAV_MODE)===F.NAV_HELM,'manual broadside')
      const ready=get(F.NAV_REASON,1)===F.NAV_OK
      check(ready===$('nhFire').classList.contains('nhReady'),'stale ready state')
      if(ready){
        click('nhFire')
        check(get(F.NAV_SHOTS,1)>0&&power(F.PW_RELOAD,1)>0,'broadside')
        if(!shot){
          shot=true
          step(120)
          key('Space')
          controls()
          yield 'salvo'
          key('Space')
          step(240)
          continue
        }
      }
      step(360)
    }
    check(get(F.NAV_RESULT)===F.NAV_VICTORY&&get(F.NAV_HITS,1)>0&&$('nhOutcome').innerText==='Победа','victory')
    yield 'victory'
    click('nhReturn')
    // Rotate away from the stern and actually fire every group on target.
    for(const g of [F.NAV_BOW,F.NAV_RIGHT,F.NAV_STERN,F.NAV_LEFT]){
      click('titleNaval')
      click('nhAuto')
      const yaw=g%2?1.95:-2.3
      scene.look(yaw,.23)
      draw()
      click('nhGroup'+g)
      check($('nhGroup'+g).getAttribute('aria-pressed')==='true'&&get(F.NAV_TRACK_GROUP)===-1,'group selected after orbit '+g)
      if(get(F.NAV_REASON,g)===F.NAV_ARC){
        const direction=get(F.NAV_OFFSET,g)<0?'влево':'вправо'
        check($('nhPrediction').innerText.includes(direction),'wrong helm advice '+g)
        steer(direction==='влево'?-1:1)
      }
      click('navalPause')
      for(let j=0;j<20&&get(F.NAV_REASON,g)!==F.NAV_OK;j++)step(500)
      click('navalPause')
      controls()
      check(get(F.NAV_REASON,g)===F.NAV_OK&&scene.yaw===yaw,'ready after orbit '+g)
      click('nhFire')
      check(get(F.NAV_PENDING,g),'queued correct group '+g)
      if(g===F.NAV_RIGHT){
        click('nhBoost4')
        const before=power(F.PW_CHARGE,F.PW_CAPACITOR)
        check(power(F.PW_BOOST_REASON,F.PW_DRIVE)===F.PW_PEAK,'peak forecast')
        click('nhBoost0')
        check(get(F.NAV_LAST)===F.NAV_POWER+F.PW_PEAK&&$('nhSignal').textContent.includes('Превышен пик'),'peak refusal')
        check(power(F.PW_CHARGE,F.PW_CAPACITOR)===before&&get(F.NAV_PENDING,g),'queue kept')
        yield 'peak'
      }
      click('navalPause')
      check(get(F.NAV_SHOTS,g)===1,'discharge group '+g)
      click('navalExit')
    }
    click('titleNaval')
    click('nhCloak')
    click('nhBoost0')
    click('nhAhead')
    steer(1)
    click('navalPause')
    step(20)
    click('navalPause')
    check(power(F.PW_REVEALED)===F.PW_OVERLOAD&&$('nhSignal').textContent.includes('мало мощности'),'cloak overload')
    yield 'overload'
    // Same live drill as the energy accounting test in tests/core/grid31.mjs.
    check(scene.start(31,F.NAV_VESPER,F.NAV_MANTLE),'load drill')
    click('nhAuto')
    check($('nhFlow').innerText==='Стабильно'&&power(F.PW_DRAW)>0,'steady power')
    click('nhGroup1')
    steer(-1)
    click('nhGroup0')
    click('nhFire')
    click('nhGroup1')
    shield(F.NAV_RIGHT,85)
    click('nhAhead')
    click('navalPause')
    step(2900)
    click('nhFire')
    step(2400)
    check($('nhFlow').innerText.includes('Разряд')&&$('nhTime').innerText.includes('До нуля'),'battery out')
    check(power(F.PW_INPUT,3)>0&&power(F.PW_REGEN,1)>0&&power(F.PW_UNSERVED)>0,'loaded bus')
    controls()
    yield 'under-load'
    step(720)
    steer(0)
    click('nhFire')
    feed(F.PW_CAPACITOR,0)
    step(2400)
    check(power(F.PW_SALVO_TIME,1)===-1&&power(F.PW_INPUT,3)===0,'weapon supply off')
    check($('nhFlow').innerText.includes('Заряд')&&$('nhTime').innerText.includes('100%'),'battery in')
    click('navalPause')
    const stores=[power(F.PW_CHARGE,2),power(F.PW_CHARGE,3)]
    feed(F.PW_CAPACITOR,1)
    check(power(F.PW_SALVO_TIME,1)>5&&$('nhWait').innerText.includes('5,2'),'slow')
    yield 'charging'
    feed(F.PW_CAPACITOR,30)
    check(power(F.PW_SALVO_TIME,1)===.6&&$('nhWait').innerText.includes('0,6'),'fast')
    check($('nhSignal').innerText.includes('Ход −')&&$('nhSignal').innerText.includes('Оружие +'),'transfer')
    yield 'rebalanced'
    feed(F.PW_DRIVE,10)
    check(power(F.PW_INPUT,0)<4&&power(F.PW_RESPONSE)<.4,'weak thrust')
    feed(F.PW_SHIELD,0)
    check(power(F.PW_REGEN,1)===0,'regen off')
    check(power(F.PW_CHARGE,2)===stores[0]&&power(F.PW_CHARGE,3)===stores[1],'unpaid energy')
    feed(F.PW_SHIELD,50)
    click('navalPause')
    step(600)
    check(get(F.NAV_REASON,1)===F.NAV_OK,'correct prediction')
    click('nhFire')
    check(get(F.NAV_SHOTS,1)===3,'live shot')
    check(scene.start(31,F.NAV_VESPER,F.NAV_SWIFT),'shield drill')
    click('nhAuto')
    feed(F.PW_SHIELD,0)
    steer(-1)
    click('navalPause')
    step(2200)
    check(get(F.NAV_INCOMING,1)===1&&$('nhField1').classList.contains('nhUnderFire'),'incoming fire')
    yield 'incoming'
    step(12200)
    check(get(F.NAV_INCOMING,3)===2&&$('nhField3').classList.contains('nhStruck'),'port hit')
    shield(F.NAV_BOW,0)
    shield(F.NAV_STERN,0)
    check(!get(F.NAV_PAUSED)&&sectors().join()==='0,50,0,50','live opposite sides')
    check(!power(F.PW_REGEN,3)&&!power(F.PW_REGEN,1),'unpowered recharge')
    click('navalPause')
    feed(F.PW_SHIELD,50)
    shield(F.NAV_LEFT,60)
    check($('nhRate3').textContent==='+4,8/с'&&$('nhRate1').textContent==='+3,2/с','proportional rates')
    yield 'opposite'
    click('navalPause')
    step(500)
    check(Math.abs(power(F.PW_FIELD,1)-1.6)<1e-8&&Math.abs(power(F.PW_FIELD,3)-20)<1e-8,'live field gain')
    click('nhEqualize')
    check(sectors().join()==='25,25,25,25'&&!get(F.NAV_PAUSED),'live reset')
    check(scene.start(0,F.NAV_VESPER,F.NAV_SWIFT),'damage drill')
    click('nhAuto')
    feed(F.PW_SHIELD,0)
    steer(1)
    click('navalPause')
    step(33000)
    click('navalPause')
    for(const i of [1,2])check(power(F.PW_CONDITION,i)<100&&$('nhHealth'+i).classList.contains('nhWarning'),'damaged source '+i)
    check($('nhProduction').innerText.includes('/ 25 МВт')&&$('nhCapacity').innerText.includes('104,5 / 126 МДж'),'derating')
    controls()
    yield 'damaged'
    click('navalExit')
    check(!scene.active&&saved()===original,'campaign isolation')
    let finished=[],saves=0
    game.startNaval(31,F.NAV_VESPER,F.NAV_NEEDLE)
    check(game.navalOrder(F.NAV_TRACK,F.NAV_RIGHT,0),'legacy aim state')
    const legacySpeed=get(F.NAV_TARGET_SPEED)
    check(scene.openEncounter(result=>finished.push(result),()=>{saves++;return 'Сохранено'}),'encounter')
    check(get(F.NAV_MODE)===F.NAV_HELM&&get(F.NAV_TARGET_SPEED)===legacySpeed,'legacy steering reset')
    key('Escape')
    check(scene.active&&$('navalExit').hidden,'locked encounter')
    click('nhSave')
    check(scene.active&&saves===1&&get(F.NAV_PAUSED)&&$('nhSignal').innerText==='Сохранено','save callback')
    yield 'saved'
    click('nhHelp')
    check($('nhDrill').hidden,'no restart')
    click('nhDismiss')
    steer(-1)
    click('nhAhead')
    key('Space')
    check($('nhSave').hidden,'hide save when running')
    step(1600)
    steer(0)
    step(12400)
    key('KeyX')
    for(let i=0;i<25&&!get(F.NAV_CAN_DOCK);i++)step(100)
    key('KeyB')
    check($('nhConfirm').open&&!finished.length,'defence or attack confirmation')
    click('nhAccept')
    check($('nhAgain').hidden&&!finished.length,'pending acknowledgment')
    click('nhReturn')
    check(finished.length===1&&finished[0]===F.NAV_BOARDED&&!scene.close(),'acknowledge once')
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
