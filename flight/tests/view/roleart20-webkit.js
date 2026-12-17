// Offscreen training and a real surface encounter. The pinned preview
// is left intact for the reload and campaign slot checks in webkit.m.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const cell=id=>unit(id,F.CELL)
  const pos=(id,key)=>game.readGame(F.TILE,cell(id),key)
  function closeup(id,scale,angle,dx=0,dz=0){
    camera.home(pos(id,F.X)+dx,pos(id,F.Z)+dz)
    camera.rotate(angle)
    camera.scale(Math.min(scale,innerWidth/6.5)/camera.zoom)
    camera.pan(0,-innerHeight*.04)
  }
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.click()
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Flight stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function turn(round,id){
    for(let i=0;i<100&&(read(F.ACTIVE)!==id||read(F.ROUND)!==round);i++)
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Turn')
    check(read(F.ACTIVE)===id&&read(F.ROUND)===round,'Missed turn')
    tactical.update()
    paint()
  }
  function* scenes(){
    click('#titleTraining')
    tactical.skipEntry()
    check([F.ROLE_GUARD,F.ROLE_REACH,F.ROLE_CLOSE,F.ROLE_RANGED].every((r,i)=>unit(i,F.COMBAT_ROLE)===r),'Starting roles')
    yield 'training'
    closeup(0,142,.59,-.84,.49)
    yield 'rigs'
    click('#orders [data-order="2"]')
    check(unit(0,F.PROTECTION)===15&&unit(1,F.PROTECTION)===5,'Passive field')
    click('#move')
    check(unit(0,F.PROTECTION)===30&&unit(1,F.PROTECTION)===15,'Raised field')
    click('#queue [data-unit="1"]')
    closeup(0,123,-.25,-.89,0)
    yield 'wall'
    click('#resume')
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<9&&read(F.DOCKED)!==0;i++)advance()
    click('#descend')
    check(journey.pursue(0),'Pursuit')
    for(let i=0;i<9&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++)advance()
    click('#boardingStart')
    tactical.skipEntry()
    const ids=Array.from({length:read(F.UNITS)},(_,i)=>i)
    const guard=ids.find(i=>unit(i,F.COMBAT_ROLE)===F.ROLE_GUARD)
    const pike=ids.find(i=>unit(i,F.COMBAT_ROLE)===F.ROLE_REACH)
    turn(2,guard)
    click('#orders [data-order="2"]')
    click('#move')
    turn(3,pike)
    check(unit(pike,F.GUARD_SOURCE)===guard&&unit(pike,F.PROTECTION)===15,'Campaign cover')
    const foe=ids.find(i=>i>=read(F.BATTLE_LIMIT)&&cell(i)>=0&&pos(i,F.VISIBLE)&&game.hexDistance(cell(pike),cell(i))===2)
    check(foe!==undefined,'No visible target')
    click('#orders [data-order="1"]')
    tactical.focus(foe)
    check(game.actionInfo(F.REACH_CELL)===cell(guard)&&!$('move').disabled,'Missing bridge')
    yield 'reach'
    closeup(guard,153,-.15,0,.1)
    yield 'through'
    check(journey.saveManual(),'Manual slot')
    tactical.update()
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
