// Inject only in the non-persistent WebKit harness.
window.uiTest=(()=>{
  const get=selector=>document.querySelector(selector)
  function check(condition,description){if(!condition)throw Error(description)}
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click();paint()
  }
  function travel(){
    for(let i=0;i<90&&ship(F.UNDERWAY);i++){
      if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)check(ground.active&&game.act(F.AVOID,0,0,0),'pirate')
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,1800,0,0),'Stopped')
      journey.checkpoint()
    }
    check(!ship(F.UNDERWAY),'Stalled')
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort');travel()
    click('#dock');click('#portOrders')
    check(get('.jobTrack').innerText.includes('0/30'),'first threshold')
    yield 'board'
    check(!get('[data-job="'+F.JOB_ARCHIVE+'"]'),'No unrelated archive')
    for(const id of [2,0]){
      click('[data-job="'+F.JOB_DELIVERY+'"]')
      if(id===2)yield 'cargo'
      click('.jobMain');click('.jobMain');travel()
      check(read(F.DOCKED)===id,'recipient')
      click('#jobRoute');click('.jobMain')
    }
    check(get('.jobRoad').innerText.includes('30/60'),'ship development')
    click('#portBack');click('#leavePort')
    click('#journal')
    click('#records .jobRoad summary')
    yield 'journal'
    journal(false)
    click('#descend')
    check(game.act(F.SELECT,1,0,0),'local target')
    travel()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_ARCHIVE+'"]')
    yield 'archive'
    click('.jobMain');click('.jobMain');travel()
    click('#jobRoute');click('.jobMain');click('.jobMain');travel()
    click('#jobRoute');click('.jobMain')
    check(get('.jobSupply').innerText.includes('22-й день'),'resupply')
    yield 'supply'
    click('#portBack');click('#leavePort')
    check(journey.saveManual(),'manual slot')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    if($('portPanel').open){
      const scroll=$('portScroll')
      check(scroll.scrollWidth<=scroll.clientWidth+1,'horizontal overflow '+name)
      if(name==='board'){
        check(scroll.scrollHeight<=scroll.clientHeight+1,'vertical overflow '+name)
        check(get('.jobList').children.length===Number(get('#portOrders b').innerText),'all offers')
      }else if(name!=='supply')check(scroll.scrollHeight<=scroll.clientHeight+1,'vertical overflow '+name)
    }
    return {name,portraits:[]}
  }
})()
void 0
