window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  function visible(el){
    const r=el.getBoundingClientRect()
    check(r.width&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,'clipped '+el.outerHTML.slice(0,125))
    return r
  }
  function click(selector){
    const el=document.querySelector(selector)
    check(el&&!el.disabled,'Disabled '+selector)
    const r=visible(el)
    check(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    el.click()
    paint()
  }
  function flight(){
    for(let i=0;i<50&&(ship(F.UNDERWAY)||read(F.DESTINATION)>=0);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      check(game.act(F.ADVANCE,3600,0,0),'Flight')
      journey.checkpoint()
    }
    home()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    for(const id of ['Founders','Settlers','Couriers']){
      click('#origin'+id)
      check($('armistice').innerText.includes('Ирт')&&$('newWorld').scrollHeight<=$('newWorld').clientHeight+1,'Scenario')
      yield id.toLowerCase()
    }
    click('#startWorld')
    for(const [system,state,name] of [[0,0,'intact'],[3,1,'repair'],[1,2,'frontier'],[4,3,'desolate']]){
      if(system){
        click('#atlas')
        check(document.querySelectorAll('#stars [data-war]').length===7,'stellar states')
        const navbar=document.querySelector('.utility').getBoundingClientRect()
        for(const label of document.querySelectorAll('#stars small,#stars em')){
          const box=visible(label)
          check(box.right<navbar.left||box.top>navbar.bottom,'Stellar navigation overlap')
        }
        click('#stars button:nth-child('+(system+1)+')')
        const amount=game.readGame(F.SYSTEM,system,F.WAR_DAMAGE)
        check($('course').innerText.includes(amount+'%'),'transfer preview')
        if(system===4)yield 'atlas'
        click('#transfer')
        flight()
        check(read(F.SYSTEM_ID)===system,'Transfer')
        choose(0)
      }else click('#firstPort')
      flight()
      check(read(F.DOCKED)===0&&read(F.PROVISIONS)>0,'Ship stores')
      if(system===4){
        const p=ports[0]
        const [u,v]=camera.project(p.x,p.z)
        canvas.dispatchEvent(new PointerEvent('pointermove',{clientX:u,clientY:v,pointerType:'mouse'}))
        yield '_hover'
        yield 'orbit'
        check(!$('probe').hidden&&$('probe').innerText.includes('94%'),'orbital report')
      }
      click('#dock')
      const condition=document.querySelector('.portCondition')
      visible(condition)
      check(Number(condition.dataset.war)===state,'Quay state')
      const damage=game.readGame(F.TILE,0,F.WAR_DAMAGE)
      check(!state||condition.innerText.includes(damage+'%'),'Port damage')
      yield name
      if(system===4){
        click('#portCourses')
        check($('portRoutes').innerText.includes('ущерб'),'route conditions')
        yield 'connections'
        click('#portBack')
      }
      click('#leavePort')
      if(system===1){
        choose(2)
        flight()
        check(read(F.DOCKED)===2&&game.readGame(F.TILE,2,F.WAR_DISTRICTS)===0,'Orbital station')
        click('#dock')
        check(document.querySelector('.portCondition').innerText.includes('55%'),'Granite station')
        yield 'station'
        click('#leavePort')
      }
    }
    click('#descend')
    check(read(F.GROUND_PLANET)===0,'on surface')
    for(const el of document.querySelectorAll('#towns button,#groundCompass button')){
      if(!el.hidden)check(el.title.includes('ущерб'),'missing local caption')
    }
    yield 'globe'
    click('#dock')
    check(document.querySelector('.portCondition').innerText.includes('94%'),'same capital')
    click('#leavePort')
    choose(1)
    flight()
    check(read(F.DOCKED)===1&&read(F.PROVISIONS)>0,'Local flight')
    click('#dock')
    check(document.querySelector('.portCondition').innerText.includes('96%'),'Local settlement')
    yield 'town'
    click('#leavePort')
    check(journey.save()&&journey.saveManual(),'both slots')
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    if(name==='orbit')await new Promise(resolve=>setTimeout(resolve,240))
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const portraits=[]
    if($('newWorld').open)for(const el of document.querySelectorAll('.originFace')){
      const img=new Image()
      img.src=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)[1]
      await img.decode()
      const {x,y,width,height}=visible(el)
      portraits.push([x,y,width,height])
    }
    return {name,portraits}
  }
})()
void 0
