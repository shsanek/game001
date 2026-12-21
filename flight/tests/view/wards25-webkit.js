// tests/view/webkit.sh --wards. Three fresh campaigns at each width.
// The flight clock advances in batches inside the nonpersistent web view.
window.uiTest=(()=>{
  const check=(ok,message)=>{if(!ok)throw Error(window.packTrip+' · '+message)}
  const branch=['return','split','supply'].indexOf(window.packTrip)
  const get=key=>storyRead(key,F.STORY_WARDS)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Недоступно '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Перекрыто '+selector)
    button.click();paint()
  }
  function travel(){
    for(let i=0;i<90;i++){
      const contact=game.readGame(F.FLEET,-1,F.FLEET_PENDING)
      if(contact>=0)check(ground.active&&game.act(F.AVOID,0,0,0),'Перехват '+contact)
      if(!ship(F.UNDERWAY)){update();paint();return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,1800,0,0),'Остановка')
      journey.checkpoint()
    }
    check(false,'Цель недоступна')
  }
  function arrive(){
    click('.jobSheet .jobMain')
    for(let i=0;i<10&&!read(F.PORT_OPEN);i++){
      travel()
      click('#jobRoute')
    }
    check(read(F.PORT_OPEN)&&get(F.STORY_HERE)===1,'Не дошли до цели')
  }
  function outing(stage){
    check(get(F.STORY_STAGE)===stage&&!document.querySelector('.clinicFork'),'Вылазка до развилки')
    click('.jobSheet .jobMain')
    tactical.skipEntry();paint()
    check(supplyField()===stage&&get(F.STORY_SUPPLY_EXTRA)>=0,'Вторая точка')
    click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
    check(read(F.OUTCOME)===F.VICTORY,'Отряд не вернулся')
    click('#backToMap')
    check(get(F.STORY_SUPPLY_COUNT)===2&&!get(F.STORY_STAGE),'Все ящики')
  }
  function* scenes(){
    const trip=window.packTrip
    click('#titleNew')
    $('worldSeed').value=branch===1?'6':'7'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click(branch===1?'#originSettlers':'#originFounders');click('#startWorld');click('#firstPort');travel()
    click('#dock')
    storyPlay29(game,F,F.STORY_WARDS)
    click('#leavePort');journey.save();update();paint();click('#dock');click('#portOrders')
    if(!branch)yield 'board'
    click('[data-story="'+F.STORY_WARDS+'"]')
    check($('portJobs').innerText.includes('Пустые койки'),'Открыта заявка больницы')
    if(!branch)yield 'offer'
    click('.jobSheet .jobMain')
    check(get(F.STORY_PHASE)===F.STORY_FORK,'Приём заказа')
    arrive()
    outing(F.STORY_STAGE_BEDS)
    click('#jobRoute')
    check(document.querySelectorAll('.clinicFork .storyOption').length===3,'Три варианта')
    if(!branch)yield 'fork'
    const total=read(F.REWARDS)
    click('.clinicFork .storyOption:nth-child('+(branch+1)+')')
    if(branch===2){
      check(get(F.STORY_GOAL)===get(F.STORY_BRANCH_C),'Станция')
      yield 'detour'
      arrive()
      yield 'depot'
      outing(F.STORY_STAGE_RESERVE)
      click('#dock');click('#portOrders')
      check(get(F.STORY_PHASE)===F.STORY_HOME_B,'Резерв')
      yield 'dispatch'
    }
    check(get(F.STORY_GOAL)===get(F.STORY_ISSUER),'Цель больницы')
    arrive()
    check(read(F.REWARDS)===total,'Ранняя выплата')
    click('.jobSheet .jobMain')
    check(get(F.STORY_PHASE)===[F.STORY_END_A,F.STORY_END_B,F.STORY_END_C][branch],'Итог')
    check(read(F.REWARDS)===total+get(F.STORY_PAY),'Начисление')
    check(document.querySelector('.jobReceipt').innerText.split('доверие').length===3,'Доверие в портах')
    yield trip
    click('.jobSheet .jobMain')
    click('#portBack')
    check(document.querySelector('.storyNews')?.innerText.includes('койки'),'Новость')
    if(!branch)yield 'news'
    click('#portRest')
    check(document.querySelector('.portCamp .jobReceipt')?.innerText.includes(get(F.CLINIC_BEDS)+' койки'),'Отдых')
    if(branch===1)yield 'care'
    click('#portBack');click('#leavePort')
    if(branch!==2){
      if(!ground.active)click('#descend')
      if(branch===1){
        // Wounded colonists compete for two places after a real surface fight.
        click('#journal');click('[data-band="5"]')
        for(let i=0;i<30&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
          if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
          check(game.act(F.ADVANCE,1800,0,0),'Погоня за стаей')
          journey.checkpoint();update();paint()
        }
        click('#boardingStart');tactical.skipEntry();paint()
        click('#fightOptions');click('#voyageAuto');click('#confirmRetreat')
        check(read(F.OUTCOME)===F.VICTORY,'Отряд не вернулся')
        click('#backToMap')
      }
      const town=ground.sites.findIndex(t=>t.uid===get(F.STORY_FORK_SITE))
      check(town>0,'Потерян адрес посёлка')
      click((ground.sites[town].button.hidden?'#groundCompass':'#towns')+' button:nth-child('+(town+1)+')')
      travel()
      click('#dock')
      check(get(F.CLINIC_BEDS)===(branch?2:0),'Места в посёлке')
      check(document.querySelector('.storyNews')?.innerText.includes(branch?'Фельдшер':'закрыт'),'Новость посёлка')
      yield branch?'village':'closed'
      click('#portRest')
      check(document.querySelector('.portCamp .jobReceipt')?.innerText.includes(branch?'2 койки':'Медпункт закрыт'),'Медпункт')
      if(!branch)yield 'shut'
      else{
        const names=[]
        for(let i=0;i<read(F.ROSTER_COUNT);i++){
          const id=game.readGame(F.PERSON,i,F.PERSON_ID)
          if(game.readGame(F.WARD,id,F.WARD_CLINIC)>0)names.push(crewName(id))
        }
        check(names.length===2&&names.every(name=>$('portContent').innerText.includes(name)),'Список пациентов')
        yield 'patients'
        click('.portCamp .restHere')
        check(!read(F.CAMP_TICKS),'Стоянка')
      }
      click('#portBack');click('#leavePort')
    }
    check(journey.saveManual(),'Слот')
    click('#journal')
    click('#records .jobRoad+.jobHistory summary')
    check($('records').innerText.includes('Пустые койки'),'Журнал')
    if(branch===2)yield 'journal'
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
      check(scroll.scrollWidth<=scroll.clientWidth+1,'Ширина '+name)
      if(name==='board')check(document.querySelector('.jobList [data-story="'+F.STORY_WARDS+'"]'),'Список заказов')
      check(scroll.scrollHeight<=scroll.clientHeight+1,'Высота '+name+' '+scroll.scrollHeight+' / '+scroll.clientHeight)
    }
    return {name,portraits:[]}
  }
})()
void 0
