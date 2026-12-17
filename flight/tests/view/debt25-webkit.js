// A manual save at the clerk's desk lets both endings use the same route.
window.uiTest=(()=>{
  const check=(v,m)=>{if(!v)throw Error(m)}
  const get=k=>game.readGame(F.STORY,F.STORY_DEBT,k)
  const job=k=>game.readGame(F.JOB,-1,k)
  const body=()=>$('portJobs').innerText
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function fly(){
    for(let i=0;i<80&&ship(F.UNDERWAY);i++){
      check(game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0,'Unexpected encounter')
      if(ship(F.PAUSED))check(game.act(F.PAUSE_FLIGHT,0,0,0),'Resume')
      check(game.act(F.ADVANCE,1800,0,0),'Travel')
      journey.checkpoint()
    }
    check(!ship(F.UNDERWAY),'Stalled')
    paint()
  }
  const main=()=>click('#portJobs .jobMain')
  function leg(){
    const goal=job(F.JOB_GOAL)
    main()
    check(ship(F.UNDERWAY),'Flight not started')
    fly()
    check(read(F.DOCKED)===(goal&255),'Destination')
    click('#jobRoute')
    check(read(F.PORT_OPEN),'No desk')
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='17'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    fly();click('#dock')
    storyPlay29(game,F,F.STORY_DEBT)
    click('#leavePort');journey.save();update();paint();click('#dock')
    check($('portType').innerText.includes('Рея'),'Seller at berth')
    const baseline=read(F.REWARDS)
    yield 'berth'
    click('#portOrders')
    click('[data-story="'+F.STORY_DEBT+'"]')
    check(body().includes('Долг за «Веспер»'),'Wrong hull')
    yield 'claim'
    main();leg()
    check(body().includes('Вскрыть подлинник'),'Archive')
    yield 'archive'
    main()
    check(body().includes('Расчёт полный')&&body().includes('Вика'),'Evidence')
    yield 'evidence'
    leg()
    check(get(F.STORY_PHASE)===F.STORY_FORK&&journey.saveManual(),'Store fork')
    check(body().includes('240 кр.')&&body().includes('+60 кр.'),'Both terms')
    yield 'clerk'
    click('.storyOption:first-child')
    leg();main()
    check(get(F.STORY_PHASE)===F.STORY_END_A&&read(F.REWARDS)===baseline+80,'Port contact')
    yield 'contact'
    main()
    click('[data-job="'+F.JOB_DELIVERY+'"]')
    check(body().includes('доплата Реи'),'Repeat offer')
    yield 'bonus'
    click('#portBack');click('#portBack');click('#leavePort')
    check(journey.loadManual()&&get(F.STORY_PHASE)===F.STORY_FORK&&read(F.REWARDS)===baseline+0,'Manual load')
    paint();click('#jobRoute')
    click('.storyOption:last-child')
    leg();main()
    check(get(F.DEBT_BALANCE)===240&&read(F.REWARDS)===baseline+320,'New loan')
    yield 'loan'
    main();click('[data-job="'+F.JOB_DELIVERY+'"]');main()
    check(job(F.JOB_KIND)===F.JOB_DELIVERY&&get(F.DEBT_BALANCE)===240,'Loan touched at signing')
    leg()
    const due=job(F.JOB_DUE),before=read(F.REWARDS)
    check(body().includes('удержат 80 кр.'),'Missing instalment')
    yield 'delivery'
    main()
    check(get(F.DEBT_BALANCE)===160&&read(F.REWARDS)===before+due,'Actual payment')
    click('#portBack');click('#leavePort')
    click('#journal')
    click('#records .jobRoad+.jobHistory summary')
    check($('records').innerText.includes('Долг по ссуде · 160 кр.'),'Balance in log')
    yield 'log'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    if($('portPanel').open&&name!=='berth'){
      const box=$('portScroll')
      check(box.scrollWidth<=box.clientWidth+1,'Width '+name)
      check(box.scrollHeight<=box.clientHeight+1,'Height '+name+' '+box.scrollHeight+'/'+box.clientHeight)
      for(const button of $('portJobs').querySelectorAll('button')){
        const r=button.getBoundingClientRect()
        check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+name+' '+button.innerText)
      }
    }
    return {name,portraits:[]}
  }
})()
void 0
