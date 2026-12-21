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
      if(pending>=0){
        if(ground.active)check(game.act(F.AVOID,0,0,0),'pack '+pending)
        else{
          dock31(game,F)
          check(game.voyageAuto()&&read(F.OUTCOME)===F.VICTORY,'Unrelated patrol '+pending)
          check(game.act(F.RETURN_CREW),'Back from patrol')
        }
      }
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,1800,0,0),'Stopped')
      journey.checkpoint()
    }
    check(!ship(F.UNDERWAY),'Stalled')
    paint()
  }
  function sortie(kind){
    check(storyRead(F.STORY_STAGE)===kind,'Stage '+kind)
    const reward=read(F.REWARDS)
    click('.jobSheet .jobMain')
    tactical.skipEntry();paint()
    click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY&&storyRead(F.STORY_RESCUE_LOAD)>0,'Evacuation '+kind)
    click('#backToMap')
    check(storyRead(F.STORY_STAGE)===F.STORY_NO_STAGE&&read(F.REWARDS)===reward,'Payment only in port')
    click('#jobRoute')
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='87'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    click('#firstPort');travel()
    click('#dock')
    storyPlay29(game,F,F.STORY_SHAFT)
    storyPlay29(game,F,F.STORY_CONVOY)
    click('#leavePort');journey.save();update();paint();click('#dock')
    const count=Number(document.querySelector('#portOrders b').innerText)
    yield 'port'
    click('#portOrders')
    const list=Array.from(document.querySelectorAll('.jobList>.jobChoice'))
    const posted=jobOffers.filter(i=>game.readGame(F.JOB,i,F.JOB_ID)>0)
    const calls=storyIds.filter(i=>storyRead(F.STORY_OFFERED,i)===1)
    check(count===list.length&&count===posted.length+calls.length&&posted.length>=2,'All proposals')
    check(calls.length===2&&calls.includes(F.STORY_CONVOY)&&calls.includes(F.STORY_SHAFT),'Two earned calls')
    check(!posted.includes(F.JOB_HUNT),'No replacement for the defeated patrol')
    for(const job of posted)check(list.filter(row=>row.dataset.job===String(job)).length===1,'Job '+job)
    for(const id of calls)check(list.filter(row=>row.dataset.story===String(id)).length===1,'Story '+id)
    const kinds=list.map(row=>row.hasAttribute('data-story')?'S':'J').join('')
    check(/SJ+S|JS+J/.test(kinds),'Follow-ups and deliveries mixed '+kinds)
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
    sortie(F.STORY_STAGE_CRASH)
    travel()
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
    sortie(F.STORY_STAGE_MINE)
    click('.jobSheet .jobMain')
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
