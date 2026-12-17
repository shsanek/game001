// Real campaign, WebKit offscreen. With a pre-screen bundle the same
// camera and crew positions reproduce the old occlusion.
window.uiTest=(()=>{
  const tile=(p,k)=>game.readGame(F.TILE,p,k)
  const field=k=>game.readGame(F.ACTION,0,k)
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
  function centre(angle=0){
    camera.home(tile(595,F.X)-.8,tile(595,F.Z)-.3)
    camera.rotate(angle)
    camera.scale(Math.min(94,innerWidth/14)/camera.zoom)
    paint()
  }
  function* scenes(){
    arrive(window.packTrip==='duel'?53:25)
    click('.jobMain')
    click('.jobMain')
    tactical.skipEntry()
    settle()
    if(window.packTrip==='duel'){
      for(const round of [1,3]){
        until(2,round)
        camera.home(tile(593,F.X),tile(593,F.Z)-.4)
        camera.scale(Math.min(68,innerWidth/19)/camera.zoom)
        paint()
        tap(557)
        check(/10,5%.*42% × 25%.*укрытие/.test($('details').innerText),'Cover '+$('details').innerText)
        if(round===1)yield 'duel'
        click('#move')
        settle()
        check(field(F.TARGET)===556&&!field(F.HIT),'Screen caught shot')
      }
      until(12,3)
      check(game.previewAttack(12,589)&&game.actionInfo(F.PROBABILITY)===42,'Return fire preview')
      step()
      check(field(F.FROM_CELL)===557&&field(F.AIM_CELL)===589&&field(F.HIT)===1,'AI reply')
      check(!field(F.OBSTRUCTIONS)&&field(F.PROBABILITY)===42,'No outgoing penalty')
      yield 'reply'
      until(2,4)
      check(journey.saveManual(),'Duel saved')
      return
    }
    until(2,1)
    walk(592)
    until(2,2)
    centre(-.12)
    check(tile(558,F.PIPE_END)===1&&tile(514,F.PROP_KIND)===F.PULSE_DRUM,'Fittings')
    check(job(F.SALVAGE_CELL,0)===710&&job(F.SALVAGE_CELL,1)===597,'Deck layout')
    check(journey.saveManual(),'Manual')
    if(window.packTrip==='before'){
      check(tile(556,F.COVER)===F.HIGH_COVER&&!tile(557,F.VISIBLE),'Old wall')
      yield 'before'
      return
    }
    check(tile(556,F.COVER)===F.LOW_COVER&&tile(557,F.VISIBLE),'New screen')
    yield 'after'
    tap(556)
    check($('move').disabled&&$('details').innerText.includes('Можно стрелять поверх'),'Rail description '+$('details').innerText)
    yield 'rail'
    tap(557)
    const description=$('details').innerText
    check(/7,5%.*30% × 25%.*укрытие/.test(description),'Aim '+description)
    check(!$('move').disabled&&$('move').textContent==='Атаковать','Attack enabled')
    yield 'aim'
    click('#move')
    settle()
    check(field(F.AIM_CELL)===557&&field(F.COVER_ROLL)===59&&field(F.TARGET)===556,'Impact')
    check(field(F.PROBABILITY)===7.5&&field(F.PASS_CHANCE)===25,'Committed odds')
    yield 'impact'
    centre(2.85)
    yield 'reverse'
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
