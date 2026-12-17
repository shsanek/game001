// Use tests/view/webkit.sh --watch, --nest or --flagship in an ephemeral WebKit view.
window.uiTest=(()=>{
  const trip=window.expedition||'watch'
  const wild=trip==='nest',fleet=trip==='flagship'?9:7
  const get=(id,key)=>game.readGame(F.FLEET,id,key)
  function check(condition,description){
    if(!condition)throw Error(description)
  }
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'Missing or disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click()
    paint()
  }
  function advance(){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,3600,0,0),'Stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=trip==='watch'?'1':'4'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originSettlers')
    click('#startWorld')
    if(wild){
      click('#firstPort')
      while(ship(F.UNDERWAY))advance()
      click('#descend')
    }else click('#overview')
    click('#journal')
    const row='#records [data-band="'+fleet+'"]'
    check(document.querySelector(row)?.innerText.includes('опыта'),'Missing forecast')
    yield 'beacons'
    click(row)
    for(let i=0;i<40&&get(-1,F.FLEET_PENDING)<0;i++){
      if(!wild&&get(fleet,F.FLEET_VISIBLE)===1&&get(-1,F.FLEET_TRACK)!==fleet){
        yield 'contact'
        click('#pirateTrack')
      }
      advance()
    }
    check(get(-1,F.FLEET_PENDING)===fleet,'Wrong contact')
    check($('boardingNotice').open,'Encounter dialog')
    yield 'boarding'
    click('#boardingStart')
    tactical.skipEntry()
    for(let i=0;i<165&&(read(F.AUTOMATIC)||read(F.ROUND)<4);i++){
      check(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0),'Advance turn '+i)
    }
    tactical.update()
    const target=wild?20:13
    check(game.readGame(F.UNIT,target,F.CELL)>=0,'Missing foe')
    tactical.focus(target)
    yield 'formation'
    click('#intel')
    check($('statusPanel').innerText.includes('Поведение'),'Missing role '+$('statusPanel').innerText)
    check($('statusPanel').innerText.includes(wild?'Светоч':'В сумке'),'Missing skills')
    yield 'profile'
    tactical.hideStatus()
    check(journey.saveManual(),'manual slot')
    tactical.update()
    paint()
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    const portraits=[]
    for(const face of document.querySelectorAll('[style*="data:image/png"]')){
      const {x,y,width,height}=face.getBoundingClientRect()
      if(!width||!height||x<0||y<0||x+width>innerWidth||y+height>innerHeight)continue
      const src=face.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(src,'Portrait source')
      const image=new Image()
      image.src=src[1]
      await image.decode()
      if(face.classList.contains('statusFace'))portraits.push([x,y,width,height])
    }
    if(name==='profile')check(portraits.length===2,'Two visible portraits')
    return {name:trip+'-'+name,portraits}
  }
})()
void 0
