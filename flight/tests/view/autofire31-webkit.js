// Loaded into a fresh off-screen page after each WebKit reload.
// Target selection and weapons use actual HUD buttons and key handlers.
window.auto31=(amount,phase)=>{
  const n=(key,g=0,s=0)=>game.readNaval(s,g,key)
  const p=(key,id=0)=>game.readPower(0,id,key)
  const scene=menu.naval
  const check=(v,text)=>{if(!v)throw Error([amount,phase,text].join(' / '))}
  const groups=[0,1,2,3]
  const shots=()=>groups.reduce((v,g)=>v+n(F.NAV_SHOTS,g),0)
  const auto=()=>n(F.NAV_AUTO_ENABLED)
  const expected=[null,[[0,1]],[[0,1],[3,2]],[[1,3],[3,2]]][amount]
  function hit(id){
    const b=$(id),r=b.getBoundingClientRect()
    check(r.width&&r.height&&r.left>=0&&r.right<=W&&r.top>=0&&r.bottom<=H,id+' outside')
    check(!b.disabled&&b.contains(document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)),id+' covered')
    return b
  }
  function click(id){
    if(!scene.active)$(id).scrollIntoView({block:'nearest'})
    hit(id).click()
    if(scene.active)scene.draw()
  }
  function toggle(code='KeyZ'){
    dispatchEvent(new KeyboardEvent('keydown',{code,key:code==='KeyZ'?'я':'',shiftKey:code.startsWith('Digit'),bubbles:true,cancelable:true}))
    scene.draw()
  }
  function step(ms){
    for(let t=0;t<ms;t+=1000)check(game.navalStep(Math.min(ms-t,1000)),'clock')
    scene.draw()
  }
  function inspect(){
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const button of ['nhAuto','nhAction','nhFire','navalPause'])hit(button)
    for(const el of document.querySelectorAll('#nhGuns,#nhGuns button,#nhForecast,#nhWait,#nhSignal')){
      if(!el.offsetWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,el.id+' clipped '+el.innerText)
    }
    check($('nhAuto').getAttribute('aria-pressed')===String(!!auto()),'armed state')
    for(const g of groups){
      const sw=hit('nhArm'+g),target=n(F.NAV_AIM_TARGET,g)
      check(sw.getAttribute('aria-pressed')===String(!!n(F.NAV_ARMED,g)),'armed bank '+g)
      check(sw.dataset.target===(target>0?String(target):''),'aim display '+g)
    }
    check(!$('error').textContent,$('error').textContent)
    return JSON.stringify([n(F.NAV_OPPONENTS),n(F.NAV_SELECTED),n(F.NAV_ELAPSED_MS),
      n(F.NAV_PAUSED),auto(),p(F.PW_CHARGE,F.PW_CAPACITOR),p(F.PW_HIDDEN),n(F.NAV_THROTTLE_SET),
      ...groups.flatMap(g=>[n(F.NAV_ARMED,g),n(F.NAV_AIM_TARGET,g),n(F.NAV_SHOTS,g),n(F.NAV_SHOT_TARGET,g),n(F.NAV_SHOT_AGE,g),
      n(F.NAV_TO_X,g),n(F.NAV_TO_Z,g),p(F.PW_RELOAD,g),n(F.NAV_HITS,g),n(F.NAV_HIT_TARGET,g)]),
      ...groups.slice(0,amount+1).flatMap(i=>[n(F.NAV_X,0,i),n(F.NAV_Z,0,i),n(F.NAV_HEADING,0,i)])])
  }
  if(phase==='begin'){
    if(amount===1){
      click('titleNew')
      click('startWorld')
      check(journey.saveManual(),'manual save')
      menu.show()
    }
    click('titleNaval')
    if(amount>1)click('nhSize'+amount)
    check(n(F.NAV_OPPONENTS)===amount&&n(F.NAV_PAUSED)&&auto()&&groups.every(g=>n(F.NAV_ARMED,g)),'default')
    check($('nhFireOrder').textContent==='Прекратить огонь','stop order')
    click('nhFire')
    check(n(F.NAV_RESERVED),'reservation')
    click('nhAuto')
    check(!auto()&&!n(F.NAV_RESERVED),'cancel all')
    if(amount===3){
      click('nhArm0')
      click('nhBoost3')
      check(!n(F.NAV_ARMED,0)&&p(F.PW_CHARGE,F.PW_CAPACITOR)===43,'prepare broadsides')
    }
    if(amount>1)click('nhTarget'+amount)
    click('nhStop')
    click('navalPause')
    step(100)
    check(!shots(),'premature shot')
    toggle()
    step(137)
    check(shots()===expected.length&&n(F.NAV_SELECTED)===amount,'automatic launch')
    for(const [bank,id] of expected){
      check(n(F.NAV_SHOT_TARGET,bank)===id&&n(F.NAV_SALVO_FLYING,bank)&&n(F.NAV_SHOT_AGE,bank)===.12,'simultaneous bank '+bank)
      const detail=$('nhKind'+bank).textContent
      check(detail.includes('−')&&(amount===1||detail.replace(/\s/g,'').includes('→'+id)),'target and energy '+bank)
    }
    if(amount===3)check(!n(F.NAV_ARMED,0)&&p(F.PW_CHARGE,F.PW_CAPACITOR)===2,'both banks paid')
    if(amount!==3)toggle()
    click('navalPause')
    return inspect()
  }
  if(phase==='load'){
    check($('titleNaval').innerText.includes('Продолжить учения'),'resume entry '+$('titleNaval').innerText)
    click('titleNaval')
    check(n(F.NAV_PAUSED)&&n(F.NAV_SELECTED)===amount&&shots()===expected.length,'reload')
    if(amount===3)click('navalWide')
    return inspect()
  }
  if(phase==='continue'){
    if(auto())click('nhAuto')
    click('navalPause')
    step(3000)
    check(shots()===expected.length,'persist hold')
    if(amount>1)click('nhTarget1')
    if(amount===3){
      check(!n(F.NAV_ARMED,0)&&n(F.NAV_HIT_TARGET,1)===3&&n(F.NAV_HIT_TARGET,3)===2,'both impacts')
      toggle('Digit2') // Shift+2 enables the bow without resuming fire.
      check(n(F.NAV_ARMED,0)&&!auto(),'independent keyboard order')
    }
    for(const g of [1,2,3])click('nhArm'+g)
    click('nhAuto')
    step(40)
    check(shots()===expected.length+1&&n(F.NAV_SHOT_TARGET)===1&&n(F.NAV_SHOT_AGE)===.04,'resume bow only')
    click('navalPause')
    const result=inspect()
    click('navalExit')
    check(!scene.active&&!$('titleNaval').innerText.includes('Продолжить учения'),'exit resets drill')
    return result
  }
  if(phase==='triple'){
    click('titleNaval')
    click('nhSize3')
    click('nhHelp')
    $('nhVessel').value=F.NAV_NEEDLE
    click('nhRestart')
    click('navalWide')
    toggle()
    click('nhBoost3')
    click('navalPause')
    step(800)
    check(!shots(),'waiting for capacitor')
    toggle()
    step(160)
    click('navalPause')
    check(shots()===3&&n(F.NAV_SELECTED)===1,'three separate contacts')
    for(const [g,id] of [[0,1],[1,3],[3,2]]){
      check(n(F.NAV_SHOT_TARGET,g)===id&&n(F.NAV_SHOT_AGE,g)===.16&&n(F.NAV_SALVO_FLYING,g),'triple shot '+g)
    }
    return inspect()
  }
  if(phase==='cloak'){
    if(scene.active)click('navalExit')
    click('titleNaval')
    click('nhSize3')
    click('nhFirst5')
    click('nhCloak')
    click('navalPause')
    step(4000)
    check(p(F.PW_HIDDEN)&&n(F.NAV_CAN_LEAVE)&&auto()&&!shots(),'cloak')
    check($('nhFireMode').textContent.includes('Скрыты'),'hidden status')
    click('navalPause')
    return inspect()
  }
  if(phase==='energy'){
    click('navalExit')
    click('titleNaval')
    const feed=hit('nhFeed3')
    feed.value=0
    feed.dispatchEvent(new Event('input',{bubbles:true}))
    click('nhStop')
    click('navalPause')
    step(14000)
    click('navalPause')
    check(shots()===6&&p(F.PW_CHARGE,F.PW_CAPACITOR)===0,'reserve')
    check($('nhReady3').textContent.includes('Мало заряда'),'blocked reason')
    return inspect()
  }
  if(phase==='done'){
    click('navalExit')
    click('titleContinue')
    check(journey.ready&&journey.slots.hasManual&&!scene.active,'campaign unaffected')
  }
  return 'OK'
}
void 0
