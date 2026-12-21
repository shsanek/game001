// Real refit, orbital encounter, suspended boost and return to the yard.
// Inputs advance the Wasm clock explicitly in the offscreen view.
window.uiTest=(()=>{
  const scene=menu.naval,jets=F.PW_MANEUVER
  const n=k=>game.readNaval(0,0,k),p=(k,id=jets)=>game.readPower(0,id,k)
  const part=k=>game.readGame(F.RIG,jets,F.RIG_POWER+k)
  const check=(v,m)=>{if(!v)throw Error(m)}
  const send=(...a)=>check(game.act(...a),'Order '+a)
  function hit(id){
    const b=$(id),r=b.getBoundingClientRect()
    check(!b.disabled&&r.width&&r.height&&r.x>=0&&r.right<=W&&r.y>=0&&r.bottom<=H,id+' bounds')
    check(b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),id+' covered')
    return b
  }
  function click(id){
    hit(id).click()
    paint()
  }
  function fly(){
    for(let i=0;i<80&&ship(F.UNDERWAY)&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
      if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,3600)
    }
    journey.checkpoint()
    update()
    paint()
  }
  function yard(){
    click('dock')
    click('portShip')
    click('hullToYard')
    click('yardRig')
    click('rigManeuver')
    check($('rigGuns').hidden&&$('rigSwap').hidden&&$('rigRemove').hidden,'Thruster options')
  }
  function feed(value){
    const s=hit('nhFeed0')
    s.value=value
    s.dispatchEvent(new Event('input',{bubbles:true}))
    scene.draw()
  }
  function* scenes(){
    click('titleNew')
    $('worldSeed').value='6'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('originFounders')
    click('startWorld')
    click('firstPort')
    fly()
    yard()
    const cash=read(F.CREDITS)
    click('rigThree')
    check($('rigMaker').innerText.includes('Фарватер')&&$('rigTitle').innerText.includes('ФМ-2 III'),'Model')
    check(part(F.PW_CLASS)===2&&$('rigSpecs').innerText.includes('25,96°/с'),'Preview')
    yield 'yard'
    click('rigAccept')
    check(read(F.CREDITS)===cash-330&&part(F.PW_CLASS)===3,'Purchase')
    click('shipBack')
    click('shipClose')
    click('leavePort')
    send(F.PORT,1)
    const job=k=>game.readGame(F.JOB,F.JOB_HUNT,k)
    const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
    send(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
    send(F.PORT)
    send(F.COURSE,...course)
    fly()
    check(scene.encounter&&n(F.NAV_PAUSED)&&p(F.PW_CLASS)===3,'Incoming encounter')
    click('nhCoast')
    dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}))
    click('nhBoost'+jets)
    check(!p(F.PW_INPUT,F.PW_DRIVE)&&p(F.PW_INPUT)>5&&p(F.PW_CONDITION)===97,'Independent boost')
    scene.look(1.02,1.04)
    scene.zoom(.63)
    click('navalPause')
    check(game.navalStep(700),'Spin')
    const yaw=n(F.NAV_YAW),left=p(F.PW_BOOST_LEFT)
    check(yaw>.45&&n(F.NAV_JETS)>0&&left>2&&left<2.4,'Boosted turn')
    click('navalPause')
    check(n(F.NAV_RUDDER_SET)===0&&n(F.NAV_JETS)<0,'Pause centered the rudder')
    dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}))
    click('nhSave')
    yield 'boost'
    click('navalExit')
    click('titleContinue')
    check(n(F.NAV_YAW)===yaw&&p(F.PW_BOOST_LEFT)===left&&n(F.NAV_PAUSED),'Restored helm')
    check(n(F.NAV_JETS)<0&&p(F.PW_INPUT)>0,'Braking jets')
    feed(0)
    click('navalPause')
    check(game.navalStep(300),'Slide')
    click('navalPause')
    check(n(F.NAV_YAW)===yaw&&n(F.NAV_JETS)===0&&n(F.NAV_YAW_MAX)===0,'Coasting spin')
    yield 'inertia'
    feed(40)
    click('nhFirst'+F.PW_CLOAK)
    click('nhCloak')
    click('navalPause')
    for(let i=0;i<50&&!n(F.NAV_CAN_LEAVE);++i)check(game.navalStep(100),'Sail')
    paint()
    check(!n(F.NAV_YAW)&&n(F.NAV_CAN_LEAVE),'Powered brake and escape')
    click('nhAction')
    click('nhAccept')
    click('nhReturn')
    send(F.SELECT,0)
    fly()
    yard()
    const balance=read(F.CREDITS)
    check(part(F.PW_CONDITION)===97&&part(F.PW_REPAIR)===6,'Damage and repair offer')
    yield 'repair'
    click('rigAccept')
    check(part(F.PW_CONDITION)===100&&read(F.CREDITS)===balance-6,'Repair')
    click('shipBack')
    click('shipClose')
    click('leavePort')
    journey.checkpoint()
  }
  const trip=scenes()
  return async()=>{
    const {value:name,done}=trip.next()
    if(done)return null
    if(scene.active)hit('nhBoost'+jets)
    for(const el of document.querySelectorAll('#rigShop,#rigOffer,#rigShop button,#rigSpecs>div,#nhJets,#nhCourse,#nhJets>.nhPair,#nhJets button')){
      if(!el.offsetWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'Clipped '+name+' '+el.id+' '+el.innerText)
    }
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name}
  }
})()
void 0
