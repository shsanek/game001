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
    click('#originSettlers')
    click('#startWorld')
    click('#firstPort');travel()
    click('#dock')
    storyPlay29(game,F,F.STORY_CONVOY)
    storyPlay29(game,F,F.STORY_SHAFT)
    click('#leavePort');journey.save();update();paint();click('#dock')
    const count=Number(document.querySelector('#portOrders b').innerText)
    yield 'port'
    click('#portOrders')
    const list=Array.from(document.querySelectorAll('.jobList>.jobChoice'))
    check(count===list.length&&count===8,'All eight proposals')
    check(list[0].hasAttribute('data-story')&&list[1].hasAttribute('data-job')&&
      list[2].hasAttribute('data-story'),'Follow-ups and deliveries mixed at equal risk')
    let previousRisk=0,previousAmount=Infinity
    for(const row of list){
      const {job,story}=row.dataset
      const risk=job===undefined?storyRead(F.STORY_RISK,+story):game.readGame(F.JOB,+job,F.JOB_RATING)
      const amount=parseInt(row.querySelector('b').innerText,10)
      check(risk>previousRisk||risk===previousRisk&&amount<=previousAmount,'Risk then payment')
      previousRisk=risk;previousAmount=amount
    }
    yield 'board'
    click('[data-story="'+F.STORY_CONVOY+'"]')
    yield 'offer'
    click('.jobSheet .jobMain')
    click('.jobSheet .jobMain');travel()
    click('#jobRoute')
    check(document.querySelectorAll('.storyOption').length===2,'missing convoy fork')
    yield 'fork'
    click('.storyOption')
    yield 'rescue'
    click('.jobSheet .jobMain');travel()
    click('#jobRoute')
    check(storyRead(F.STORY_HERE)===1,'lifeboats')
    click('.jobSheet .jobMain')
    click('.jobSheet .jobMain');travel()
    click('#jobRoute');click('.jobSheet .jobMain')
    check(storyRead(F.STORY_PHASE,0)===F.STORY_END_A,'rescue')
    yield 'end'
    click('.jobSheet .jobMain')
    click('#portBack')
    check(document.querySelector('.storyNews'),'missing news')
    yield 'news'
    // The survivors disembark at the tower. Nika is still at the original port.
    const desk=storyRead(F.STORY_ISSUER,F.STORY_SHAFT)
    click('#leavePort')
    if(ground.active){
      click('#ascend');travel()
      if(ground.active)click('#ascend')
    }
    if(read(F.DOCKED)!==(desk&255)){
      choose(desk&255);travel()
    }
    click('#dock')
    check(storyRead(F.STORY_OFFERED,F.STORY_SHAFT)===1,'Missing original port')
    click('#portOrders')
    click('[data-story="'+F.STORY_SHAFT+'"]')
    click('.jobSheet .jobMain')
    click('.jobSheet .jobMain');travel()
    click('#jobRoute')
    click('.storyOption')
    click('.jobSheet .jobMain');travel()
    click('#jobRoute')
    yield 'radio'
    const tape=document.querySelector('.jobReceipt').innerText.split(' · ').slice(1).reverse().join(' · ')
    const n=Array.from(document.querySelectorAll('.storyRadio button')).findIndex(b=>b.innerText===tape)
    click('.storyRadio button:nth-child('+(n+1)+')')
    check(storyRead(F.STORY_PHASE,3)===F.STORY_END_A,'radio ending')
    click('.jobSheet .jobMain')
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
        const board=name==='board'
        if(board){
          check(scroller.scrollHeight<=scroller.clientHeight+1,'vertical overflow '+name)
          check(!document.querySelector('#portJobs details,#portJobs select'),'no hidden offers')
          check(document.querySelectorAll('.jobList').length===1,'one list')
          for(const story of [F.STORY_CONVOY,F.STORY_SHAFT])
            check(document.querySelector('.jobList>[data-story="'+story+'"]'),'missing follow-up '+story)
          for(const kind of jobOffers.filter(i=>game.readGame(F.JOB,i,F.JOB_ID)>0))
            check(document.querySelector('.jobList>[data-job="'+kind+'"]'),'missing offer '+kind)
        }else check(scroller.scrollHeight<=scroller.clientHeight+1,'vertical overflow '+name)
        for(const button of $('portJobs').querySelectorAll('button')){
          if(board)button.scrollIntoView({block:'nearest'})
          const r=button.getBoundingClientRect()
          check(r.left>=0&&r.right<=innerWidth&&r.height>=36,'dimensions '+name)
          check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered in '+name)
        }
        if(board)scroller.scrollTop=0
      }
    }
    return {name,portraits:[]}
  }
})()
void 0
