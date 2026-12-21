// Run in the non-persistent WebKit harness. Everything through boarding is
// the normal journey, including the stop at the signal and resuming chase.
window.uiTest=(()=>{
  function check(condition,description){if(!condition)throw Error(description)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click();paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function map(host, index, seed){
    $("chooseMap").click()
    $(host).children[index].click()
    $("fieldSeed").value=String(seed)
    $("fieldSeed").oninput()
    $("approachLayout").checked=true
    $("approachLayout").onchange()
    $("beginMap").click()
    tactical.skipEntry()
    tactical.update()
    paint()
    check(read(F.INFILTRATION)===1,"Approach map")
  }


  const cell=(who,k)=>game.readGame(F.TILE,game.readGame(F.UNIT,who,F.CELL),k)
  function shot(dx,dz,angle,zoom){
    camera.home(cell(0,F.X)+dx,cell(0,F.Z)+dz)
    camera.rotate(angle)
    camera.scale(Math.min(zoom,innerWidth/12)/camera.zoom)
  }
  function step(id){
    // Use real turns from the first contract. The two other crew keep
    // watch at the dock. Rendering must preserve the recovered command.
    for(let i=0;i<20&&(read(F.ACTIVE)!==2||game.readGame(F.UNIT,2,F.AP)!==9);i++)
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Next turn')
    check(read(F.ACTIVE)===2,'Scout')
    check(game.act(F.SELECT,id,0,0)&&game.act(F.MOVE,2,id,0),'Walk '+id)
    check(game.readGame(F.UNIT,2,F.CELL)===id,'Arrival '+id)
    tactical.update()
    journey.checkpoint()
    paint()
  }
  function* scenes(){
    click("#titleTraining")
    tactical.skipEntry()
    map("landSites",0,42)
    shot(2,0,-.17,64); yield "town"
    shot(2,-4,.71,81); yield "townclose"
    map("beltSites",0,42)
    shot(2,0,-.33,58); yield "mine"
    shot(-1,2,2.77,42); yield "mineback"
    map("shipSites",0,42)
    shot(0,-2,-.25,69); yield "freighter"
    shot(-10,1,1.27,65); yield "gangway"
    click("#resume")
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort')
    while(ship(F.UNDERWAY))advance()
    // Depart 22 ticks later to retain this exact deck and its pinned path.
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
    check(game.act(F.ADVANCE,22),'Departure')
    signedHunt31(check,click)
    check($('portJobs').innerText.includes('При абордаже бой начнётся сразу'),'Bounty terms')

    click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<30&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&$('boardingApproach').hidden,'Encounter dialog')

    dock31(game,F,click)
    tactical.tickEntry(1.11,1)
    yield "boarding"
    tactical.skipEntry()
    check(read(F.INFILTRATION)===0&&read(F.SITE)===F.DECK,'Open boarding')
    yield 'arrival'
    shot(3,-1,-.28,73); yield "deck"
    shot(-1,-1,.37,51); yield "deckwide"
    shot(-6,-1,.17,76); yield "left"
    shot(-1,-6,-.21,75); yield "up"
    shot(0,0,2.23,31); yield "overview"
    for(const id of [514,518,636,678]){
      step(id)
      camera.centre(id)
      camera.scale(Math.min(innerWidth/13,75)/camera.zoom)
      camera.rotate(id===518?.23:-.35)
      yield id===514?'leaving':id===518?'hall':id===636?'junction':'depot'
    }
    camera.showMap()
    yield 'chart'
    check(journey.saveManual(),'manual slot')
    tactical.update()
    paint()
  }
  const run=scenes()
  return async()=>{
    await prepareHunt31(42)
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name,portraits:[]}
  }
})()
void 0
