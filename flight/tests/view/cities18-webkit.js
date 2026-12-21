// Load as "cities18-webkit" in the isolated WKWebView test driver.
window.uiTest=(()=>{
  function check(condition,message){if(!condition)throw Error(innerWidth+' · '+message)}
  function visible(id){
    const el=$(id),r=el.getBoundingClientRect()
    check(r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,'clipped '+id)
    check(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered '+id)
    return el
  }
  function click(id){
    $(id).scrollIntoView({block:"nearest"})
    const el=visible(id)
    check(!el.disabled,'Disabled '+id)
    el.click()
    paint()
  }
  const ids=['portOrders','portHire','portMarket','portRest','portShip']
  function checkFronts(name){
    const scene=$('portView')
    const r=scene.getBoundingClientRect()
    check(game.drawPort(scene.width,scene.height)>0,'Empty port')
    const data=new Float32Array(game.memory.buffer,game.worldView(),48).slice()
    const mark=id=>$(id).getBoundingClientRect()
    const signs=ids.map(mark)
    for(let i=0;i<ids.length;i++){
      const rect=signs[i]
      for(const b of signs.slice(0,i))
        check(rect.right<=b.left||rect.left>=b.right||rect.bottom<=b.top||rect.top>=b.bottom,'signs overlap '+name)
      // Sample projected points on a facade, not its sign. The middle of
      // the roof can be open or hidden by a stepped neighbouring lot.
      const id=ids[i],u=.5+data[16+i*4]/(2*data[0])
      const v=.5-data[5]*.5+data[17+i*4]*data[7]/(2*data[1])
      const target=i===0?.178:i===4?.071:i===3?.089:.119
      let hit=false
      for(const dx of [0,.038,-.038]){
        for(const dy of [0,.024,-.024,.049,-.049]){
          const clientX=r.left+r.width*(u+dx),clientY=r.top+r.height*(v-target*data[11]+dy)
          if(document.elementFromPoint(clientX,clientY)!==scene)continue
          const args={clientX,clientY,pointerType:'mouse',bubbles:true}
          scene.dispatchEvent(new PointerEvent('pointermove',args))
          if(!$(id).classList.contains('pointed'))continue
          if(name==='glass'||name==='forge'||name==='station'){
            scene.dispatchEvent(new MouseEvent('click',args))
            if(id==='portShip'){
              check($('shipDesk').open,'ship click')
              click($('shipClose').clientWidth?'shipClose':'shipBack')
            }else{
              check($(id).getAttribute('aria-pressed')==='true','wrong service '+id)
              click('portBack')
            }
          }
          hit=true
          break
        }
        if(hit)break
      }
      check(hit,'no facade '+name+' '+id)
      scene.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}))
    }
    return data
  }
  function travel(id){
    check(game.act(F.SELECT,id,0,0),'course '+id)
    journey.changeCourse()
    for(let i=0;i<100&&read(F.DOCKED)!==id;i++){
      if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
        if(read(F.GROUND_PLANET)>=0)check(game.act(F.AVOID),'avoid')
        else{
          dock31(game,F)
          check(game.voyageAuto()&&read(F.OUTCOME)===F.VICTORY,'boarding')
          check(game.act(F.RETURN_CREW),'return')
        }
        continue
      }
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,1800,0,0),'travel')
    }
    check(read(F.DOCKED)===id,'docked '+id)
    journey.checkpoint()
    home()
    paint()
  }
  const routes=[
    [42,0,'glass'],[42,1,'forge'],[42,2,'station'],[42,0,'outpost',1],
    [1,0,'farm'],[4,0,'seed'],[108,3,'quarry'],[12,8,'mill'],
    [42,5,'forest'],[42,4,'brine'],[42,7,'mine'],[42,6,'dock']
  ]
  function* scenes(){
    for(const [seed,id,name,town] of routes){
      if(!$('titleScreen').open)menu.show()
      click('titleNew')
      $('worldSeed').value=String(seed)
      $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
      click('originFounders');click('startWorld')
      travel(id)
      if(!ground.station(id)){
        click('descend')
        if(town)travel(town)
        home();ground.track(3);camera.scale(1.56);ground.track(3);paint()
      }
      yield 'map-'+name
      click('dock')
      for(const id of ['portOrders','portHire','portMarket','portRest','portShip','leavePort','portReport','portCrew','portCourses'])visible(id)
      yield name
      const data=checkFronts(name)
      if(name==='glass'){
        const id=read(F.DOCKED),made=tradeQuote(id,F.PRODUCES)
        const stock=tradeQuote(id,F.STOCK,made)
        const before=$('portView').toDataURL()
        check(stock===data[40],'local lots')
        check(game.act(F.BUY_CARGO,64+made,tradeQuote(id,F.BUY_PRICE,made),stock),'buy lot')
        paint()
        check(stock-1===tradeQuote(id,F.STOCK,made),'remaining lots')
        check(before!==$('portView').toDataURL(),'stale panorama')
      }
      click('leavePort')
    }
    check(journey.saveManual(),'manual slot')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name,portraits:[]}
  }
})()
void 0
