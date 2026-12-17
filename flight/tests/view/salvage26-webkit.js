// Offscreen WKWebView. Wreck routes from the campaign title
// through the actual tactical buttons, a fitting or sale and a manual slot.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
    button.click()
    paint()
  }
  function arrive(seed){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint()
      update()
      paint()
    }
    click('#dock')
    click('#portOrders')
    click('[data-job="6"]')
    check($('portJobs').innerText.includes('Снять детали с сухогруза'),'Posting')
  }
  function settle(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<24;i++)tactical.tickEntry(.1,2)}
    finally{delete document.hidden}
    paint()
  }
  function step(){
    check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Step')
    settle()
  }
  function walk(cell){
    tactical.select(cell)
    check(read(F.SELECTED)===cell,'Selection '+cell)
    click('#move')
    settle()
    check(game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)===cell,'Movement '+cell)
  }
  function until(actor,round){
    for(let i=0;i<100&&(read(F.ACTIVE)!==actor||read(F.ROUND)!==round);i++)step()
    check(read(F.ROUND)===round&&read(F.ACTIVE)===actor,'Turn '+actor+' in '+round)
  }
  function shoot(p){
    if(read(F.SELECTED)!==p)tactical.select(p)
    check(read(F.SELECTED)===p,'Aim '+p)
    click('#move')
    settle()
  }
  function expectSlot(verb,available){
    const button=$('scrapAct')
    check($('actionBar').contains(button)&&!$('scrapPanel').contains(button),'Action bar')
    check(!button.hidden&&button.disabled===!available,verb+' availability')
    check($('scrapVerb').textContent===verb&&button.title.includes('0 ОД'),verb+' price and caption')
    check(button.querySelector('svg path')&&button.querySelector('small').clientWidth,verb+' icon and cost')
    check($('orders').lastElementChild.getBoundingClientRect().right<=button.getBoundingClientRect().left,'Adjacent commands')
  }
  function* special(trip){
    const zero=trip==='zero',intercept=trip==='intercept',dropped=trip==='dropped'
    arrive(zero?25:intercept?1:dropped?0:46)
    click('.jobMain');click('.jobMain')
    tactical.skipEntry()
    settle()
    if(zero){
      until(0,1)
      walk(512)
      click('#orders [aria-keyshortcuts="U"]')
      settle()
      yield 'pipe'
      click('#move')
      settle()
      walk(597)
      check(game.readGame(F.UNIT,0,F.AP)===0&&job(F.SALVAGE_PART)===1,'Last AP at pump')
      const revision=read(F.REVISION)
      Object.defineProperty(document,'hidden',{value:false,configurable:true})
      try{for(let n=0;n<12;n++)tactical.tickEnd(.1)}
      finally{delete document.hidden}
      check(read(F.REVISION)===revision&&read(F.REMAINING_COMMAND)===F.JOB_ORDER,'No skip at 0 AP')
      expectSlot('Снять',true)
      check($('details').innerText.includes('Откроют огонь'),'Warn about hostilities')
      yield 'zero'
      dispatchEvent(new KeyboardEvent('keydown',{code:'KeyV'}))
      settle()
      check(job(F.SALVAGE_CARRIER,1)===0&&read(F.REMAINING_COMMAND)===F.END_TURN,'Shortcut')
      Object.defineProperty(document,'hidden',{value:false,configurable:true})
      try{for(let n=0;n<6;n++)tactical.tickEnd(.1)}
      finally{delete document.hidden}
      check(read(F.ACTIVE)!==0,'Auto-end after taking the pump')
      until(2,2)
    }else if(dropped||intercept){
      const moves=dropped?[[1,1,668],[2,1,709],[0,1,708],[1,2,672],[2,2,713],[0,2,750]]:
        [[2,1,554],[0,1,514],[2,2,558],[0,2,557]]
      for(const [a,r,p] of moves){until(a,r);walk(p)}
      until(dropped?1:2,6)
      shoot(dropped?711:480)
      if(dropped){
        check(job(F.SALVAGE_DROPPED,0)===1,'Dropped at carrier')
        tactical.select(711)
        expectSlot('Поднять',false)
        click('#move')
        settle()
      }else check(job(F.SALVAGE_INTERCEPT)===1,'Stunned carrier')
      const actor=read(F.ACTIVE),ap=()=>game.readGame(F.UNIT,actor,F.AP),before=ap()
      expectSlot(dropped?'Поднять':'Перехватить',true)
      yield trip
      click('#scrapAct')
      check(ap()===before&&job(F.SALVAGE_CARRIER,0)===actor,'Free pick-up')
      expectSlot('Погрузить',false)
    }else{
      for(let r=2;r<=4;r++){until(2,r);shoot(516);shoot(516)}
      until(1,6)
      check(job(F.SALVAGE_HOLD,1)===2&&!job(F.SALVAGE_HOLD),'Rival pump aboard')
      check(journey.saveManual(),'Manual before victory')
      shoot(550)
      check(read(F.OUTCOME)===F.VICTORY&&job(F.SALVAGE_SWEEP)===1,'Full victory')
      check(job(F.SALVAGE_HOLD)===7&&!job(F.SALVAGE_HOLD,1),'Three parts')
      check($('scrapMarks').hidden&&$('scrapPanel').hidden&&$('scrapAct').hidden&&!$('scrapList').open,'No collection')
      check($('outcomeName').innerText.includes('весь лом')&&salvageParts.every(name=>$('outcomeSummary').innerText.includes(name)),'Manifest')
      yield 'sweep'
      click('#backToMap')
      click('#jobRoute')
      check(document.querySelectorAll('.scrapPay').length===3&&$('portJobs').innerText.includes('Весь лом на борту'),'Redeem cargo')
      yield 'all'
      const before=read(F.CREDITS),due=job(F.JOB_DUE)
      let revenue=0
      for(let i=0;i<3;i++){
        revenue+=job(F.SALVAGE_PRICE,i)
        click('#sellPart'+i)
        check(!$('sellPart'+i)&&read(F.CREDITS)===before+revenue,'Sold once')
      }
      click('.jobMain')
      check(read(F.CREDITS)===before+revenue+due,'Rewards')
      click('#portBack');click('#leavePort')
      check(journey.loadManual(),'Resume before final blow')
      settle()
    }
    check(journey.saveManual(),'Manual slot')
  }
  function* scenes(){
    if(!['core','pact'].includes(window.packTrip))return yield* special(window.packTrip)

    const core=window.packTrip==='core',part=core?2:0
    arrive(1)
    const before=read(F.CREDITS)
    if(!core)yield 'posting'
    click('.jobMain')
    const total=job(F.JOB_TOTAL)
    check(job(F.JOB_ACTION)===F.JOB_LAND,'Signed')
    click('.jobMain')
    check(tactical,'Battle')
    tactical.skipEntry()
    settle()
    check(job(F.SALVAGE_CELL,0)===514&&job(F.SALVAGE_CELL,2)===599,'Board plan')
    if(!core){
      expectSlot('Снять',false)
      check(job(F.SALVAGE_PRICE,0)===590&&job(F.SALVAGE_RACE)===4,'Demand')
      yield 'landing'
      const selected=read(F.SELECTED)
      $('partMed').dispatchEvent(new PointerEvent('pointerenter',{pointerType:'mouse'}))
      paint()
      check($('details').innerText.includes('590 кр.')&&$('details').innerText.includes('гексах'),'Hover')
      check(read(F.SELECTED)===selected&&$('move').hidden&&$('partMed').classList.contains('highlight'),'Passive highlight')
      $('partMed').dispatchEvent(new PointerEvent('pointerleave'))
      paint()
      click('#partMed')
      check(read(F.SELECTED)===514&&$('details').innerText.includes('Снять · 0 ОД'),'Target selection')
      yield 'route'
      click('#cancelOrder')
      click('#scrapRadio')
      check($('scrapList').open&&!$('scrapSplit').hidden,'Offer')
      yield 'radio'
      // Exercise the last free radio command as well as an early pact.
      const settleLater=innerWidth<720
      click(settleLater?'#scrapBack':'#scrapSplit')
      walk(514)
      check(job(F.SALVAGE_ACTION)===F.JOB_STRIP,'Med station')
      expectSlot('Снять',true)
      yield 'strip'
      click('#scrapAct')
      check(job(F.SALVAGE_CARRIER,0)===2,'Part carrier')
      if(settleLater){
        check(read(F.REMAINING_ACTION)===F.JOB_SPLIT&&$('turnHint').textContent==='Раздел','Free radio')
        click('#scrapRadio')
        click('#scrapSplit')
      }
      check(job(F.SALVAGE_PACT)===1,'Split')
      until(12,1)
      const pump=job(F.SALVAGE_CELL,1)
      check(pump>=0,'Loose pump')
      step()
      check(job(F.SALVAGE_CARRIER,1)===12&&job(F.SALVAGE_CELL,1)===pump,'Visible over screen')
      camera.centre(pump,true)
      camera.scale(innerWidth>720?.77:.68)
      camera.pan(-innerWidth*.11,0)
      yield 'pump'
      step()
      check(job(F.SALVAGE_CARRIER,1)===-2&&job(F.SALVAGE_CELL,1)===-3,'Rival out of sight')
      until(2,2)
      check(job(F.SALVAGE_HOLD,1)===2,'Rival deposit')
      walk(512)
    }else{
      until(0,1)
      walk(554)
      until(0,2)
      walk(558)
      until(0,3)
      walk(599)
      check(job(F.SALVAGE_ACTION)===F.JOB_STRIP,'Air')
      yield 'core'
      click('#scrapAct')
      check(job(F.SALVAGE_PACT)<0&&job(F.SALVAGE_CARRIER,2)===0,'Dispute')
      walk(560)
      until(0,4)
      walk(556)
      until(0,5)
      walk(513)
      until(0,6)
      walk(512)
      yield 'dispute'
    }
    check(job(F.SALVAGE_ACTION)===F.JOB_STOW,'Unload')
    expectSlot('Погрузить',true)
    if(!core)yield 'stow'
    click('#scrapAct')
    check(job(F.SALVAGE_ACTION)===F.JOB_DEPART,'Return')
    check(journey.saveManual(),'Manual slot')
    click('#scrapRadio')
    check($('scrapList').open&&!$('scrapLeave').hidden,'Crew')
    if(!core)yield 'aboard'
    click('#scrapLeave')
    check(read(F.OUTCOME)===F.VICTORY&&$('outcomeSummary').textContent.includes('Скат'),'Result')
    if(core)yield 'rivals'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM&&document.querySelector('.jobMain').disabled,'Cargo secured')
    yield core?'sell':'fit'
    click(core?'#sellPart2':'#fitPart0')
    check(!job(F.SALVAGE_HOLD)&&!document.querySelector('.jobMain').disabled,'Part spent')
    if(!core)check(game.readGame(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED),'Fitted')
    if(!core)yield 'installed'
    click('.jobMain')
    check(read(F.CREDITS)===before+total+(core?740:0)&&job(F.JOB_ID)<0,'Money')
    click('#portBack')
    click('#leavePort')
    check(journey.loadManual()&&job(F.SALVAGE_ACTION)===F.JOB_DEPART,'Restored')
    check(job(F.SALVAGE_HOLD)===(1<<part),'Restored part')
    settle()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#scrapPanel,#scrapList,#scrapMarks button,.scrapPay,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.matches('#scrapMarks button')||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    for(const el of document.querySelectorAll('#commandDeck,#actionBar,#inHand,#orders,#orders button,#scrapAct,#intent,#details,#route')){
      if(!el.clientWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'Clipping '+(el.id||el.innerText)+' '+name+' '+[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
    }
    const boxes=[]
    for(const el of document.querySelectorAll('#scrapMarks button,#pipeSignA,#pipeSignB,#propMarks span')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      for(const b of boxes)check(r.right<=b.left||r.left>=b.right||r.top>=b.bottom||r.bottom<=b.top,'Labels '+el.innerText+' '+name)
      boxes.push(r)
    }
    return {name,portraits:[]}
  }
})()
void 0
