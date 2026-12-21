// All numbers in the warning, tactical strip and report are read-only
// projections. Only the return to the campaign changes the actual ship.
const hullStatus=(key,id=-1)=>game.readGame(F.HULL,id,key)
const defendingDeck=()=>hullStatus(F.HULL_DEFENDING)===1
function hullRisk(){
  const hp=hullStatus(F.HULL_HP),left=hullStatus(F.HULL_SURRENDER)
  return 'Наш борт · корпус '+hp+'/100. '+(left?
    'При отступлении или поражении останется '+left+'/100.':
    'Отступление или поражение уничтожит корабль и завершит рейс.')
}
function hullRiskDetail(){
  const fitted=[F.QUARTERS,F.INFIRMARY].filter(id=>hullStatus(F.MODULE_INSTALLED,id)&&!hullStatus(F.MODULE_BROKEN,id))
  return 'При победе потеряем до 20 прочности, корабль уцелеет.'+
    (fitted.length?' С 3-го раунда пострадает '+(fitted[0]===F.QUARTERS?'жилой блок':'лазарет')+
      (fitted.length>1?', с 5-го и лазарет':'')+'. При сдаче палубы выйдут из строя все модули.':'')
}
function hullEffects(){
  const effects=hullStatus(F.HULL_AFTER)<100?['Ремонт вещей в пути +'+hullStatus(F.HULL_SERVICE)+'/ч вместо +3']:[]
  if(hullStatus(F.MODULE_BROKEN,F.QUARTERS))effects.push('В жилом блоке за сутки портится по пайку на человека')
  if(hullStatus(F.MODULE_BROKEN,F.INFIRMARY))effects.push('Лазарет без ускоренного лечения')
  if(rigTotal(F.RIG_BILL)>0)effects.push('Ремонт систем и орудий · '+rigTotal(F.RIG_BILL)+' кр.')
  return effects.join('. ')+'.'
}
function renderHullWarning(site){
  const line=$('boardingHull'),own=site===F.DECK&&defendingDeck()
  line.hidden=!own
  line.classList.toggle('critical',own&&!hullStatus(F.HULL_SURRENDER))
  if(own){
    $('boardingTitle').textContent='Оборона · '+shipNames[hullStatus(F.HULL_ID)]
    line.innerHTML='<b>'+hullRisk()+'</b>'+hullRiskDetail()
  }
}
function deckReadout(){
  const line=$('deckState')
  line.hidden=!defendingDeck()||!!read(F.OUTCOME)
  if(line.hidden)return
  const risk=hullStatus(F.HULL_SURRENDER),hp=hullStatus(F.HULL_HP)
  line.classList.toggle('critical',!risk)
  $('deckIntegrity').textContent='Корпус '+hp+'/100'
  $('deckForecast').textContent='Победа · '+hullStatus(F.HULL_AFTER)+'/100'
  $('deckFailure').textContent='Отход или поражение · '+(risk?risk+'/100':'потеря корабля')
}
function hullReport(){
  const block=$('reportHull')
  block.hidden=!defendingDeck()
  if(block.hidden)return
  const after=hullStatus(F.HULL_AFTER)
  block.innerHTML='<b>Корпус '+hullStatus(F.HULL_HP)+' → '+after+'/100</b>'+
    (after?' <strong>Ремонт на верфи · '+hullStatus(F.HULL_BILL)+' кр.</strong><div>'+hullEffects()+
      ' В порту можно починить корабль по частям или сменить корпус.</div>':
      ' Палуба потеряна. Рейс окончен. Можно начать новый рейс или загрузить прежнее ручное сохранение.')
}

