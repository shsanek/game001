// Port, both lift controls, an escorted trip across the upper deck and
// the two consequences. Offscreen WebKit reloads the same manual slot.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=k=>game.readGame(F.JOB,-1,k)
  const cell=i=>game.readGame(F.UNIT,i,F.CELL)
  const tile=(i,k)=>game.readGame(F.TILE,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
    button.click()
    paint()
  }
  function wait(){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<36;i++)tactical.tickEntry(.1,2)}
    finally{delete document.hidden}
    paint()
  }
  function until(actor,round){
    for(let i=0;i<30&&(read(F.ACTIVE)!==actor||read(F.ROUND)!==round);i++){
      check(tactical.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN),'Step')
      wait()
    }
    check(read(F.ROUND)===round&&read(F.ACTIVE)===actor,'Turn '+actor+' in '+round)
  }
  function tap(id){
    const x=game.projectHex(id,F.X,...camera.view),y=game.projectHex(id,F.Y,...camera.view)
    check(document.elementFromPoint(x,y)===canvas,'Covered hex '+id+' at '+[x,y])
    check(tactical.pick(x,y)===id,'Pick '+id+' got '+tactical.pick(x,y))
    const p={clientX:x,clientY:y,isPrimary:true,button:0,pointerId:85}
    canvas.setPointerCapture=()=>{}
    try{canvas.onpointerdown(p);canvas.onpointerup(p)}finally{delete canvas.setPointerCapture}
    paint()
    check(read(F.SELECTED)===id,'Select '+id)
  }
  function walk(id){
    const pilot=read(F.ACTIVE)
    check(read(F.SELECTED)===id,'Selection '+id+' actual '+read(F.SELECTED))
    click('#move')
    wait()
    check(cell(pilot)===id,'Arrival '+id)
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
      journey.checkpoint();update();paint()
    }
  }
  function* scenes(){
    const master=window.packTrip==='master'
    if(master){
      // In release 31 a different port needs workers evacuated. Check
      // the live listing before replaying the older signed agreement.
      arrive(4)
      click('#dock');click('#portOrders')
      const row='[data-job="'+F.JOB_SHIFT+'"]'
      check(document.querySelector(row+' .jobNeed'),'Workshop demand')
      yield 'board'
      click(row)
      check($('portJobs').innerText.includes('Вывести рабочих из цеха'),'Current listing')
      yield 'posting'
      const total=game.readGame(F.JOB,F.JOB_SHIFT,F.JOB_TOTAL),money=read(F.CREDITS)
      click('.jobMain')
      check(job(F.JOB_KIND)===F.JOB_SHIFT&&job(F.JOB_TOTAL)===total&&
        read(F.CREDITS)===money+job(F.JOB_ADVANCE),'Current agreement')
      click('#portBack');click('#leavePort');menu.show()
    }
    arrive(1)
    signedJob31(F.JOB_SHIFT,check,click)
    check($('portJobs').innerText.includes('Вывести рабочих из цеха'),'Posting')
    if(master)yield 'signed'
    const before=read(F.CREDITS)-job(F.JOB_ADVANCE)
    const total=job(F.JOB_TOTAL)
    click('.jobMain')
    check(tactical&&job(F.SHIFT_STAGE)===0,'Workshop')
    tactical.skipEntry()
    wait()
    const l=job(F.SHIFT_LOWER),u=job(F.SHIFT_UPPER),e=job(F.SHIFT_EXIT)
    until(2,1)
    click('#shiftLocate')
    if(master)yield 'arrival'
    walk(l)
    check(job(F.SHIFT_ACTION)===F.JOB_SHIFT_POWER,'Power')
    if(master)yield 'lower'
    click('#shiftAction')
    until(0,1)
    click('#catwalk')
    click('#shiftLocate')
    check(tile(u,F.OTHER_FLOOR)===l&&read(F.CAMERA_FLOOR)===1,'Lift floors')
    walk(u)
    check(job(F.SHIFT_ACTION)===F.JOB_SHIFT_LIFT&&cell(2)===l,'Lift')
    if(master)yield 'upper'
    click('#shiftAction')
    check(job(F.SHIFT_WORKERS)===u,'Workers raised')
    until(0,2)
    tactical.reveal(u+3,true)
    paint()
    tap(u+4)
    if(master)yield 'gallery'
    walk(u+4)
    check(job(F.SHIFT_WORKERS)===u+4,'Follow')
    check(journey.saveManual(),'Manual')
    until(0,3)
    click('#shiftLocate')
    walk(e)
    check(job(F.SHIFT_WORKERS)===e&&job(F.SHIFT_ACTION)===F.JOB_SHIFT_EXIT,'At exit')
    if(master)yield 'exit'
    click('#shiftAction')
    check(read(F.OUTCOME)===F.VICTORY&&game.readGame(F.UNIT,12,F.HP)>0,'Escaped')
    if(master)yield 'safe'
    click('#backToMap')
    click('#jobRoute')
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim')
    if(master)yield 'choice'
    click(master?'.jobControls button:nth-child(2)':'.jobMain')
    check(read(F.CREDITS)===before+total&&job(F.JOB_ID)<0,'Money')
    click('#portBack')
    if(master){
      click('#portCrew')
      click('#crewLine button:last-child')
      check($('memberBio').textContent.includes('Мастер'),'Master')
      yield 'master'
      click('#crewBack')
    }else{
      click('#portMarket')
      click('.shopList [aria-label*="Ремкомплекты"]')
      check(document.querySelector('.shopInfo').innerText.includes('запчасти'),'Parts')
      yield 'market'
      click('#portBack')
    }
    click('#leavePort')
    check(journey.loadManual()&&job(F.SHIFT_WORKERS)===u+4,'Load')
    wait()
  }
  const run=scenes()
  return async()=>{
    await prepareJob31(F.JOB_SHIFT)
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#floorControls,#shiftPanel,#shiftPin,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1,'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
