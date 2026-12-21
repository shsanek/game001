// Port quotes, a real delay on orbit and the very same patrol after reload.
window.uiTest=(()=>{
  const trip=window.packTrip,empty=trip==='empty'
  const fleet=(i,k)=>game.readGame(F.FLEET,i,k),job=(k,id=-1)=>game.readGame(F.JOB,id,k)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' · '+message)}
  const get=selector=>document.querySelector(selector)
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function advance(ticks=3600){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
    check(game.act(F.ADVANCE,ticks),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  const estimate=id=>job(F.JOB_HUNT_DISTANCE,id).toFixed(1).replace('.',',')+' ед. · '+flightTime(job(F.JOB_HUNT_TICKS,id))
  function* scenes(){
    const row='[data-job="'+F.JOB_HUNT+'"]'
    click('#titleNew')
    $('worldSeed').value='11'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    if(empty)choose(2)
    else click('#firstPort')
    for(let i=0;i<30&&ship(F.UNDERWAY);i++)advance()
    click('#dock')
    const count=Number(get('#portOrders b').innerText)
    click('#portOrders')
    check(count===document.querySelectorAll('.jobChoice').length,'Sign')
    if(empty){
      check(job(F.JOB_ID,F.JOB_HUNT)===-1&&!get(row)&&count>0,'Distant offer')
      yield 'board'
      click('#portBack');click('#leavePort')
      check(journey.save()&&journey.saveManual(),'Store orbit')
      return
    }
    const label=estimate(F.JOB_HUNT)
    check(get(row).innerText.includes(label),'Board estimate')
    if(trip==='scout')yield 'board'
    click(row)
    check(get('.jobFlight').innerText.includes(label)&&get('.jobFlight').innerText.includes('Догнать'),'Terms')
    if(trip==='scout')yield 'terms'
    click('.jobMain')
    const goal=job(F.JOB_TARGET),price=job(F.JOB_TOTAL)
    if(trip==='late'){
      click('#portBack');click('#leavePort')
      advance(1400)
      click('#dock');click('#portOrders')
      check(get('.jobFlight').innerText.includes(estimate(-1))&&label!==estimate(-1),'Stale quote')
      check(job(F.JOB_TARGET)===goal&&job(F.JOB_TOTAL)===price,'Target or terms changed')
      yield 'terms'
    }
    const ticks=job(F.JOB_HUNT_TICKS),start=read(F.WORLD_TICKS)
    click('.jobMain')
    for(let i=0;i<20&&fleet(0,F.FLEET_VISIBLE)!==1;i++)advance()
    check(fleet(0,F.FLEET_STATE)===F.PATROLLING&&$('jobDestination').innerText.includes('Догнать'),'Signal')
    yield 'signal'
    click('#jobRoute')
    for(let i=0;i<20&&fleet(-1,F.FLEET_PENDING)<0;i++)advance()
    check(fleet(-1,F.FLEET_PENDING)===0&&engagement(F.EN_OBJECTIVE)===1,'Contact')
    check(ticks===read(F.WORLD_TICKS)-start,'Contact time')
    check(journey.save()&&journey.saveManual(),'Store contact')
    yield 'contact'
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL')
    for(const node of document.querySelectorAll('.jobChoice,.jobFlight,.jobMain,#jobRoute')){
      if(node.offsetWidth)check(node.scrollWidth<=node.clientWidth+1&&node.scrollHeight<=node.clientHeight+1,'Clipped '+node.className)
    }
    return {name:trip+'-'+name,portraits:[]}
  }
})()
void 0
