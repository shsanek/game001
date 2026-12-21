// Drive the actual desks, courses, combat and return to the exchange.
window.uiTest=(()=>{
  const check=(ok,m)=>{if(!ok)throw Error(m)}
  function click(sel){
    const button=document.querySelector(sel)
    check(button&&!button.disabled,'Disabled '+sel+' '+$('error').textContent)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+sel)
    button.click()
    paint()
  }
  function fly(){
    for(let i=0;i<80;i++){
      if($('boardingNotice').open)click('#boardingAvoid')
      if(!ship(F.UNDERWAY))return
      if(ship(F.PAUSED))click('#pause')
      check(game.act(F.ADVANCE,1800),'advance')
      journey.checkpoint();update();paint()
    }
    throw Error('Flight')
  }
  function focus(){
    for(let i=0;i<24;i++)ground.track(.1)
    paint()
  }
  function move(a){
    const dest=oreRead(F.ORE_PATH)
    if(dest<0)return false
    if(game.previewPath(a,dest))return game.act(F.MOVE,a,dest)
    let best=0,cell=-1
    for(let i=0;i<read(F.TILES);i++){
      const step=oreRead(F.ORE_PATH,i)
      if(step>best&&game.previewPath(a,i)){cell=i;best=step}
    }
    return cell>=0&&game.act(F.MOVE,a,cell)
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld');click('#firstPort')
    fly()
    click('#dock');click('#portOrders')
    yield 'counter'
    click('.mineLink')
    const credits=read(F.CREDITS)
    yield 'brief'
    click('.oreBuy')
    check(oreTracking()&&read(F.CREDITS)===credits-oreRead(F.ORE_FEE),'chart purchase')
    click('.oreDepart')
    check(ground.active&&read(F.DOCKED)===0,'descent')
    focus()
    yield 'globe'
    click('#dropPin')
    check(ship(F.UNDERWAY),'real course')
    fly()
    journey.arrived();focus()
    check(oreAllowed(F.MINE_LAND),'mine not reached')
    click('#jobRoute')
    check(tactical&&oreRead(F.ORE_ACTIVE),'tactical')
    tactical.skipEntry()
    paint()
    yield 'quarry'
    for(let i=0;i<50&&!oreAllowed(F.MINE_START);i++){
      const a=read(F.ACTIVE)
      if(!move(a))check(game.act(F.END_TURN,a),'end')
    }
    tactical.update()
    click('#quarryAct')
    check(oreRead(F.ORE_WAVE)===1,'first wave')
    check(journey.saveManual(),'save')
    yield 'drill'
    if(window.packTrip==='underground')return
    for(let i=0;i<100&&!oreAllowed(F.MINE_GO);i++){
      const a=read(F.ACTIVE)
      if(read(F.AUTOMATIC))check(game.act(F.AUTO_STEP,a),'fauna')
      else if(oreRead(F.ORE_WAVE)>=3&&move(a))continue
      else {
        let hit=false
        for(let j=12;j<24;j++){
          const c=game.readGame(F.UNIT,j,F.CELL)
          if(c>=0&&game.previewAttack(a,c)&&game.act(F.ATTACK,a,c)){hit=true;break}
        }
        if(!hit)check(game.act(F.END_TURN,a),'defence')
      }
    }
    tactical.update()
    check(oreRead(F.ORE_AMOUNT)===2&&oreRead(F.ORE_CARGO)===0,'cargo before launch')
    yield 'evacuation'
    click('#quarryAct')
    check(read(F.OUTCOME)===F.VICTORY,'lift')
    yield 'returned'
    click('#backToMap')
    check(oreRead(F.ORE_CARGO)===2&&read(F.DOCKED)<0,'sealed cargo')
    choose(0);fly()
    click('#dock');click('#portMarket')
    click('.holdTop .mineLink')
    yield 'exchange'
    const cash=read(F.CREDITS),kits=read(F.REPAIR_KITS)
    click('#oreMarket .oreSell')
    click('#oreMarket .oreRefine')
    check(read(F.CREDITS)===cash+oreRead(F.ORE_PRICE)&&read(F.REPAIR_KITS)>kits&&!oreRead(F.ORE_CARGO),'sale')
    click('#portBack');click('#leavePort');click('#journal')
    check($('records').innerText.includes('продано 1')&&$('records').innerText.includes('переработано 1'),'stale log')
    yield 'journal'
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    const rects=[...document.querySelectorAll('#quarryPanel,#quarryMarkers span')]
      .map(e=>[e.id||e.textContent,e.getBoundingClientRect()]).filter(([,r])=>r.width>0)
    for(const [i,[a,r]] of rects.entries()){
      check(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,'bounds '+a)
      for(const [b,t] of rects.slice(i+1))
        check(r.left>=t.right||r.right<=t.left||r.bottom<=t.top||r.top>=t.bottom,'Overlap '+a+' '+b)
    }
    return {name,portraits:[]}
  }
})()
void 0
