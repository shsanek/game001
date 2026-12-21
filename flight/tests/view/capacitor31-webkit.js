// The packaged HUD and real Wasm, with deterministic ticks between frames.
window.uiTest=(()=>{
  const scene=menu.naval,cap=F.PW_CAPACITOR
  const p=(key,id=0)=>game.readPower(0,id,key),n=key=>game.readNaval(0,0,key)
  const check=(ok,message)=>{if(!ok)throw Error(message)}
  function hit(id){
    const button=$(id),r=button.getBoundingClientRect()
    check(r.width&&r.height&&r.x>=0&&r.right<=W&&r.y>=0&&r.bottom<=H,id+' bounds')
    check(!button.disabled&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),id+' covered')
    return button
  }
  function click(id){
    if(!scene.active)$(id).scrollIntoView({block:'nearest'})
    hit(id).click()
    if(scene.active)scene.draw()
  }
  function step(ms){
    check(game.navalStep(ms),'Clock')
    scene.draw()
  }
  function inspect(){
    check(!$('nhSheet').open,'Power sheet')
    for(const id of ['nhRefill','nhCloak','nhBoost0','nhFeed3','nhFire','navalPause'])hit(id)
    for(const el of $('nhDeck').querySelectorAll('#nhSupply, .nhPair, button')){
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,el.id+' clipped '+el.textContent)
    }
    check(document.elementFromPoint(W*.5,H*.42)===$('navalLook'),'Scene blocked')
  }
  function off(){
    const feed=hit('nhFeed3')
    feed.value='0'
    feed.dispatchEvent(new Event('input',{bubbles:true}))
    scene.draw()
    check(p(F.PW_DISTRIBUTION,cap)===0,'No zero allocation')
  }
  function* tour(){
    click('titleNew')
    click('startWorld')
    check(journey.saveManual(),'Manual slot')
    menu.show()
    click('titleNaval')
    check(n(F.NAV_PAUSED)&&$('nhFire').textContent.includes('26,7 МВт'),'Shot price')
    check($('nhBoost0').title.includes('26,7 МВт')&&$('nhPeak').textContent.includes('+110 МВт'),'Boost price')
    off()
    click('nhBoost0')
    click('nhFire')
    check(n(F.NAV_RESERVED)===8&&p(F.PW_CHARGE_TIME)<0,'Queue')
    check($('nhFree').innerText.includes('32')&&$('nhFree').innerText.includes('8 МДж'),'Available after queue')
    check($('nhRefill').title.includes('+11 МВт'),'Projected transfer')
    click('nhRefill')
    inspect()
    check(p(F.PW_CHARGING)&&n(F.NAV_PAUSED)&&!p(F.PW_INPUT,cap),'Paused refill')
    check($('nhPeak').innerText.includes('56,7')&&$('nhFull').innerText.includes('1,9 с'),'Forecast after queue')
    step(1000)
    check(!n(F.NAV_SECONDS)&&p(F.PW_CHARGE,cap)===40,'Energy on pause')
    yield 'queue'
    click('navalPause')
    step(300)
    check(!n(F.NAV_PAUSED)&&!p(F.PW_INPUT,cap)&&p(F.PW_USABLE_PEAK)<110,'Recovery')
    step(140)
    check(p(F.PW_INPUT,cap)===11,'Manual charge')
    click('nhRefill')
    check(!n(F.NAV_PAUSED)&&!p(F.PW_INPUT,cap)&&!p(F.PW_CHARGING),'Live cancel')
    click('nhRefill')
    step(100)
    check(!p(F.PW_PEAK_TIME)&&p(F.PW_CHARGE,cap)<48,'Full peak before full charge')
    step(1000)
    step(360)
    check(!p(F.PW_CHARGING)&&p(F.PW_CHARGE,cap)===48&&$('nhFeed3').value==='0','Restore automatic')
    check(scene.start(31,F.NAV_VESPER,F.NAV_MANTLE),'Drill')
    off()
    click('nhFirst5')
    click('nhCloak')
    click('nhBoost0')
    click('navalPause')
    step(460)
    const battery=p(F.PW_CHARGE,F.PW_BATTERY),motor=p(F.PW_INPUT,F.PW_DRIVE)
    click('nhRefill')
    check(!n(F.NAV_PAUSED)&&p(F.PW_CHARGING)&&p(F.PW_INPUT,cap)===11,'Live priority')
    check($('nhSignal').innerText.includes('Маршевый привод −')&&$('nhSignal').innerText.includes('батареи'),'Visible price '+$('nhSignal').innerText)
    step(100)
    check(p(F.PW_INPUT,F.PW_DRIVE)<motor&&p(F.PW_CHARGE,F.PW_BATTERY)<battery,'No cost')
    check(p(F.PW_HIDDEN)&&p(F.PW_INPUT,F.PW_CLOAK)===24,'Lost reserved cloak')
    inspect()
    yield 'priority'
    click('navalPause')
    click('nhRefill')
    check(!p(F.PW_CHARGING)&&p(F.PW_CHARGE_TIME)===-1,'No supply')
    check($('nhFull').textContent==='Подача 0%','No reason shown')
    inspect()
    yield 'blocked'
    click('navalExit')
    click('titleContinue')
  }
  const run=tour()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name}
  }
})()
void 0
