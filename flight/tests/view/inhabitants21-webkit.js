// Real flights in a fresh nonpersistent WKWebView per location and width.
// Use the first visible local member for the portrait, then the executed
// action for the animation and journal. No writes to the campaign image.
window.uiTest=(()=>{
  const site=window.packTrip
  const [seed,group,role,skill,title]={
    mine:[8,7,F.RAIDER_MINER,F.MINE_CHIP,'Проходчик'],
    port:[23,1,F.RAIDER_STEVEDORE,F.PORT_HAUL,'Стивидор'],
    deck:[84,7,F.RAIDER_ELECTRICIAN,F.DECK_TRIP,'Бортэлектрик']
  }[site]
  function check(ok,why){if(!ok)throw Error(site+' '+why)}
  const fleet=(id,k)=>game.readGame(F.FLEET,id,k)
  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  const cell=id=>unit(id,F.CELL)
  const log=k=>game.readGame(F.ACTION,0,k)
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    button.click()
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Flight')
    journey.checkpoint()
    update()
    paint()
  }
  function arrive(){
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    if(site==='port'){
      click('#firstPort')
      for(let i=0;i<20&&ship(F.UNDERWAY);i++)advance()
      signedHunt31(check,click)
      click('.jobMain')
    }else{
      click('#overview')
      click('#journal')
      click('#records [data-band="'+group+'"]')
    }
    for(let i=0;i<64&&fleet(-1,F.FLEET_PENDING)<0;i++){
      if(fleet(group,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==group)
        click(site==='port'?'#jobRoute':'#pirateTrack')
      advance()
    }
    check(fleet(-1,F.FLEET_PENDING)===group&&!!$('boardingNotice').open===(site!=='deck'),'Contact')
    if(site==='deck')check(menu.naval.encounter&&fleet(-1,F.FLEET_SPECIALIST)===role,'Deck specialist')
    else check($('boardingSpecialist').textContent.includes(title),'Missing briefing')
  }
  const action=(...cmd)=>check(game.act(...cmd),'Command '+cmd)
  function step(){
    const actor=read(F.ACTIVE)
    if(read(F.AUTOMATIC))return action(F.AUTO_STEP,actor)
    if(read(F.INFILTRATION)===1){
      const target=[12,13].find(id=>cell(id)>=0&&game.previewAttack(actor,cell(id)))
      if(target>=0)return action(F.ATTACK,actor,cell(target))
    }else if(unit(actor,F.COMBAT_ROLE)===F.ROLE_GUARD&&!unit(actor,F.GUARDING)&&
        game.previewSkill(actor,cell(actor),F.GUARD_WALL))
      return action(F.ATTACK_SKILL,actor,cell(actor),F.GUARD_WALL)
    action(F.END_TURN,actor)
  }
  function closeup(id,dest=-1){
    const axis=k=>game.readGame(F.TILE,cell(id),k)
    const x=axis(F.X),z=axis(F.Z)
    const dx=dest>=0?game.readGame(F.TILE,dest,F.X)-x:0
    const dz=dest>=0?game.readGame(F.TILE,dest,F.Z)-z:0
    camera.home(x+dx*.5,z+dz*.5)
    camera.rotate(dest>=0?-.11-Math.atan2(dz,dx):{mine:-.80,port:-1.17,deck:-.43}[site])
    camera.scale(Math.min(dest>=0?144:159,innerWidth/(Math.hypot(dx,dz)+3.6))/camera.zoom)
    camera.pan(0,innerHeight*.032)
  }
  function tick(n){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<n;i++)tactical.tickEntry(.05,1)}
    finally{delete document.hidden}
  }
  function* scenes(){
    arrive()
    yield 'brief'
    dock31(game,F,click)
    tactical.skipEntry()
    let actor=-1
    for(let i=0;i<130;i++){
      if(!read(F.AUTOMATIC)){
        actor=Array.from({length:12},(_,i)=>i+12).find(id=>unit(id,F.FOE_ROLE)===role&&cell(id)>=0)
        if(actor>=0)break
      }
      step()
    }
    check(actor>=0,'No local specialist')
    tactical.update()
    tactical.focus(actor)
    closeup(actor)
    check(read(F.SELECTED)===cell(actor),'Invisible target')
    yield 'field'
    click('#intel')
    const status=$('statusPanel').innerText
    check(status.includes(title)&&status.includes(abilityNames[skill])&&status.includes('Поведение'),'Profile '+status)
    yield 'profile'
    tactical.hideStatus()
    for(let i=0;i<160;i++){
      const target=read(F.AUTO_DESTINATION)
      if(read(F.ACTIVE)===actor&&target>=0&&game.previewAttack(actor,target)&&game.actionInfo(F.ACTION_TYPE)===skill){
        tactical.update()
        check(tactical.advance(F.AUTO_STEP),'Animation')
        closeup(actor,target)
        tick(site==='port'?9:10)
        check(log(F.ACTION_TYPE)===skill&&log(F.HIT)===1,'Effect')
        yield 'action'
        tick(32)
        break
      }
      step()
    }
    check(log(F.HIT)===1&&log(F.ACTION_TYPE)===skill,'Action missing')
    for(let i=0;i<60&&read(F.AUTOMATIC);i++)step()
    check(!read(F.AUTOMATIC),'No crew turn')
    tactical.update()
    click('#results')
    check($('battleLog').innerText.includes(abilityNames[skill]),'Journal')
    yield 'journal'
    click('#results')
    check(journey.saveManual(),'Manual slot')
    tactical.update()
    paint()
  }
  const run=scenes()
  return async()=>{
    await prepareHunt31(23)
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const portraits=[]
    if(name==='profile'){
      for(const face of document.querySelectorAll('#statusPanel .statusFace')){
        const {x,y,width,height}=face.getBoundingClientRect()
        const image=new Image()
        image.src=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)[1]
        await image.decode()
        portraits.push([x,y,width,height])
      }
      check(portraits.length===2,'Portraits')
    }
    return {name:site+'-'+name,portraits}
  }
})()
void 0
