// The entire world, including a pending battle, is one C++ snapshot.
// The browser only owns storage, camera, modal panels and their transient holds.
const forecast=(id,key)=>game.readGame(F.FORECAST,id,key)
function flightTime(ticks){
  if(ticks<0)return 'Вне расчёта'
  const minutes=Math.floor(ticks*1440/forecast(-1,F.DAY_TICKS))
  const days=Math.floor(minutes/1440),hours=Math.floor(minutes/60)%24
  if(days)return days+' дн.'+(hours?' '+hours+' ч':'')
  return ((hours?hours+' ч ':'')+(minutes%60||!hours?Math.max(1,minutes%60)+' мин':'')).trim()
}
function routePlan(id=-1){
  const duration=forecast(id,F.DURATION)
  if(duration<=0)return null
  const get=k=>forecast(id,k)
  const day=get(F.WORLD_DAY),hour=get(F.WORLD_HOUR),minutes=get(F.WORLD_MINUTE)
  const arrival='день '+day+', '+[hour,minutes].map(n=>String(n).padStart(2,'0')).join(':')
  const food=get(F.FOOD_USED),pay=get(F.PAYROLL),risk=get(F.ROUTE_RISK)
  const missing=food>read(F.PROVISIONS)?'еды':pay>read(F.CREDITS)?'денег':''
  const danger=['','низкий','средний','высокий'][risk]
  const bill=food+' провизии · '+pay+' кр.'+(danger?' · риск '+danger:'')
  return {time:flightTime(duration),arrival,bill,missing}
}
function routeSummary(id){
  const plan=routePlan(id)
  return plan?plan.time+' · '+plan.bill+(plan.missing?' · Не хватит '+plan.missing:''):''
}
function courseForecast(id=-1,caption=''){
  const bill=$('courseBill')
  const plan=routePlan(id)
  bill.hidden=!plan
  if(!plan)return 'За пределами прогноза'
  const shortage=plan.missing?'Не хватит '+plan.missing+' · ':''
  const stock=atlas.active?' · '+journey.reserves():''
  const cost=shortage+plan.bill+stock
  if(bill.textContent!==cost)bill.textContent=cost
  bill.classList.toggle('low',!!plan.missing)
  const moving=game.readGame(F.FLEET,-1,F.FLEET_TRACK)>=0
  return caption+(moving?'До текущей точки ≈ ':'Через ')+plan.time+' · '+plan.arrival
}
function campaignState(){
  const slots=campaignSlots(),port=$('portPanel'),setup=$('newWorld')
  const capture=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  const warning=$('voyageWarning')
  const fleet=k=>game.readGame(F.FLEET,-1,k)
  let ready=legacy,source=''
  let invalid=false,pending=false,first=true,lastSave=0,wake=false
  const restore=bytes=>!!restoreCampaignBytes(game,bytes)
  const rations=()=>forecast(-1,F.RATION_DAYS),funds=()=>forecast(-1,F.PAY_DAYS)
  const reserves=()=>'Запас на '+amountText(Math.floor(10*Math.min(rations(),funds()))/10)+' дн.'
  const rates=[1,4,12,24,48],rateButton=$('flightRate')
  const secondsPerDay=legacy?105:forecast(-1,F.DAY_TICKS)/60
  let rate=legacy?1:forecast(-1,F.CLOCK_RATE)
  function reflectRate(){
    rateButton.textContent='×'+rate
    rateButton.title='Скорость времени · '+amountText(Math.round(secondsPerDay*10/rate)/10)+' с за сутки · Сменить (Y)'
    rateButton.setAttribute('aria-label',rateButton.title)
  }
  reflectRate()
  rateButton.onclick=()=>{
    if(legacy||pending||tactical)return
    rate=rates[(rates.indexOf(rate)+1)%rates.length]
    reflectRate()
    last=undefined
  }
  function loadSnapshot(snapshot){
    if(!restore(snapshot))return false
    wake=!!ship(F.PAUSED)&&!ship(F.UNDERWAY)
    pending=read(F.SCENARIO)===F.TACTICAL
    if(pending)game.act(F.WORLD_VIEW,1,0,0)
    first=!read(F.WORLD_TICKS)&&!read(F.REVISION)&&!!ship(F.PAUSED)
    return true
  }
  function load(){
    $('crewFounders').hidden=true
    $('crewRest').hidden=true
    $('crewVoyage').textContent='Кампания'
    $('crewVoyage').title='Состав корабля в текущей кампании'
    if(slots.exists){
      if(loadSnapshot(slots.auto())){
        source='Автосохранение'
        return
      }
      invalid=true
      warning.textContent='Автосохранение не читается. Можно начать новую игру.'
    }
    if(!legacy&&slots.hasManual){
      if(loadSnapshot(slots.loadManual())){
        source='Ручное сохранение'
        if(invalid)warning.textContent='Автосохранение не читается. Доступно ручное сохранение.'
        return
      }
      warning.textContent='Сохранение не читается. Можно начать новую игру.'
    }
    game.act(F.PAUSE_FLIGHT,1,0,0)
    if(legacy&&!invalid)save()
  }
  function save(){
    // Neither the idle bootstrap world nor a preview or exercise owns the slot.
    if(!ready||menu?.active&&!menu.naval.encounter||menu?.practice||read(F.WORLD_SEED)<0||invalid)return false
    lastSave=read(F.WORLD_TICKS)
    return slots.save(capture())
  }
  function saveManual(){
    // At the title the loaded campaign can be copied before starting over.
    if((!ready&&!source)||menu?.practice||read(F.WORLD_SEED)<0||!slots.saveManual(capture()))return false
    revision=-1
    return true
  }
  function removeManual(){
    if(!slots.remove())return false
    if(!ready&&source==='Ручное сохранение')source=''
    revision=-1
    return true
  }
  function loadManual(){
    if(!manual(slots.loadManual()))return false
    if(pending&&!legacy)resume()
    return true
  }
  function checkpoint(){
    if(read(F.WORLD_TICKS)-lastSave>=300||ship(F.PAUSED))save()
  }
  function prepare(orbit){
    if(pending||!restore(orbit))return false
    game.act(F.DIALOGUE,1,0,0)
    return true
  }
  function intercept(){
    if(tactical||pending||roster.open()||!game.act(F.INTERCEPT,0,0,0))return false
    if(menu&&engagement(F.EN_RESULT)===F.NAV_LIVE){
      menu.engage()
      return true
    }
    return launch()
  }
  function land(id){
    if(tactical||pending||roster.open()||!(oreTracking()?game.act(F.MINE_ORDER,F.MINE_LAND,oreRead(F.ORE_SITE),0):game.act(F.JOB_ORDER,F.JOB_LAND,id,0)))return false
    return launch()
  }
  function launch(){
    const resuming=pending
    pending=true
    switchScene(capture(),resuming)
    return true
  }
  function resume(){
    if(tactical||!pending)return false
    return launch()
  }
  function returnToMap(){
    if(read(F.OUTCOME)){
      if(!game.act(F.RETURN_CREW,0,0,0))return false
      pending=false
      save()
      return true
    }
    return !!game.act(F.WORLD_VIEW,1,0,0)
  }
  function changeCourse(){
    if(first||wake){
      wake=false
      game.act(F.PAUSE_FLIGHT,0,0,0)
      first=false
    }
    follow=ground.active||visible(camera.project(...craft()))
    save()
    update()
    return true
  }
  function pursue(id){
    if(tactical||pending)return false
    journal(false)
    if(!game.act(F.PURSUE,id,0,0))return false
    if(!ground.active)note('')
    return changeCourse()
  }
  function investigate(id){
    journal(false)
    if(!game.act(F.INVESTIGATE,id,0,0))return
    home()
    changeCourse()
  }
  const time=()=>[read(F.WORLD_HOUR),read(F.WORLD_MINUTE)].map(n=>String(n).padStart(2,'0')).join(':')
  const trades=legacy?null:portInterface({save,dock,leave,time,launch})
  const desk=legacy?null:shipDesk({save,time,dock,trades})
  function status(){
    rateButton.hidden=legacy||pending
    $('courseBill').hidden=true
    desk?.status()
    trades?.status()
    const text='День '+read(F.WORLD_DAY)+'  ·  '+time()
    if($('worldTime').textContent!==text)$('worldTime').textContent=text
    const crew='Команда · '+read(F.ROSTER_COUNT)
    if($('crewCaption').textContent!==crew)$('crewCaption').textContent=crew
    $('firstPort').hidden=!first||pending||legacy||atlas.active
    if(!$('firstPort').hidden){
      const intro='Лететь в порт · '+names[0]+' →'
      if($('firstPort').textContent!==intro)$('firstPort').textContent=intro
    }
    $('dock').hidden=pending||read(F.DOCKED)<0||fleet(F.FLEET_PENDING)>=0
    $('ongoing').hidden=!pending
    $('pause').hidden=pending
    const paused=!!ship(F.PAUSED)
    if($('pause').getAttribute('aria-pressed')!==String(paused)){
      $('pause').setAttribute('aria-pressed',String(paused))
      $('pause').setAttribute('aria-label',paused?'Продолжить полёт':'Пауза')
    }
    $('pause').disabled=!read(F.CAN_DEPART)
    $('training').disabled=pending
  }
  function arrived(){
    if(ground.active&&follow&&!drag&&chartOrder(F.JOB_ACTION)===F.JOB_LAND)home()
    wake=true
    save()
  }
  function pauseChanged(){
    first=wake=false
    save()
  }
  function dock(tab,context){
    if(tactical||pending||roster.open()||port.open)return
    journal(false)
    if(!game.act(F.PORT,1,0,0))return
    const id=read(F.DOCKED)
    $('portName').textContent=ground.name(id)
    $('leavePort').textContent=ground.active?'В полёт →':'На орбиту →'
    $('leavePort').title=ground.active?'Карта поверхности (Esc)':'На орбиту (Esc)'
    $('portType').textContent=ground.station(id)?'ОРБИТАЛЬНАЯ СТАНЦИЯ':'ПЛАНЕТАРНЫЙ ПОРТ'
    if(legacy)$('portReport').textContent='День '+read(F.WORLD_DAY)+' · '+time()+'   /   В команде '+read(F.ROSTER_COUNT)+'   /   На складе '+read(F.CARGO_COUNT)
    routes()
    trades?.show(typeof tab==='string'?tab:'portSquare',context)
    save()
    port.showModal()
    trades?.draw()
  }
  function routes(){
    const id=read(F.DOCKED)
    const details=next=>{
      if(legacy)return ''
      const trade=typeof tradeSummary==='function'?tradeSummary(next):''
      return '<small>'+portCondition(ground.active?F.TOWN:F.TILE,next)+'</small><small>'+routeSummary(next)+'</small>'+(trade?'<small>'+trade+'</small>':'')
    }
    $('portRoutes').textContent=''
    if(ground.active)for(const site of ground.sites){
      if(site.id===id)continue
      const button=document.createElement('button')
      button.innerHTML='<span>'+site.name+details(site.id)+'</span><small>'+(site.id?'Поселение':'Главный порт')+' · '+Math.round(ground.distance(ground.position(),site.p))+' →</small>'
      button.disabled=!read(F.CAN_DEPART)
      button.onclick=()=>{leave();choose(site.id);home()}
      $('portRoutes').append(button)
    }
    else for(let i=0;i<read(F.LANES);i++){
      const a=game.readGame(F.LANE,i,F.PORT_A),b=game.readGame(F.LANE,i,F.PORT_B)
      if(id!==a&&id!==b)continue
      const next=id===a?b:a
      const button=document.createElement('button')
      button.innerHTML='<span>'+names[next]+details(next)+'</span><small>'+
        (game.readGame(F.LANE,i,F.MAIN_ROAD)?'Магистраль':'Местный')+' &nbsp; →</small>'
      button.disabled=!read(F.CAN_DEPART)
      button.onclick=()=>{
        leave()
        choose(next)
        if(ship(F.PAUSED))pause()
        home()
      }
      $('portRoutes').append(button)
    }
  }
  function leave(){
    port.close()
    game.act(F.PORT,0,0,0)
    last=undefined
  }
  $('firstPort').onclick=()=>choose(0)
  $('dock').onclick=dock
  $('leavePort').onclick=leave
  port.oncancel=e=>{e.preventDefault();if(trades)trades.back();else leave()}
  $('portCrew').onclick=()=>{
    if(trades)return trades.crew()
    leave()
    roster.show(F.VOYAGE,{port:'portOrders',equipment:true})
  }

  function reset(){
    invalid=false
    revision=-1;steps=0;last=undefined;hover=-1;spin=0;drag=null
    wake=!!ship(F.PAUSED)&&!ship(F.UNDERWAY)
    atlas.reset()
    journal(false)
    home()
    update()
    save()
  }
  function continueGame(){
    if(!source)return false
    ready=true
    invalid=false
    lastSave=read(F.WORLD_TICKS)
    source='Текущий рейс'
    return true
  }
  function manual(data){
    if(!loadSnapshot(data))return false
    ready=true
    source='Текущий рейс'
    reset()
    return true
  }
  $('rollSeed').onclick=()=>$('worldSeed').value=String(randomWorld())
  function newGame(){
    if(menu)return menu.show(true)
    journal(false)
    if(pending)return
    game.act(F.DIALOGUE,1,0,0)
    $('worldSeed').value=String(read(F.WORLD_SEED))
    setup.showModal()
  }
  function dismiss(){
    setup.close()
    game.act(F.DIALOGUE,+atlas.planning,0,0)
    last=undefined
  }
  setup.oncancel=e=>{e.preventDefault();dismiss()}
  $('keepWorld').onclick=dismiss
  $('startWorld').onclick=()=>{
    const seed=Number($('worldSeed').value)
    if(!$('worldSeed').value||!Number.isInteger(seed)||seed<0||seed>0xffffffff)return $('worldSeed').reportValidity()
    dismiss()
    game.start(seed,campaignMode)
    game.act(F.PAUSE_FLIGHT,1,0,0)
    first=true
    reset()
  }
  $('ongoing').onclick=resume
  addEventListener('pagehide',save)
  document.addEventListener?.('visibilitychange',()=>{
    last=undefined
    if(document.hidden)save()
  })
  return {get rate(){return rate},reserves,rations,funds,routes,load,prepare,save,slots,saveManual,removeManual,loadManual,resume,continueGame,get source(){return source},get ready(){return ready},get replacing(){return slots.exists||ready},intercept,land,returnToMap,pursue,investigate,status,dock,
    checkpoint,changeCourse,pauseChanged,arrived,newGame,manual,open:()=>port.open||setup.open||!!$('shipAccount').open||!!$('shipDesk').open,
    pending:()=>pending,first:()=>first,exists:()=>true,launch}
}
