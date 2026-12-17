window.uiTest=(()=>{
  const get=selector=>document.querySelector(selector)
  function check(ok,why){if(!ok)throw Error(why)}
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click();paint()
  }
  function fly(){
    for(let i=0;i<60&&(read(F.DESTINATION)>=0||ship(F.UNDERWAY));i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint();paint()
    }
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='1'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#atlas')
    atlas.select(3);paint()
    click('#transfer')
    fly()
    check(read(F.SYSTEM_ID)===3,'Rebuilding zone')
    check(game.act(F.SELECT,8,0,0),'Select station')
    fly()
    click('#dock')
    check($('portUrban').hidden,'No city on station')
    click('#portOrders')
    check(!get('.urbanLink'),'No city on board')
    click('[data-job="'+F.JOB_DELIVERY+'"]')
    check(get('.jobBody').innerText.includes('Термоткань'),'Material')
    check(get('.jobSituation').innerText.includes('укрытий'),'Emergency need')
    check(get('.jobPrice').innerText.includes('248 кр.'),'Tariff')
    yield 'freight'
    click('.jobMain');click('.jobMain');fly()
    check(read(F.DOCKED)===1,'Recipient')
    click('#jobRoute')
    check(get('.jobMain').innerText.includes('Сдать'),'Claim')
    click('.jobMain')
    click('#portBack')
    check($('portMarket').title.includes('Термоткань ×3'),'Aid quota')
    click('#portMarket')
    const filter=get('.exchangeSide .stockFilter')
    filter.value='trade';filter.dispatchEvent(new Event('change'))
    if(!get('.shopInfo'))click('.inspectStock')
    check(get('.shopInfo').innerText.includes('Помощь после войны'),'Relief in inventory')
    yield 'market'
    click('#portBack')
    click('#portOrders')
    click('.jobSpecial summary')
    click('[data-job="'+F.JOB_SHIFT+'"]')
    check(get('.jobSituation').innerText.includes('+8%'),'Workshop risk')
    yield 'workshop'
    click('#portBack')
    click('.jobSpecial summary')
    click('[data-job="'+F.JOB_SALVAGE+'"]')
    check(get('.jobSituation').innerText.includes('запчасти'),'Wreck risk')
    yield 'wreck'
    click('#portBack')
    click('.urbanLink')
    check($('urbanDistrict').value==='1','Ravaged port')
    yield 'dispatch'
    click('#portBack');click('#portBack');click('#leavePort')
    check(journey.saveManual(),'Manual slot')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('.jobMain,.jobBody,.jobSituation,.shopInfo,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1,'Width '+(el.id||el.className))
    }
    return {name,portraits:[]}
  }
})()
void 0
