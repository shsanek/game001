// A scanner pass, charted hideout, real flight and boarding without a port.
window.uiTest=(()=>{
  const trip=window.packTrip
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
  const here=()=>[ship(F.SHIP_X),ship(F.SHIP_Z)].join()
  const target=()=>[job(F.JOB_X),job(F.JOB_Z)].join()
  function fly(){
    for(let i=0;i<24&&ship(F.UNDERWAY);i++)advance()
    check(!ship(F.UNDERWAY)&&fleet(-1,F.FLEET_PENDING)<0,'Arrival')
    journey.arrived()
    home();update();paint()
  }
  function* scenes(){
    const row='[data-job="'+F.JOB_RAID+'"]'
    click('#titleNew')
    $('worldSeed').value='3'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort')
    fly()
    click('#dock');click('#portOrders')
    check(!get(row)&&fleet(0,F.FLEET_BASE)===0,'Unknown base')
    click('[data-job="'+F.JOB_HUNT+'"]')
    check(get('[data-scout]')&&job(F.JOB_SCOUT,F.JOB_HUNT)>=0,'Available reconnaissance')
    yield 'hunt'
    click('[data-scout]')
    check(ship(F.UNDERWAY)&&job(F.JOB_ID)<0,'Free scanner course')
    fly()
    check(fleet(0,F.FLEET_BASE)===1&&job(F.JOB_RAID_PORT)>=0,'Scanner and desk')
    yield 'scouted'
    click('#jobRoute')
    fly()
    click('#dock')
    const count=Number(get('#portOrders b').innerText)
    click('#portOrders')
    check(count===document.querySelectorAll('.jobChoice').length,'Board count')
    check(get(row)&&get(row).innerText.includes('Пустошь')&&get(row).innerText.includes('Ворон'),'Known base, named patrol')
    yield 'board'
    click(row)
    check(get('.jobHeading').innerText.includes('Налёт')&&get('.jobBody').innerText.includes('Отключить'),'Terms')
    yield 'terms'
    click('.jobMain')
    const place=target(),id=job(F.JOB_ID),fee=job(F.JOB_TOTAL)
    check(id>0&&job(F.JOB_ADVANCE)===0&&!game.act(F.JOB_ORDER,F.JOB_LAND,id),'No teleport or advance')
    click('.jobMain')
    check(ship(F.UNDERWAY),'Free course')
    advance(875);advance(875)
    check(ship(F.UNDERWAY)&&target()===place&&journey.saveManual(),'Flight save')
    const point=here()
    fly()
    check(journey.loadManual()&&ship(F.UNDERWAY)&&here()===point&&target()===place,'Flight reload')
    fly()
    check(job(F.JOB_ACTION)===F.JOB_LAND&&read(F.DOCKED)<0&&!read(F.PORT_OPEN),'Only off port')
    check($('jobDestination').innerText.includes('Высадиться'),'Land control')
    const landing=here()
    yield 'orbit'
    click('#jobRoute')
    check(tactical&&job(F.DATA_CELL)>=0&&job(F.DATA_ENTRANTS)===1,'Garrison')
    tactical.skipEntry();paint()
    check(!$('transferPanel').hidden&&$('transferGoal').innerText.includes('узел связи'),'Control')
    check($('mapCaption').innerText.includes('Налёт')&&$('mapName').innerText.includes('Пустошь'),'Base')
    check(journey.save()&&journey.saveManual(),'Save in battle')
    yield 'deck'
    if(trip==='hold'){
      // Play the same five-round approach as the kernel test. Issue the
      // shutdown order with the on-screen control, then reload at 50%.
      const path=[[],[435,434,514],[477,438,437],[402,479,439]]
      const cell=i=>game.readGame(F.UNIT,i,F.CELL)
      const pass=()=>check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE)),'Pass')
      for(let n=0;n<100&&job(F.DATA_HOLDER)<0;n++){
        const i=read(F.ACTIVE),r=read(F.ROUND)
        if(!read(F.AUTOMATIC)){
          if(r<=3)check(game.act(F.MOVE,i,path[r][i]),'Approach')
          else if(r===4&&i===0)check(game.act(F.MOVE,i,480),'Flank')
          else if(r>=5&&cell(12)<0)check(game.act(F.MOVE,i,job(F.DATA_CELL)),'Reach relay')
          for(let k=0;k<4&&cell(12)>0&&game.act(F.ATTACK,i,cell(12));k++){}
        }
        if(job(F.DATA_HOLDER)<0)pass()
      }
      tactical.update()
      tactical.reveal(job(F.DATA_CELL),true)
      paint()
      check(job(F.DATA_HOLDER)===read(F.ACTIVE)&&$('plugIn').innerText==='Отключить','Shutdown command')
      yield 'console'
      click('#plugIn')
      check(job(F.DATA_CONNECTED)&&job(F.DATA_ENTRANTS)===2,'Alarm')
      for(let n=0;n<32&&!job(F.DATA_PROGRESS);n++)pass()
      tactical.update()
      tactical.reveal(job(F.DATA_CELL),true)
      paint()
      check($('transferPercent').innerText==='50%'&&job(F.DATA_PROGRESS)===1,'Halfway')
      check(journey.save()&&journey.saveManual(),'Save active relay')
      yield 'progress'
      return
    }
    click('#fightOptions');click('#voyageAuto')
    check($('retreatDetail').innerText.includes('узел связи'),'Combat guidance')
    click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY&&job(F.DATA_PROGRESS)===job(F.JOB_DURATION),'Victory')
    yield 'won'
    click('#backToMap')
    check(!tactical&&here()===landing&&job(F.JOB_RETURNING)===1&&fleet(0,F.FLEET_DISABLED)===1,'Same orbit')
    check(!game.act(F.JOB_ORDER,F.JOB_CLAIM,id),'Not home')
    click('#jobRoute')
    fly()
    check(job(F.JOB_ACTION)===F.JOB_CLAIM,'Ready')
    click('#jobRoute')
    const balance=read(F.CREDITS)
    check(get('.jobMain').innerText.includes(fee+' кр.'),'Signed pay')
    yield 'claim'
    click('.jobMain')
    check(read(F.CREDITS)===balance+fee&&!get(row)&&!game.act(F.JOB_ORDER,F.JOB_CLAIM,id),'Paid once')
    click('#portBack');click('#leavePort')
    check(journey.save()&&journey.saveManual(),'Final save')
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
    return {name:(trip==='hold'&&!['console','progress'].includes(name)?'_':'')+trip+'-'+name,portraits:[]}
  }
})()
void 0
