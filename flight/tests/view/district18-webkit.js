// Run in the non-persistent WebKit harness. Everything through landing is
// the normal journey, including the stop at the signal and resuming chase.
window.uiTest=(()=>{
  function check(condition,description){if(!condition)throw Error(description)}
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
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
    check(read(F.INFILTRATION)===1&&read(F.DISTRICT_LAYOUT)===19,"Approach map")
    camera.showMap()
  }

  function step(id){
    // Use ordinary selected cells and the real encounter turn queue.
    for(let i=0;i<14&&(read(F.ACTIVE)!==2||game.readGame(F.UNIT,2,F.AP)!==9);i++)
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Next turn')
    check(read(F.ACTIVE)===2&&read(F.INFILTRATION)===1,'Scout')
    check(tile(id,F.EXPLORED),'Uncharted order '+id)
    camera.centre(id,true)
    const [x,y]=[F.X,F.Y].map(axis=>game.projectHex(id,axis,...camera.view))
    check(tactical.pick(x,y)===id,'Screen hit '+id)
    check(game.act(F.SELECT,id,0,0),'Choose target')
    check(game.previewPath(2,id)&&game.routeInfo(0,F.PATH_EXPOSURE)===0,'Route '+id)
    for(let i=1;i<=game.routeInfo(0,F.PATH_STEPS);i++)
      check(tile(game.routeInfo(i,F.PATH_CELL),F.EXPLORED),'Hidden step')
    check(game.act(F.MOVE,2,id,0),'Walk')
    check(cell(2)===id&&read(F.INFILTRATION)===1,'Silent route')
    tactical.update()
    journey.checkpoint()
    paint()
  }
  function* scenes(){
    click("#titleTraining")
    tactical.skipEntry()
    map("landSites",0,42)
    yield "planet"
    camera.centre(cell(0),true);camera.scale(1.31);camera.rotate(-.27);yield "planetclose"
    map("beltSites",0,42)
    yield "belt"
    map("shipSites",0,42)
    yield "alternate"
    click("#resume")

    click('#titleNew')
    $('worldSeed').value='13'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    click('#firstPort')
    while(ship(F.UNDERWAY))advance()
    click('#dock');click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    check($('portJobs').innerText.includes('скрытно'),'Bounty terms')

    click('.jobMain');click('.jobMain')
    const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
    for(let i=0;i<30&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(0,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==0)click('#jobRoute')
      advance()
    }
    check($('boardingNotice').open&&!$('boardingApproach').hidden,'Encounter dialog')

    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.INFILTRATION)===1&&read(F.SEED)===2329596763&&cell(2)===903,'Missing approach')
    yield 'arrival'
    camera.showMap(); yield "warehouse"
    check(journey.saveManual(),'manual slot')
    check(!tile(992,F.EXPLORED),'South gate revealed')
    step(944)
    step(985)
    check(cell(12)===793,'Guard at crossing')
    camera.rotate(.31)
    yield 'watch'
    step(988)
    step(990)
    step(992)
    check(read(F.ROUND)===5&&cell(12)===796&&game.previewAttack(2,796),'South opening')
    camera.rotate(-.16)
    camera.centre(914)
    yield 'aim'

    // Reload the landing and take the long northern route. This passes
    // through cell 443 and ends in a newly discovered hall beyond it.
    click('#resume')
    check(journey.loadManual(),'manual load')
    tactical.skipEntry()
    check(cell(2)===903&&!tile(992,F.EXPLORED)&&!tile(248,F.EXPLORED),'Survey carried across branches')
    for(const id of [747,671,594,598])step(id)
    camera.rotate(.23)
    yield 'north'
    for(const id of [520,405,248])step(id)
    check(cell(0)===864&&cell(1)===863&&cell(12)===-1&&read(F.ROUND)===7,'Quiet flank')
    check(tile(248,F.DISTRICT_PART)===F.LOT_HALL&&tile(443,F.EXPLORED),'Northern hall')
    check(tile(520,F.EXPLORED)&&!tile(520,F.VISIBLE),'Northern passage forgotten')
    yield 'hall'
    camera.showMap()
    yield 'survey'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name,portraits:[]}
  }
})()
void 0
