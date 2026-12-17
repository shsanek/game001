// Use tests/view/webkit.sh --stories in an ephemeral WebKit view.
window.uiTest=(()=>{
  function check(condition,description){
    if(!condition)throw Error(description)
  }
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function travel(){
    for(let i=0;i<90&&ship(F.UNDERWAY);i++){
      const pending=game.readGame(F.FLEET,-1,F.FLEET_PENDING)
      if(pending>=0)check(ground.active&&game.act(F.AVOID,0,0,0),'pirate '+pending)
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
    click('#originFounders')
    click('#startWorld')
    click('#firstPort');travel()
    click('#dock')
    yield 'port'
    click('#portOrders')
    yield 'board'
    click('.storyCard')
    yield 'offer'
    click('.storyPanel .jobMain')
    click('.storyPanel .jobMain');travel()
    click('#jobRoute')
    check(document.querySelectorAll('.storyOption').length===2,'missing convoy fork')
    yield 'fork'
    click('.storyOption')
    yield 'rescue'
    click('.storyPanel .jobMain');travel()
    click('#jobRoute')
    check(storyRead(F.STORY_HERE)===1,'lifeboats')
    click('.storyPanel .jobMain')
    click('.storyPanel .jobMain');travel()
    click('#jobRoute');click('.storyPanel .jobMain')
    check(storyRead(F.STORY_PHASE,0)===F.STORY_END_A,'rescue')
    yield 'end'
    click('.storyPanel .jobMain')
    click('#portBack')
    check(document.querySelector('.storyNews'),'missing news')
    yield 'news'
    click('#portOrders')
    click('.storyCard:nth-child(3)')
    click('.storyPanel .jobMain')
    click('.storyPanel .jobMain');travel()
    click('#jobRoute')
    click('.storyOption')
    click('.storyPanel .jobMain');travel()
    click('#jobRoute')
    yield 'radio'
    const tape=document.querySelector('.jobReceipt').innerText.split(' · ').slice(1).reverse().join(' · ')
    const n=Array.from(document.querySelectorAll('.storyRadio button')).findIndex(b=>b.innerText===tape)
    click('.storyRadio button:nth-child('+(n+1)+')')
    check(storyRead(F.STORY_PHASE,3)===F.STORY_END_A,'radio ending')
    click('.storyPanel .jobMain')
    click('#portBack');click('#leavePort')
    check(journey.saveManual(),'manual slot')
    click('#journal')
    click('#records .jobHistory summary')
    yield 'log'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    if($('portPanel').open){
      const scroller=$('portScroll')
      check(scroller.scrollWidth<=scroller.clientWidth+1,'horizontal overflow '+name)
      if(name!=='news'&&name!=='port'){
        check(scroller.scrollHeight<=scroller.clientHeight+1,'vertical overflow '+name)
        const special=$('portJobs').querySelector('.jobSpecial')
        if(name==='board')check(special&&!special.open&&special.querySelectorAll('button').length===2,'special orders')
        for(const button of $('portJobs').querySelectorAll('button')){
          if(special&&!special.open&&special.contains(button)){
            click('.jobSpecial summary')
            check(special.open,'expand special orders')
            special.scrollIntoView({block:'nearest'})
            check(scroller.scrollWidth<=scroller.clientWidth+1,'horizontal overflow in special orders')
          }
          const r=button.getBoundingClientRect()
          check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered in '+name)
        }
        if(special){
          check(special.open,'special offers checked')
          click('.jobSpecial summary')
          check(!special.open&&scroller.scrollHeight<=scroller.clientHeight+1,'collapse special orders')
        }
      }
    }
    return {name,portraits:[]}
  }
})()
void 0
