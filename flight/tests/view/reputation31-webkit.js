// Real orders, public UI and non-persistent campaign slots.
window.uiTest=(()=>{
  const by=selector=>document.querySelector(selector)
  const all=selector=>Array.from(document.querySelectorAll(selector))
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const score=id=>game.readGame(F.REPUTATION,id,F.REP_SCORE)
  const snapshot=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  function click(selector){
    const button=by(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=window.packTrip==='clinic'?'7':'42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    for(let i=0;i<32&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,1800),'Flight')
      journey.checkpoint();update();paint()
    }
    click('#dock')
    if(window.packTrip==='clinic'){
      storyPlay29(game,F,F.STORY_WARDS)
      click('#leavePort');journey.save();update();paint();click('#dock');click('#portOrders')
      click('[data-story="'+F.STORY_WARDS+'"]')
      const offer=by('.repPreview').innerText
      check(offer.includes('Оставить один ящик')&&offer.includes('Найти новую партию'),'Missing outcomes')
      yield 'clinic'
      click('.repLink');click('#portBack')
      check(by('.repPreview').innerText===offer,'Lost story')
      click('.jobMain')
      check(storyRead(F.STORY_ACTIVE)===F.STORY_WARDS,'Wrong story')
    }else{
      click('#portOrders')
      const before=snapshot()
      const number=all('.jobChoice').length
      check(number>0&&number===all('.jobChoice .repSource').length,'Employer count')
      yield 'board'
      const kind=F.JOB_DELIVERY
      const id=factions.job(kind)
      click('[data-job="'+kind+'"]')
      check(by('.repLead').innerText.includes(factions.name(id)),'Employer')
      check(by('.repPreview').innerText.includes('Отменить −20')&&by('.repPreview').innerText.includes('Сдать +10'),'Terms')
      yield 'offer'
      click('.repLink')
      check(all('#portJobs .repGroup').length===F.FCT_COUNT,'Missing faction')
      click('#portBack')
      check(snapshot()===before,'Read-only terms')
      click('.jobMain')
      click('.jobControls button:last-child')
      check(by('#portJobs').innerText.includes('Доверие порта'),'Cancellation')
      click('.jobControls button:last-child')
      check(job(F.JOB_ID)<0&&score(id)===-20&&job(F.JOB_RELATIONS)===40,'Conflated port and faction')
      check($('portNotice').innerText.includes('−20'),'Missing receipt')
      yield 'cancel'
      click('.repLink')
      check(all('#portJobs .repGroup')[id].innerText.includes('Договор расторгнут'),'Reason')
      for(const row of all('#portJobs .repGroup')){
        const box=row.getBoundingClientRect()
        for(const child of row.children){
          const r=child.getBoundingClientRect()
          check(r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom,'Escaped '+child.className)
        }
      }
      yield 'factions'
      click('#portBack');click('#portBack')
      click('#portMarket')
      check(by('.repMarket').innerText.includes('Наценка'),'Trade effect')
      yield 'market'
      click('#portBack')
      click('#portOrders')
    }
    click('#portBack');click('#leavePort')
    check(journey.save()&&journey.saveManual(),'Both slots')
    click('#journal')
    click('.repJournal summary')
    check(all('#records .repGroup').length===F.FCT_COUNT,'Log')
    check(by('#records .repGrid').scrollWidth<=by('#records .repGrid').clientWidth+1,'Narrow journal')
    if(window.packTrip!=='clinic')yield 'history'
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL')
    for(const node of all('#portScroll,.repOverview,.repGroup,.repClient,.jobChoice,.jobControls,button.repLink')){
      if(!node.clientWidth)continue
      check(node.scrollWidth<=node.clientWidth+1,'Width '+node.innerText)
      check(node.scrollHeight<=node.clientHeight+1,'Height '+name+' '+node.scrollHeight+'/'+node.clientHeight)
    }
    return {name,portraits:[]}
  }
})()
void 0
