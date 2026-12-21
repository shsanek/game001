// Exercise the packaged UI on the campaign, including the first repair
// after an orbital engagement. No fleet timing borrowed from the renderer.
window.uiTest=(()=>{
  const check=(v,m)=>{if(!v)throw Error(m)}
  const send=(...args)=>check(game.act(...args),'Order '+args)
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)
  const bytes=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  const p=(slot,k)=>game.readGame(F.RIG,slot,F.RIG_POWER+k)
  function click(id){
    const button=$(id)
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,id+' offscreen')
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
    check(!button.disabled&&button.contains(hit),id+' covered or disabled '+hit?.id)
    button.click()
    paint()
  }
  function fly(){
    for(let i=0;i<80&&ship(F.UNDERWAY)&&pending()<0;i++){
      if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,3600)
    }
  }
  function manual(){
    check(journey.saveManual(),'Manual write')
    const copy=new WebAssembly.Instance(flightModule).exports
    check(restoreCampaignBytes(copy,journey.slots.loadManual()),'Manual load')
    check(bytes()===new Uint8Array(copy.memory.buffer,copy.savePtr(),copy.saveSize()).join(','),'Manual changed')
  }
  function* scenes(){
    click('titleNew')
    $('worldSeed').value='6'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('originFounders')
    click('startWorld')
    click('firstPort')
    fly()
    update()
    paint()
    click('dock')
    click('portShip')
    click('hullToYard')
    yield 'overview'
    const initial=bytes(),cash=read(F.CREDITS)
    click('yardSwift')
    click('yardReview')
    check($('yardFinal').innerText.includes('ЭР-1 I')&&$('yardFinal').innerText.includes('КБ-2 I'),'No factory kit')
    yield 'exchange'
    click('yardBack')
    click('yardVesper')
    click('yardRig')
    click('rigThree')
    check($('rigSupply').innerText.includes('30,68 МВт'),'Reactor rating')
    yield 'reactor'
    click('rigReset')
    check($('rigAccept').disabled&&$('rigSupply').innerText.includes('26 МВт'),'Reset did not cancel')
    click('rigBow')
    check($('rigThree').disabled,'Oversize mount')
    click('rigEnergy')
    check($('rigSpecs').innerText.includes('12,5 МДж'),'Energy demand')
    check($('rigSpecs').innerText.includes('34 км')&&$('rigSpecs').innerText.includes('31,5 км'),'Weapon ranges')
    yield 'gun'
    click('rigRight')
    click('rigSwap')
    check(initial===bytes(),'Browsing changes the ship')
    click('rigAccept')
    check(read(F.CREDITS)===cash&&p(F.PW_GUN_LEFT,F.PW_MODEL)===F.PW_KB2,'Swap')
    click('rigDrive')
    click('rigThree')
    check($('rigSpecs').innerText.includes('118%'),'Drive gain')
    click('rigAccept')
    check(read(F.CREDITS)===cash-462,'Charge')
    click('rigCloak')
    click('rigThree')
    check($('rigAccept').disabled&&$('rigTerms').innerText.includes('Не хватает'),'No funds')
    check($('rigSpecs').innerText.includes('7,2 км'),'Cloak range')
    yield 'funds'
    click('shipBack')
    click('yardSwift')
    yield 'trade'
    click('shipClose')
    click('leavePort')
    manual()
    send(F.PORT,1)
    const job=k=>game.readGame(F.JOB,F.JOB_HUNT,k)
    const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
    send(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
    send(F.PORT)
    send(F.COURSE,...course)
    fly()
    check(engagement(F.EN_RESULT)===F.NAV_LIVE&&!game.act(F.OPEN_NAVAL),'Automatic engagement')
    check(game.readPower(0,F.PW_GUN_LEFT,F.PW_MODEL)===F.PW_KB2,'Loadout at encounter')
    for(const cmd of [[F.NAV_BOOST,F.PW_GUN_LEFT],[F.NAV_PRIORITY,F.PW_CLOAK],[F.NAV_ESCAPE],[F.NAV_CLOAK,1],[F.NAV_PAUSE]])
      check(game.navalOrder(cmd[0],cmd[1]||0,0),'Battle order '+cmd)
    for(let i=0;i<300&&game.readNaval(0,0,F.NAV_RESULT)===F.NAV_LIVE;i++)game.navalStep(1000)
    send(F.END_NAVAL,F.NAV_ESCAPED)
    send(F.SELECT,0)
    fly()
    update()
    paint()
    click('dock')
    click('portShip')
    click('hullToYard')
    check($('yardRig').innerText.includes('ремонт'),'No wear indicator')
    click('yardRig')
    click('rigLeft')
    const before=read(F.CREDITS),fee=p(F.PW_GUN_LEFT,F.PW_REPAIR)
    check(fee>0&&p(F.PW_GUN_LEFT,F.PW_CONDITION)<100,'Lost wear')
    yield 'repair'
    click('rigAccept')
    check(read(F.CREDITS)===before-fee&&p(F.PW_GUN_LEFT,F.PW_CONDITION)===100,'Wrong repair')
    click('shipBack')
    check($('rigShop').hidden,'Unexpected navigation')
    click('shipClose')
    click('portAccount')
    check($('portContent').innerText.includes('Зачёт за оснащение'),'No trade-in in ledger')
    yield 'ledger'
    click('portBack')
    click('leavePort')
    manual()
  }
  const trip=scenes()
  return async()=>{
    const {value:name,done}=trip.next()
    if(done)return null
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const el of document.querySelectorAll('#yardConfirm,#shipYard,#rigShop,#rigShop button,#rigShop>div')){
      if(!el.offsetWidth)continue
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,
        'Clipped '+name+' '+el.id+' '+[el.scrollWidth,el.clientWidth,el.scrollHeight,el.clientHeight])
    }
    return {name}
  }
})()
void 0
