// Same camera poses before and after each change in the wall mesh.
// Use real controls and a manual slot in the offscreen WKWebView.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const job=(k,i=-1)=>game.readGame(F.JOB,i,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    check(button.contains(top),'Covered '+selector+' by '+top?.id)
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
    camera.scale(Math.min(zoom,innerWidth/10)/camera.zoom)
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    const cell=(x,y)=>y*read(F.COLUMNS)+x
    const tile=(id,k)=>game.readGame(F.TILE,id,k)
    for(const [seed,id,label] of [[28,707,'barrier'],[247,909,'fork']]){
      click('#chooseMap')
      click('#beltSites button')
      $('fieldSeed').value=String(seed)
      $('fieldSeed').oninput()
      click('#beginMap')
      tactical.skipEntry()
      check(tile(id,F.DISTRICT_PART)===F.LOT_BENCH&&tile(id,F.EXPLORED),'Barrier')
      shot(id,0,0,.24,100)
      yield label
    }
    for (const [kind,label,x,y,angle] of [
      [0,'centre',8,9,-.35], [1,'ruin',1,2,-.25], [2,'block',5,10,.88],
      [3,'yard',10,5,.31], [4,'cottage',7,10,-.44], [5,'fence',7,1,-.38],
      [6,'shell',8,10,.32], [7,'tower',6,11,.42]
    ]){
      click('#chooseMap')
      click('#urbanMaps')
      const index=[...document.querySelectorAll('#urbanSites button')].findIndex(b=>b.querySelector('b').textContent===urbanAreas[kind][0])
      click('#urbanSites button:nth-child('+(index+1)+')')
      $('fieldSeed').value='42'
      $('fieldSeed').oninput()
      click('#beginMap')
      tactical.skipEntry()
      check(read(F.URBAN_KIND)===kind&&read(F.SEED)===42,'District '+label)
      shot(cell(x,y),0,0,angle,81)
      yield label
    }
    click('#resume')
    arrive(1)
    click('.jobMain')
    click('.jobMain')
    tactical.skipEntry()
    const med=job(F.SALVAGE_CELL,0),pump=job(F.SALVAGE_CELL,1),core=job(F.SALVAGE_CELL,2)
    check(tile(med,F.DISTRICT_ZONE)===F.BAY_SICKBAY && tile(pump,F.DISTRICT_ZONE)===F.BAY_DRIVE &&
      tile(core,F.DISTRICT_ZONE)===F.BAY_CORE,'Salvage sites')
    check(journey.saveManual(),'Manual slot')

    check([20,23].every(x=>tile(cell(x,12),F.DISTRICT_PART)===F.LOT_GATE),'Openings')
    check(tile(cell(5,11),F.PIPE_END)>=0,'Hatch')
    for(const [name,x,y,angle] of [
      ['sill',21,12,0],['bend',10,21,0],['flank',10,21,-1.27],['crew',4,15,.34],
      ['hatch',4,11,-.61],['angle',22,12,1.31],['starboard',29,22,0]
    ]){
      shot(cell(x,y),0,0,angle,102)
      yield name
    }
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
    return {name,portraits:[]}
  }
})()
void 0