// Display exactly the offer that an installation would consume. Keep its
// amount until the player accepts, even if the campaign changes underneath.
function hullPanel({save,dock,ward,hire}){
  const cabins=$('hullCabins')
  const registry=[
    'Списан после ледовых рейсов. Крыло укоротили, мотор взяли с буксира.',
    'Бывший почтовик. Крышу залатали дверцей от почтового ящика.',
    'Здесь летали семьи шахтёров. На переборке отмечали рост детей.'
  ]
  const watch=[
    'Одеяла сшили из старых чехлов. Росток у окна поливаем по очереди.',
    'Старые сумки почтальонов повесили у коек. В них теперь бельё.',
    'За стол садимся по двое. Кружки передаём следующей смене.'
  ]
  function log(){
    const room=cabins.getAttribute('aria-pressed')==='true'
    const model=current(F.HULL_ID)
    const expanded=get(F.QUARTERS,F.MODULE_INSTALLED)
    const damage=current(F.HULL_BILL)
    $('hullYardLink').textContent=damage?'Ремонт · '+damage+' кр. ↗':'На верфь ↗'
    text('hullLog',damage&&!room?hullEffects():room&&get(F.QUARTERS,F.MODULE_BROKEN)?
      'Койки целы. Пока не починим охлаждение, теряем по пайку на человека в сутки.':room?(expanded?'Четыре новые койки. У каждой свой свет. Росток оставили у окна.':watch[model]):registry[model])
    cabins.textContent=room?'Снаружи':'Каюты'
    cabins.title=room?'Осмотреть корабль снаружи':'Осмотреть каюты'
  }
  cabins.onclick=()=>{
    cabins.setAttribute('aria-pressed',String(cabins.getAttribute('aria-pressed')!=='true'))
    log()
  }
  const modules=['Жилой блок','Лазарет']
  const choices=[$('hullQuarters'),$('hullInfirmary')]
  const states=['hullQuarterState','hullWardState']
  const get=(id,key)=>game.readGame(F.HULL,id,key)
  const current=key=>get(-1,key)
  const care=key=>game.readGame(F.WARD,-1,key)
  const text=(id,value)=>$(id).textContent=value
  const credits=n=>n+' кр.'
  const places=n=>n+(n%10===4?' места':' мест')
  let selected=F.QUARTERS,offer
  function select(id){selected=id}
  function quote(){
    return [selected,current(F.HULL_ID),get(selected,F.MODULE_PRICE),get(selected,F.MODULE_BALANCE),
      get(selected,F.MODULE_CAPACITY),get(selected,F.MODULE_BLOCK),read(F.ROSTER_COUNT)].join('/')
  }
  function render(receipt=''){
    log()
    const n=read(F.ROSTER_COUNT),room=read(F.ROSTER_LIMIT),line=read(F.CREW_COUNT)
    const limit=read(F.BATTLE_LIMIT),cash=read(F.CREDITS),free=current(F.HULL_FREE)
    const port=!!read(F.PORT_OPEN),arrival=read(F.DOCKED)>=0
    const contact=game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
    const base=current(F.HULL_BASE),added=get(F.QUARTERS,F.MODULE_SEATS)
    const spent=current(F.HULL_SPENT)
    $('hullCash').innerHTML=spent?portSymbol('coin')+'Вложено · '+credits(spent):''
    text('hullCount','Экипаж · '+n+' / '+room)
    text('hullFree','Свободно · '+free)
    text('hullLine','В строю · '+line+' / '+limit)
    text('hullReserve','Резерв · '+(n-line)+' / '+(room-limit))
    $('hullGauge').innerHTML=Array.from({length:room},(_,i)=>
      '<i class="'+(i<line?'line':i<n?'reserve':'vacant')+(i===limit?' split':'')+'"></i>').join('')
    let installed=0
    choices.forEach((button,i)=>{
      const fitted=get(i,F.MODULE_INSTALLED)
      button.tabIndex=i===selected?0:-1
      button.classList.toggle('installed',!!fitted)
      button.setAttribute('aria-pressed',String(i===selected))
      const broken=get(i,F.MODULE_BROKEN)
      button.classList.toggle('damaged',!!broken)
      text(states[i],broken?'Повреждён':fitted?'✓ Установлен':credits(get(i,F.MODULE_PRICE)))
      installed+=fitted
    })
    text('hullQuarterName',products.HullModule[F.QUARTERS].name)
    text('hullWardName',products.HullModule[F.INFIRMARY].name)
    text('hullProducer',seriesLabel(products.HullModule[selected]))
    text('hullFitted','Модули · '+installed+' / '+modules.length)
    text('hullBase',places(base))
    text('hullExtended',places(base+added))
    text('hullCare',get(F.INFIRMARY,F.MODULE_BROKEN)?'Нет ускорения':'На койке +'+care(F.WARD_BONUS)+' здоровья/ч')
    const price=get(selected,F.MODULE_PRICE),balance=get(selected,F.MODULE_BALANCE)
    const block=get(selected,F.MODULE_BLOCK),fitted=get(selected,F.MODULE_INSTALLED)
    const seats=get(selected,F.MODULE_CAPACITY),medical=selected===F.INFIRMARY
    const broken=get(selected,F.MODULE_BROKEN)
    text('hullBenefit',broken?(medical?'Лечение идёт с обычной скоростью':'Койки целы · +1 пайку на человека в сутки'):medical
      ?'На койке · в пути +'+care(F.WARD_FIT_TRAVEL)+'/ч · на стоянке +'+care(F.WARD_FIT_CAMP)+'/ч'
      :(fitted?'Жилой блок · +'+added+' места':'Свободно · '+free+' → '+(seats-n))+' · В бою до '+limit)
    const info=broken?'Ремонт на верфи · '+credits(get(selected,F.HULL_REPAIR)):fitted?modules[selected]+' установлен':contact?'Только осмотр':
      !port?(arrival?'Для установки войдите в порт':'Установка в порту после стыковки'):
      block===F.MODULE_FUNDS?'Не хватает '+credits(-balance):
      block===F.MODULE_READY?'Казна · '+credits(cash)+' → '+credits(balance):'Установка недоступна'
    text('hullBalance',receipt&&!fitted?receipt+' '+info:receipt||info)
    $('hullBalance').classList.toggle('shipWarn',broken||block===F.MODULE_FUNDS)
    const enter=arrival&&!port&&!contact&&!fitted
    $('hullDock').hidden=!enter
    const buy=$('hullInstall')
    buy.disabled=block!==F.MODULE_READY
    buy.hidden=enter||!!fitted||contact
    buy.textContent='Установить · '+credits(price)
    buy.setAttribute('aria-label',modules[selected]+' · '+buy.textContent)
    $('hullToHire').hidden=!port
    $('hullToWard').hidden=!medical||!fitted
    offer=quote()
  }
  choices.forEach((button,i)=>{
    button.onclick=()=>{select(i);render()}
    shipArrows(button,choices,i)
  })
  $('hullInstall').onclick=()=>{
    if($('hullInstall').disabled||$('hullInstall').hidden)return
    if(quote()!==offer)return render('Условия изменились. Проверьте стоимость.')
    const cost=get(selected,F.MODULE_PRICE)
    if(!game.act(F.INSTALL,selected,0,0))return render()
    save()
    render('Установлен · −'+credits(cost)+' · Остаток '+credits(read(F.CREDITS)))
    choices[selected].focus()
  }
  $('hullDock').onclick=dock
  $('hullToHire').onclick=hire
  $('hullToWard').onclick=ward
  return {render,select,selected:()=>selected}
}
