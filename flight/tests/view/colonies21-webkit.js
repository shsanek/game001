// Run with sh tests/view/webkit.sh --colonies in a private WKWebView.
window.uiTest=(()=>{
  const check=(v,m)=>{if(!v)throw Error(innerWidth+' · '+m)}
  const get=selector=>document.querySelector(selector)
  function click(selector){
    const el=get(selector)
    check(el&&!el.disabled,'Disabled '+selector)
    const r=el.getBoundingClientRect()
    check(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    el.click()
    paint()
  }
  function* scenes(){
    yield 'title'
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    for(const id of ['Couriers','Settlers','Founders']){
      click('#origin'+id)
      yield id.toLowerCase()
    }
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<1000&&read(F.DOCKED)!==0;i++){
      check(game.act(F.ADVANCE,6,0,0),'flight')
      journey.checkpoint()
      if(follow)camera.follow(...craft())
    }
    paint()
    click('#dock')
    yield 'port'
    click('#portCrew')
    const workwear=$('crewFace').style.backgroundImage
    yield 'workwear'
    click('#crewBack')
    click('#portShip')
    yield 'hull'
    click('#hullCabins')
    check($('hullCabins').getAttribute('aria-pressed')==='true','Watch room')
    yield 'cabins'
    click('#hullCabins')
    click('#hullToYard')
    click('#yardLarge')
    yield 'yard'
    click('#shipClose')
    if($('portPanel').open)click('#leavePort')
    // Earn the second outfit and a four-berth module through ordinary
    // deliveries. Use the actual cargo serial in each assignment.
    const act=(command,a=0,b=0,c=0)=>check(game.act(command,a,b,c),'cmd '+[command,a,b,c])
    act(F.PORT,1)
    for(let n=0;n<13;n++){
      if(read(F.PROVISIONS)<20&&game.readGame(F.MARKET,F.FOOD_PACK,F.CAN_BUY))act(F.BUY_CARGO,F.FOOD_PACK)
      if(n===9||n===12){
        const kind=n===9?F.HELM_8:F.SUIT_8
        const slot=n===9?F.HELMET:F.SUIT
        const index=read(F.CARGO_COUNT)
        act(F.BUY_CARGO,kind+F.SUPPLY_COUNT)
        act(F.FIT_CARGO,0,slot,game.readGame(F.CARGO,index,F.SERIAL))
        check(game.personItem(0,slot,F.KIND)===kind,'Equipment')
      }
      const offer=k=>game.readGame(F.JOB,F.JOB_DELIVERY,k)
      const id=offer(F.JOB_ID),to=offer(F.JOB_TARGET)&255
      act(F.JOB_ORDER,F.JOB_ACCEPT,id)
      act(F.PORT)
      act(F.SELECT,to)
      for(let i=0;i<100&&ship(F.UNDERWAY);i++){
        if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
        act(F.ADVANCE,3600)
      }
      check(read(F.DOCKED)===to,'Dock')
      act(F.PORT,1)
      act(F.JOB_ORDER,F.JOB_CLAIM,id)
    }
    act(F.PORT)
    update()
    paint()
    click('#dock')
    yield 'orbital'
    click('#portCrew')
    check($('crewFace').style.backgroundImage!==workwear,'Unchanged portrait')
    yield 'premium'
    click('#crewBack')
    click('#portShip')
    click('#hullCabins')
    const oldRoom=$('hullPreview').toDataURL()
    const quote=game.readGame(F.HULL,F.QUARTERS,F.MODULE_PRICE)
    const expected=read(F.CREDITS)-quote
    check(quote===1400&&expected>=0,'Quoted price')
    click('#hullInstall')
    check($('hullPreview').toDataURL()!==oldRoom,'Old room still on screen')
    check(read(F.CREDITS)===expected,'Install receipt '+read(F.CREDITS))
    check(read(F.ROSTER_LIMIT)===24&&$('hullLog').textContent.includes('Четыре'),'Residential upgrade')
    yield 'quarters'
    click('#shipClose')
    click('#leavePort')
    check(journey.saveManual(),'manual slot')
    const restored=new WebAssembly.Instance(flightModule).exports
    check(restoreCampaignBytes(restored,journey.slots.loadManual()),'Manual load')
    check(restored.readGame(F.HULL,F.QUARTERS,F.MODULE_INSTALLED)===1,'Missing upgrade')
    const mesh=core=>{
      const n=core.drawCabin(566,238)
      return new Uint8Array(core.memory.buffer,core.mesh(),n*16)
    }
    const a=mesh(game),b=mesh(restored)
    check(a.length===b.length&&a.every((x,i)=>x===b[i]),'Different room after load')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const visible=selector=>Array.from(document.querySelectorAll(selector)).filter(el=>el.clientWidth)
    for(const el of visible('#newWorld,#originPeople,#originStock,#shipHull,#shipDesk,.hullView')){
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'overflow '+el.id+' '+el.className)
    }
    const portraits=[]
    await Promise.all(visible('.originFace,.candidateFace,#crewFace').map(async el=>{
      const source=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(source,'portrait')
      const picture=new Image()
      picture.src=source[1]
      await picture.decode()
      const {x,y,width,height}=el.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }))
    return {name,portraits}
  }
})()
void 0
