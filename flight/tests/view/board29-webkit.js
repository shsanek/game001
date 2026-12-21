// All offer cards are checked in the packaged game without mutating its state.
window.uiTest=(()=>{
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const get=selector=>document.querySelector(selector)
  const find=selector=>Array.from(document.querySelectorAll(selector))
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const save=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  const reloadFlight=window.packTrip==='enroute',reloadBattle=window.packTrip==='landed'
  const trip=reloadFlight||reloadBattle?'copy':window.packTrip,seed=['','copy','cargo','tower'].indexOf(trip)
  const kind=seed===2?F.JOB_SHUTTLE:F.JOB_DOWNLOAD
  const mission='[data-job="'+kind+'"]'
  function fly(){
    for(let i=0;i<80;i++){
      if($('boardingNotice').open)click('#boardingAvoid')
      if(!ship(F.UNDERWAY))return
      if(ship(F.PAUSED))click('#pause')
      check(game.act(F.ADVANCE,1800),'Ground flight')
      journey.checkpoint();paint()
    }
    throw Error('Route stalled')
  }
  function focus(){
    for(let i=0;i<24;i++)ground.track(.1)
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=String(seed===2?56:seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,1800,0,0),'Flight')
      journey.checkpoint();update();paint()
    }
    click('#dock')
    check(!$('portUrban')&&get('#portOrders span').innerText==='Заказы','Single port sign')
    if(seed===1)yield 'port'
    const count=Number(get('#portOrders b').innerText)
    click('#portOrders')
    const before=save(),rows=find('.jobList>.jobChoice')
    const regular=jobOffers.filter(i=>job(F.JOB_ID,i)>0)
    const calls=storyIds.filter(i=>storyRead(F.STORY_OFFERED,i)===1)
    check(!get('#portJobs details,#portJobs select')&&find('.jobList').length===1,'Unfolded board')
    check(rows.length===count&&count===regular.length&&regular.length===2&&regular.includes(kind)&&regular.includes(F.JOB_HUNT)&&calls.length===0,'Offer count')
    for(const i of regular)check(find('[data-job="'+i+'"]').length===1,'Unique job '+i)
    for(const i of calls)check(find('[data-story="'+i+'"]').length===1,'Unique call '+i)
    check(!get('[data-job="'+F.JOB_URBAN+'"]')&&job(F.JOB_ID,F.JOB_URBAN)<0,'No city category')
    check(!game.act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID,kind),1)&&save()===before,'Cannot choose another venue')
    check(!get('[data-story]'),'No follow-up before settlement')
    if(seed===1)yield 'board'
    let previous=0
    for(const [i,row] of rows.entries()){
      const {story,job:kind}=row.dataset
      const risk=story===undefined?job(F.JOB_RATING,+kind):storyRead(F.STORY_RISK,+story)
      check((risk>0?risk:Infinity)>=previous&&row.querySelector('.risk').innerText===jobRiskLabel(risk),'Risk '+i)
      previous=risk>0?risk:Infinity
      const title=row.querySelector('span').firstChild.textContent
      const selector='.jobChoice:nth-child('+(i+1)+')'
      get(selector).scrollIntoView({block:'nearest'})
      const offset=$('portScroll').scrollTop
      click(selector)
      check(!get('#portJobs select')&&get('.jobHeading').innerText===title,'Objective '+title)
      check(get('.jobPlace').innerText.length>0&&get('.jobMain').innerText==='Принять заказ','Uniform terms')
      check($('portJobs').innerText.includes(row.querySelector('b').innerText),'Payment '+title)
      click('#portBack')
      check(Math.abs($('portScroll').scrollTop-offset)<2&&save()===before,'Back '+title)
    }
    if($('portScroll').scrollTop)yield 'more'
    click(mission)
    const district=job(F.JOB_DISTRICT,kind)
    check(district===(seed===1?0:7)&&job(F.JOB_DISTRICTS,kind)===(1<<district),'Assigned district')
    check(get('.jobPlace').innerText.includes(urbanAreas[district][0]),'Venue')
    const budget=read(F.CREDITS),reward=job(F.JOB_TOTAL,kind),wages=read(F.PAYROLL)
    const duration=job(F.JOB_PAD_TICKS,kind),distance=job(F.JOB_PAD_DISTANCE,kind)
    check(distance>16&&duration>300&&get('.jobFlight').innerText.includes(flightTime(duration)),'Quoted flight')
    yield trip+'-offer'
    click('.jobMain')
    const id=job(F.JOB_ID)
    check(job(F.JOB_ACTION)===F.JOB_NONE&&job(F.JOB_DISTRICT)===district&&!game.act(F.JOB_ORDER,F.JOB_LAND,id),'Signed venue')
    check(get('.jobMain').innerText==='Спуститься','Descent at counter')
    if(seed===1)yield 'signed'
    click('.jobControls button:last-child')
    check($('portJobs').innerText.includes('Доверие порта заказчика −10')&&
      get('.repPreview').innerText.includes('Отменить −20'),'Cancel terms')
    click('#portBack')
    check(job(F.JOB_ACTION)===F.JOB_NONE,'Cancellation backed out')
    click('#portBack')
    check(!get('#portOrders b')&&get('#portOrders small').innerText.includes('Спуститься'),'Active sign')
    if(seed===1)yield 'active'
    click('#leavePort')
    click('#journal')
    check($('records').innerText.includes(urbanAreas[district][0]),'Journal')
    if(seed===1)yield 'log'
    journal(false)
    click('#dock');click('#portOrders')
    check(get('.jobMain').innerText==='Спуститься','Waypoint to descent')
    check(journey.saveManual(),'Store contract before cancellation')
    click('.jobControls button:last-child');click('.jobControls button:last-child')
    check(job(F.JOB_ID)<0&&get('.jobReceipt').innerText.includes('отменён'),'Cancelled')
    const remaining=find('.jobChoice').length
    click('#portBack')
    check(+get('#portOrders b').innerText===remaining,'Updated sign')
    click('#leavePort')
    check(journey.loadManual()&&job(F.JOB_DISTRICT)===district,'Restore signed job')
    paint()
    if(seed===2){click('#dock');click('#portOrders');click('.jobMain')}
    else click('#jobRoute')
    check(ground.active&&read(F.DOCKED)===0&&job(F.JOB_ACTION)===F.JOB_NONE,'Capital after descent')
    check(!game.act(F.JOB_ORDER,F.JOB_LAND,id),'No landing at capital')
    focus()
    check(get('#dropPin').innerText.includes(urbanAreas[district][0]),'District pin')
    yield trip+'-globe'
    const start=read(F.WORLD_TICKS)
    click(seed===3?'#jobRoute':seed===2?'#dropMark':'#dropPin')
    check(ship(F.UNDERWAY)&&!game.act(F.JOB_ORDER,F.JOB_LAND,id),'Real course')
    check(game.act(F.ADVANCE,Math.floor(duration/2)),'First half')
    journey.checkpoint();paint()
    if($('boardingNotice').open)click('#boardingAvoid')
    if(!ship(F.PAUSED))click('#pause')
    focus()
    check(journey.saveManual()&&ship(F.UNDERWAY),'Flight snapshot')
    const midway=save()
    check(journey.slots.auto().join(',')===midway,'Checkpoint')
    if(!$('pirateContact').hidden)check($('pirateContact').getBoundingClientRect().top>=$('supplyHud').getBoundingClientRect().bottom,'Chase over supplies')
    yield trip+'-flight'
    if(reloadFlight)return
    fly()
    check(journey.loadManual()&&save()===midway&&ground.active&&ship(F.UNDERWAY),'Reload in flight')
    paint();fly()
    check(read(F.WORLD_TICKS)-start===duration&&job(F.JOB_ACTION)===F.JOB_LAND,'Timed approach')
    check(read(F.DOCKED)<0&&!read(F.PORT_OPEN)&&!game.act(F.PORT,1),'Independent site')
    journey.arrived();focus()
    yield trip+'-pad'
    click('#jobRoute')
    check(tactical&&read(F.URBAN_KIND)===district,'Actual city')
    tactical.skipEntry()
    paint()
    const cargo=kind===F.JOB_SHUTTLE
    const target=job(cargo?F.SHUTTLE_CRATE:F.DATA_CELL)
    check(target===read(F.URBAN_GOAL)&&target>=0,'Real objective in district')
    check($('urbanPin').hidden&&$('urbanGuide').hidden&&$('urbanFocus').hidden,'No control point hints')
    const panel=$(cargo?'shuttlePanel':'transferPanel')
    check(!panel.hidden&&$(cargo?'transferPanel':'shuttlePanel').hidden,'Only signed objective')
    if(district===7){
      const floors=$('floorControls').getBoundingClientRect(),box=panel.getBoundingClientRect()
      check(!$('floorControls').hidden&&(box.left>=floors.right||box.top>=floors.bottom),'Floor selector obstructed')
      check(box.right<=innerWidth,'Panel width')
      if(cargo)check(+$('shuttleFinalRound').textContent===job(F.JOB_DURATION)&&job(F.JOB_DURATION)>12,'Custom deadline')
    }
    if(reloadBattle)check(journey.saveManual()&&journey.save(),'Battle save')
    yield trip+'-arrival'
    if(reloadBattle)return
    if(district===7){
      click('#towerHigh')
      check(read(F.CAMERA_FLOOR)===2,'Upper level')
      yield trip+'-upper'
    }
    click('#fightOptions');click('#voyageAuto')
    check(!$('retreatDetail').innerText.includes('пульт'),'No control mission')
    click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Victory '+trip)
    yield trip+'-won'
    click('#backToMap')
    check(job(F.JOB_ACTION)===F.JOB_NONE&&read(F.DOCKED)<0&&job(F.JOB_RETURNING)===1,'Still at site')
    check(!game.act(F.JOB_ORDER,F.JOB_CLAIM,id)&&!game.act(F.ASCEND),'No shortcut home')
    click('#overview');focus()
    yield trip+'-return'
    click('#jobRoute')
    check(ship(F.UNDERWAY),'Flight home')
    fly()
    check(read(F.DOCKED)===0&&ground.active&&!job(F.JOB_ACTION),'Surface capital')
    click('#jobRoute')
    check(!ground.active&&job(F.JOB_ACTION)===F.JOB_CLAIM,'Claim ready')
    check(get('.jobMain').innerText.includes(job(F.JOB_DUE)+' кр.'),'Balance')
    click('.jobMain')
    check(read(F.CREDITS)===budget+reward-(read(F.PAYROLL)-wages)&&job(F.JOB_ID)<0,'One payment')
    const follow=cargo?F.STORY_WARDS:F.STORY_ECHO,offer='[data-story="'+follow+'"]'
    check(find('[data-story]').length===1&&get(offer),'Follow-up from the signed order')
    const after=save()
    yield trip+'-paid'
    const title=get(offer).querySelector('span').firstChild.textContent
    const pay=get(offer).querySelector('b').innerText
    click(offer)
    check(get('.jobHeading').innerText===title&&$('portJobs').innerText.includes(pay),'Matching follow-up')
    check(get('.jobSituation').innerText.includes('день '),'Reason for following up')
    if(seed===1)yield 'call'
    click('.jobControls button:last-child')
    check($('portJobs').innerText.includes('навсегда'),'Permanent loss warning')
    click('#portBack');click('#portBack')
    check(get(offer)&&save()===after,'Back to paid offers')
    click(offer)
    if(seed===1){
      click('.jobMain')
      check(storyRead(F.STORY_ACTIVE)===follow,'Accept follow-up')
    }
    click('.jobControls button:last-child')
    click('.jobControls button:last-child')
    check(storyRead(F.STORY_PHASE,follow)===F.STORY_CANCELLED,'Cancel follow-up')
    click('.jobMain')
    check(!get(offer)&&!get('[data-story]'),'Cancelled item removed')
    click('#portBack');click('#leavePort')
    check(journey.saveManual(),'Manual slot')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    if(name.endsWith('-arrival')||name.endsWith('-upper')){
      const ui=find('#floorControls,#transferPanel,#shuttlePanel,#transferMarkers span,#shuttleMarkers span')
        .map(e=>[e.id,e.getBoundingClientRect()]).filter(([,r])=>r.width>0)
      for(const [i,[a,r]] of ui.entries()){
        check(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,'HUD bounds '+a)
        for(const [b,t] of ui.slice(i+1))
          check(r.left>=t.right||r.right<=t.left||r.bottom<=t.top||r.top>=t.bottom,'Overlap '+a+' · '+b)
      }
    }
    if($('portPanel').open&&!['port','active'].includes(name)){
      const box=$('portScroll')
      check(box.scrollWidth<=box.clientWidth+1,'Width '+name)
      check(box.scrollHeight<=box.clientHeight+1,'Height '+name+' '+box.scrollHeight+'/'+box.clientHeight)
      for(const row of find('.jobChoice'))check(row.scrollWidth<=row.clientWidth+1,'Width '+row.innerText)
    }
    return {name,portraits:[]}
  }
})()
void 0
