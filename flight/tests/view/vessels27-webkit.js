// Six exercises followed by a campaign boarding of the wreck.
// Use real controls and a manual slot in the offscreen WKWebView.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);check(button.contains(top),'Covered '+selector+' by '+top?.id+' '+r.x+','+r.y)
    button.click()
    paint()
  }
  function arrive(seed){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<20&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint()
      update()
      paint()
    }
    click('#dock')
    click('#portOrders')
    click('.jobSpecial summary')
    click('[data-job="6"]')
    check($('portJobs').innerText.includes('Право на лом'),'Posting')
  }

  function shot(id,dx,dz,angle,zoom){
    camera.home(game.readGame(F.TILE,id,F.X)+dx,game.readGame(F.TILE,id,F.Z)+dz)
    camera.rotate(angle)
    camera.scale(Math.min(zoom,innerWidth/14)/camera.zoom)
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    for(const [index,name] of ['swift','cargo','corvette','ice','needle','mantle'].entries()){
      click('#chooseMap')
      click('#shipSites button:nth-child('+(index+1)+')')
      $('fieldSeed').value='42'
      $('fieldSeed').oninput()
      $('approachLayout').checked=true
      $('approachLayout').onchange()
      if(name==='ice')yield 'picker'
      click('#beginMap')
      tactical.skipEntry()
      tactical.update()
      check(read(F.DECK_MODEL)===index+1 && read(F.INFILTRATION)===1,'Exercise '+name)
      const id=game.readGame(F.UNIT,0,F.CELL)
      shot(id,4.7,0,-.24,61)
      yield name
    }
    click('#resume')
    arrive(1)
    click('.jobMain')
    click('.jobMain')
    tactical.skipEntry()
    const med=job(F.SALVAGE_CELL,0),pump=job(F.SALVAGE_CELL,1),core=job(F.SALVAGE_CELL,2)
    const tile=(id,k)=>game.readGame(F.TILE,id,k)
    check(tile(med,F.DISTRICT_ZONE)===F.BAY_SICKBAY && tile(pump,F.DISTRICT_ZONE)===F.BAY_DRIVE &&
      tile(core,F.DISTRICT_ZONE)===F.BAY_CORE,'Salvage sites')
    check(journey.saveManual(),'Manual slot')
    camera.showMap()
    yield 'wreck'
    shot(med,0,-1,-.28,74)
    yield 'sickbay'
    shot(pump,2,1,-.42,72)
    yield 'pump'
    const helm=Array.from({length:read(F.TILES)},(_,i)=>i).find(i=>tile(i,F.DISTRICT_ZONE)===F.BAY_BRIDGE&&tile(i,F.DISTRICT_PART)===F.LOT_BENCH)
    shot(helm,0,3,-.47,66)
    yield 'bridge'
    update()
    paint()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    if(name==='wreck'){
      const boxes=[]
      for(const el of document.querySelectorAll('#scrapMarks span,#propMarks span,#pipeSignA,#pipeSignB')){
        if(!el.clientWidth)continue
        const rect=el.getBoundingClientRect()
        for(const box of boxes)check(Math.min(rect.right,box.right)<=Math.max(rect.left,box.left)||
          Math.min(rect.bottom,box.bottom)<=Math.max(rect.top,box.top),'Overlapping '+el.textContent)
        boxes.push(rect)
      }
      check(boxes.length>=5,'Missing objective labels')
    }
    for(const el of document.querySelectorAll('#scrapPanel,#scrapList,#scrapMarks span,.scrapPay,.jobMain,#portScroll')){
      if(!el.clientWidth)continue
      const r=el.getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&(el.matches('#scrapMarks span')||el.scrollWidth<=el.clientWidth+1),'Width '+(el.id||el.className)+' '+[r.left,r.right,el.scrollWidth,el.clientWidth])
    }
    return {name,portraits:[]}
  }
})()
void 0
