// tests/view/webkit.sh --mist. Exercise the real Wasm, storage and WebGL
// context in the harness's two non-persistent, windowless WKWebViews.
window.uiTest=(()=>{
  function check(condition,description){if(!condition)throw Error(description)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.click()
    paint()
  }
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
  const crew=()=>Array.from({length:read(F.CREW_COUNT)},(_,i)=>cell(i))
  const centres=()=>Array.from({length:read(F.TILES)},(_,i)=>i)
  const point=id=>[F.X,F.Y].map(axis=>game.projectHex(id,axis,...camera.view))
  const explored=()=>centres().filter(i=>tile(i,F.EXPLORED))
  function inspect(){
    check(read(F.DISTRICT_LAYOUT)===19,'Expected a new field')
    const view=new Float32Array(game.memory.buffer,game.worldView(),48)
    check(view[46]===19&&view[47]===1&&view[8]>0,'Missing vision map')
    const data=new Uint8Array(game.memory.buffer,view[8],39*29)
    let hidden=0
    for(const i of centres()){
      const sight=tile(i,F.VISIBLE),memory=tile(i,F.EXPLORED)
      check(!sight||memory,'Missing memory '+i)
      check(data[i]===(sight?255:memory?127:0),'Mask '+i)
      if(!sight)check(!tile(i,F.EXPOSURE)&&tile(i,F.OCCUPANT)<0,'Hidden patrol '+i)
      if(!memory){
        hidden++
        check(!tile(i,F.ACTION_ZONE),'Unknown action '+i)
      }
    }
    check(hidden>500,'Initial district exposed')
  }
  function inView(id){
    const [x,y]=point(id)
    return x>22&&x<W-22&&y>65&&y<H-138
  }
  function chart(){
    if(!tactical.overview())click('#home')
    check(tactical.overview(),'Home did not show chart')
    check(explored().every(inView),'Home cut a room')
  }
  function gestures(){
    check(crew().every(inView),'Landing clipped the crew')
    check(!$('mapCaption').textContent.includes('×'),'Size in header')
    const near=camera.zoom,initial=read(F.SELECTED)
    chart()
    const fitted=camera.zoom
    check(fitted<near,'Home zoom')
    camera.rotate(-.8)
    camera.scale(.01)
    check(camera.zoom<fitted,'Far zoom')
    paint()
    tactical.orders.pick(0)
    paint()
    inspect()
    // Hover and selection both respect the frontier. A visible wall in
    // front of a hidden tile is still a valid hit.
    let misses=0
    for(const i of centres())if(!tile(i,F.EXPLORED)&&inView(i)){
      const [x,y]=point(i),hit=tactical.pick(x,y)
      if(hit>=0){check(tile(hit,F.EXPLORED),'Picked unknown '+hit);continue}
      canvas.onpointermove({clientX:x,clientY:y})
      paint()
      tactical.select(i)
      check(hover===-1&&read(F.SELECTED)===initial,'Empty click')
      check(!game.routeInfo(0,F.PATH_STEPS)&&!$('details').innerText.includes('Гекс '),'Empty hover')
      check(!game.previewPath(read(F.ACTIVE),i)&&!game.routeInfo(0,F.PATH_STEPS),'Secret path')
      if(++misses===3)break
    }
    check(misses===3,'No uncharted locations tested')
    tactical.orders.cancel()
    // Shift + direction steps a pinned order across the grid. It must
    // stop on the last known hex without shifting the camera to the next.
    camera.rotate(0)
    let tested=false
    for(const i of explored()){
      if(tile(i,F.DISTRICT_PART)===F.LOT_VOID||tile(i,F.OCCUPANT)>=0)continue
      const direction=[0,1,2,3,4,5].find(d=>{
        const j=game.neighbor(i,d)
        return j>=0&&!tile(j,F.EXPLORED)
      })
      if(direction===undefined)continue
      tactical.select(i)
      check(read(F.SELECTED)===i,'Frontier selection')
      const view=camera.view.join(',')
      tactical.neighbor(direction)
      check(read(F.SELECTED)===i&&view===camera.view.join(','),'Keyboard entered fog')
      tactical.orders.cancel()
      tested=true
      break
    }
    check(tested,'No adjacent hidden cell')
    for(const [x,y] of [[4,-6],[7,5],[-8,-4],[-8,4]]){
      camera.pan(W*x,H*y)
      camera.rotate(camera.angle+.86)
      check(crew().some(inView),'Lost crew far out')
    }
    chart()
    click('#home')
    check(!tactical.overview()&&inView(cell(read(F.ACTIVE))),'Cannot return to the turn')
    check(Math.abs(camera.zoom-near)<.02,'Return zoom')
  }
  function map(host,seed,quiet=true){
    click('#chooseMap')
    $(host).children[0].click()
    $('fieldSeed').value=String(seed)
    $('fieldSeed').oninput()
    $('approachLayout').checked=quiet
    $('approachLayout').onchange()
    click('#beginMap')
  }
  function finish(){
    // Without a window the foreground clock has no scheduled frames.
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let n=0;n<40;n++)tactical.tickEntry(.1,1)}
    finally{delete document.hidden}
    check(!tactical.playing,'Motion still playing')
    paint()
  }
  function aim(id){
    check(tile(id,F.EXPLORED),'Uncharted order '+id)
    const [x,y]=point(id)
    check(tactical.pick(x,y)===id,'Screen hit '+id)
    tactical.select(id)
    paint()
    check(read(F.SELECTED)===id,'Select '+id)
    const steps=game.routeInfo(0,F.PATH_STEPS)
    check(steps>0,'Missing route '+id)
    for(let i=0;i<=steps;i++)check(tile(game.routeInfo(i,F.PATH_CELL),F.EXPLORED),'Route enters fog')
  }
  function scoutTurn(){
    for(let n=0;n<18&&(read(F.ACTIVE)!==2||game.readGame(F.UNIT,2,F.AP)<9);n++){
      const cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN
      check(tactical.advance(cmd),'Turn change')
      finish()
    }
    check(read(F.ACTIVE)===2&&read(F.INFILTRATION)===0&&read(F.SITE)===F.DECK,'Scout on deck')
  }
  function walk(id){
    const actor=read(F.ACTIVE)
    if(!inView(id))camera.centre(id)
    aim(id)
    click('#move')
    finish()
    check(cell(actor)===id,'Did not arrive '+id)
    inspect()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    for(const [host,name] of [['shipSites','deck'],['landSites','town'],['beltSites','mine']]){
      map(host,42,name!=='town')
      tactical.tickEntry(1.35)
      yield name+'-landing'
      tactical.skipEntry()
      yield name
      check(crew().length===12,'Missing team')
      gestures()
      chart()
      yield name+'-map'
      camera.rotate(-.8)
      camera.scale(.05)
      yield name+'-far'
      if(name==='deck'){
        const before=explored().length
        walk(514)
        chart()
        check(explored().length>before,'No discovery in training')
        yield 'team'
      }
    }
    map('dockSite',42,false)
    tactical.skipEntry()
    check(!read(F.DISTRICT_LAYOUT),'Older layout')
    click('#home')
    check(tactical.overview(),'Old Home')
    yield '_dock'
    click('#resume')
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
    tactical.tickEntry(.68)
    yield 'airlock'
    tactical.skipEntry()
    yield 'arrival'
    gestures()
    chart()
    const initial=explored()
    yield 'entry'
    // Round trip through the lower rooms of the first ordinary bounty.
    // Remaining members stay at the dock to hold the line of sight there.
    check(cell(2)===472&&!tile(678,F.EXPLORED),'Mission start')
    for(const id of [514,518,636,678,636,518,514,472]){
      scoutTurn()
      walk(id)
      if(id===518&&read(F.ROUND)===2){
        chart()
        yield 'passage'
      }
      if(id===678){
        check(tile(id,F.VISIBLE),'Southern room')
        chart()
        yield 'southern'
      }
    }
    scoutTurn()
    check(initial.every(i=>tile(i,F.EXPLORED))&&explored().length>initial.length+60,'Survey lost')
    check(!tile(678,F.VISIBLE)&&tile(678,F.EXPLORED),'Room should be in shadow')
    chart()
    yield 'return'
    aim(678)
    check($('details').innerText.includes('вне обзора'),'No memory warning')
    yield 'path'
    const memory=explored().join(',')
    check(journey.saveManual(),'Manual slot')
    click('#resume')
    check(journey.loadManual(),'Manual load')
    tactical.skipEntry()
    paint()
    check(read(F.SELECTED)===678&&explored().join(',')===memory,'Lost memory on load')
    check(!tile(678,F.VISIBLE)&&tile(678,F.EXPLORED),'Vision changed on load')
    check(inView(678)&&inView(cell(2)),'Restored order outside view')
    inspect()
    chart()
    yield 'loaded'
    tactical.orders.cancel()
    yield 'restored'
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
