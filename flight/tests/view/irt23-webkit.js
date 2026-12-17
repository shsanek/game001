// Real controls, campaign slots and WebGL in a fresh offscreen WKWebView.
window.uiTest=(()=>{
  const trip=window.packTrip,attack=trip==='assault',ward=trip==='ward'
  const id=attack?14:13
  const get=(k,n=id)=>game.readGame(F.FLEET,n,k)
  const pending=()=>get(F.FLEET_PENDING,-1)
  const cell=id=>game.readGame(F.UNIT,id,F.CELL)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' '+message)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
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
  function focus(first,last,zoom){
    const centre=k=>(game.readGame(F.TILE,cell(first),k)+game.readGame(F.TILE,cell(last),k))/2
    camera.home(centre(F.X),centre(F.Z))
    camera.scale(zoom/camera.zoom)
    camera.pan(0,-innerHeight*.032)
    paint()
  }
  function animate(n){
    Object.defineProperty(document,'hidden',{value:false,configurable:true})
    try{for(let i=0;i<n;++i)tactical.tickEntry(.05,1)}
    finally{delete document.hidden}
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=ward?'2':attack?'6':'32'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click(ward?'#originSettlers':'#originFounders')
    click('#startWorld')
    if(ward){
      click('#firstPort')
      for(let i=0;i<30&&ship(F.UNDERWAY);i++)advance()
      click('#dock')
      click('#portShip')
      click('#hullInfirmary')
      click('#hullInstall')
      click('#shipClose')
      click('#leavePort')
    }else click('#overview')
    click('#journal')
    click('#records [data-band="'+id+'"]')
    for(let i=0;i<30&&!get(F.FLEET_VISIBLE);++i)advance()
    if(attack)click('#pirateTrack')
    for(let i=0;i<45&&pending()<0;++i)advance()
    check(pending()===id&&$('irtRadio').open,'No call')
    check(get(F.FLEET_INVITED)===Number(attack),'Wrong caller')
    const names=Array.from($('irtCrew').querySelectorAll('b'),e=>e.textContent)
    check(names.length===get(F.FLEET_SIZE),'Missing members')
    check($('irtRisk').innerText.includes(attack?'чужой':'100/100'),'No risk')
    if(!ward)yield 'call'
    click('#irtClash')
    check($('boardingNotice').open&&!$('irtRadio').open&&get(F.FLEET_BOARDING),'Clash')
    check(defendingDeck()!==attack&&$('boardingHull').hidden===attack,'Defending')
    check($('boardingApproach').hidden&&$('boardingOrigin').innerText.includes('сразу'),'Stealth')
    if(ward)check($('boardingOrigin').innerText.includes('лазарет'),'Missing module')
    yield 'brief'
    click('#boardingStart')
    tactical.skipEntry()
    check(read(F.SITE)===F.DECK&&!read(F.INFILTRATION)&&read(F.ROUND)===1,'Start')
    check($('mapName').textContent.includes(attack?'Мантия':ward?'Аргос':'Веспер'),'Vessel '+$('mapName').textContent)
    check($('deckState').hidden===attack,'Damage strip')
    check(!read(F.AUTOMATIC)&&cell(attack?12:14)>0,'Opening actor')
    check(journey.saveManual(),'Landing save')
    if(ward){
      check(read(F.CREW_COUNT)===12,'Settlers')
      const actor=read(F.ACTIVE),bed=706
      check(game.readGame(F.TILE,bed,F.DISTRICT_ZONE)===F.BAY_MEDICAL&&game.previewPath(actor,bed),'Sickbay path')
      check(game.act(F.MOVE,actor,bed,0)&&cell(actor)===bed,'Sickbay move')
      tactical.update()
      focus(actor,1,Math.min(innerWidth/16,72))
      yield 'infirmary'
      focus(actor,actor,Math.min(innerWidth/8,104))
      yield 'inside'
      check(journey.save()&&journey.saveManual(),'Save')
      return
    }
    focus(1,attack?12:14,Math.min(innerWidth/17,77))
    yield 'overview-close'
    camera.showMap()
    yield 'field'
    for(const seat of attack?[0,1]:[2]){
      const actor=12+seat,role=['Голос','Ткач','Страж'][seat],skill=['Созвучие','Петля','Таран'][seat]
      check(cell(actor)>=0,'Crew not in sight')
      tactical.focus(actor)
      focus(actor,actor,155)
      camera.rotate(-.97)
      paint()
      yield ['voice','weaver','sentinel'][seat]
      click('#intel')
      const detail=$('statusPanel').innerText
      check(detail.includes(names[seat])&&detail.includes(role)&&detail.includes(skill)&&detail.includes('Поведение'),'Profile '+detail)
      yield 'profile-'+['voice','weaver','sentinel'][seat]
      tactical.hideStatus()
    }
    let shown=false
    const action=k=>game.readGame(F.ACTION,0,k)
    for(let step=0;step<80&&!read(F.OUTCOME);step++){
      const actor=read(F.ACTIVE),dst=read(F.AUTO_DESTINATION)
      if(!shown&&actor===(attack?13:12)&&dst>=0&&game.previewAttack(actor,dst)&&
         game.actionInfo(F.ACTION_TYPE)===(attack?F.IRT_SNARE:F.IRT_CHORD)){
        tactical.update()
        check(tactical.advance(F.AUTO_STEP),'Animation')
        check(action(F.HIT)&&(attack?action(F.PUSH_CELL)===cell(2):action(F.CHORD_AFFECTED)===1),'Outcome')
        focus(actor,action(F.VICTIM),Math.min(innerWidth/(attack?8:16),116))
        animate(attack?9:13)
        yield attack?'snare':'chord'
        animate(32)
        shown=true
      }else check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor,0,0),'Turn')
      if(read(F.ATTEMPTS)&&!read(F.AUTOMATIC)&&game.readGame(F.ACTION,0,F.ACTION_ROUND)>=2)break
    }
    check(shown,'Special action')
    tactical.update()
    camera.showMap()
    click('#results')
    check(['Созвучие','Петля','Таран'].some(n=>$('battleLog').innerText.includes(n)),'Journal '+$('battleLog').innerText)
    yield 'journal'
    click('#results')
    check(journey.save()&&journey.saveManual(),'Save')
    tactical.update()
    paint()
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    paint()
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const portraits=[]
    for(const face of document.querySelectorAll('#queue [data-actor],#turnFace,#autoFace')){
      const url=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      if(!url||face.hidden)continue
      const image=new Image()
      image.src=url[1]
      await image.decode()
    }
    if(name.startsWith('profile')){
      for(const face of document.querySelectorAll('#statusPanel .statusFace')){
        const {x,y,width,height}=face.getBoundingClientRect()
        const image=new Image()
        image.src=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)[1]
        await image.decode()
        portraits.push([x,y,width,height])
      }
      check(portraits.length===2,'Portraits')
    }
    return {name:trip+'-'+name,portraits}
  }
})()
void 0
