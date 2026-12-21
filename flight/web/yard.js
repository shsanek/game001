// Cost, debt repayment, capacity and permission all belong to the same
// C++ quote. Selection and camera movement do not write to the campaign.
const shipNames=['Корвет «Веспер»','Курьер «Стриж»','Транспорт «Аргос»']
function yardPanel({save,dock,hull,onZoom}){
  const short=['Веспер','Стриж','Аргос']
  const choices=['yardVesper','yardSwift','yardArgos'].map($)
  const panel=$('shipYard'),view=$('yardView'),modal=$('yardConfirm')
  const review=$('yardReview')
  const get=(id,key)=>game.readGame(F.YARD,id,key)
  const own=()=>game.readGame(F.HULL,-1,F.HULL_ID)
  const credits=n=>n+' кр.'
  const text=(id,value)=>$(id).textContent=value
  const fitted=id=>game.readGame(F.HULL,id,F.MODULE_INSTALLED)
  let id=F.ARGOS,order=null,large=false,drag=null,cache=''
  let yaw=.45,elevation=.48
  function rotate(dx,dy=0){
    yaw=(yaw+dx)%(Math.PI*2)
    elevation=Math.max(.06,Math.min(1.48,elevation+dy))
  }
  function reset(){
    yaw=.45;elevation=.48
  }
  function enlarge(value){
    large=value
    onZoom(value)
    panel.classList.toggle('largeModel',value)
    const b=$('yardLarge')
    b.querySelector('path').setAttribute?.('d',value?'M3 9h6V3m6 0v6h6m0 6h-6v6m-6 0v-6H3':'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6')
    b.setAttribute('aria-pressed',String(value))
    b.setAttribute('aria-label',b.title=value?'Вернуться к сравнению':'Увеличить модель')
    if(value)view.focus()
    else drag=null
  }
  function cancel(){
    if(!shop.hidden){leaveShop();return true}
    if(!large)return false
    enlarge(false)
    $('yardLarge').focus()
    return true
  }
  function draw(hullPage){
    if(!gpu.yard)return
    const target=hullPage?$('hullPreview'):view
    const dpr=Math.min(devicePixelRatio||1,2)
    const w=Math.min(canvas.width,Math.round(target.clientWidth*dpr))
    const h=Math.min(canvas.height,Math.round(target.clientHeight*dpr))
    if(!w||!h)return
    const kind=hullPage?own():id,angle=hullPage ? .45 : yaw,tilt=hullPage ? .46 : elevation
    const room=hullPage&&$('hullCabins').getAttribute('aria-pressed')==='true'
    const next=[target.id,w,h,kind,angle,tilt,room,room&&fitted(F.QUARTERS)].join('/')
    if(next===cache)return
    target.width=w;target.height=h
    if(room)gpu.cabin(target)
    else gpu.yard(target,kind,angle,tilt)
    cache=next
  }
  $('yardLeft').onclick=()=>rotate(-Math.PI/8)
  $('yardRight').onclick=()=>rotate(Math.PI/8)
  $('yardLarge').onclick=()=>enlarge(!large)
  view.onpointerdown=e=>{
    if(drag||e.button!==0)return
    view.setPointerCapture(e.pointerId)
    drag={pointer:e.pointerId,x:e.clientX,y:e.clientY}
  }
  view.onpointermove=e=>{
    if(drag?.pointer!==e.pointerId)return
    rotate((e.clientX-drag.x)*.012,(e.clientY-drag.y)*.009)
    drag.x=e.clientX;drag.y=e.clientY
  }
  view.onlostpointercapture=view.onpointercancel=view.onpointerup=e=>{
    if(drag?.pointer===e.pointerId)drag=null
  }
  view.ondblclick=reset
  view.onkeydown=e=>{
    switch(e.code){
      case 'ArrowLeft':rotate(-.13);break
      case 'ArrowRight':rotate(.13);break
      case 'ArrowUp':rotate(0,.1);break
      case 'ArrowDown':rotate(0,-.1);break
      case 'Home':reset();break
      default:return
    }
    e.preventDefault()
  }
  const parts=['Корпус','Жилой блок','Лазарет']
  const repairs=['patchHull','patchQuarters','patchWard'].map($)
  function service(i){
    const part=i-1,price=hullStatus(F.HULL_REPAIR,part),cash=read(F.CREDITS)
    const allowed=read(F.PORT_OPEN)&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0
    return {i,part,price,cash,balance:cash-price,receipt:hullStatus(F.HULL_RECEIPT),
      current:own(),valid:!!allowed&&cash>=price&&price>0}
  }
  function workshop(){
    const bill=hullStatus(F.HULL_BILL)-rigTotal(F.RIG_BILL)
    $('yardRepairs').hidden=!bill
    if(!bill)return
    text('yardRepairTotal','Всего · '+credits(bill))
    repairs.forEach((b,i)=>{
      const q=service(i)
      b.hidden=!q.price
      b.disabled=!q.valid
      const deficit=q.balance<0?' · мало средств':''
      b.innerHTML=parts[i]+'<span>'+credits(q.price)+deficit+'</span>'
      b.title=q.balance<0?'Не хватает '+credits(-q.balance):'Восстановить в порту'
    })
  }
  repairs.forEach((b,i)=>{
    b.onclick=()=>{
      if(modal.open||b.hidden||b.disabled)return
      const q=service(i)
      if(!q.valid)return render()
      order=q
      text('yardAction','ВЕРФЬ · РЕМОНТ')
      text('yardTitle',parts[i]+' · «'+short[q.current]+'»')
      text('yardFinal',[
        'Прочность '+hullStatus(F.HULL_HP)+' → 100. Ремонт вещей в пути снова даст +3 в час, на стоянке +6.',
        'Починим охлаждение. Расход провизии сократится на один паёк в сутки на человека.',
        'На койках раненые снова будут получать дополнительно +1 здоровья в час.'
      ][i])
      text('yardAccept','Починить · '+credits(q.price))
      $('yardFinalTotals').innerHTML='<div>В казне<b>'+credits(q.cash)+'</b></div>'+
        '<div>Ремонт<b>−'+credits(q.price)+'</b></div><div>Остаток<b>'+credits(q.balance)+'</b></div>'
      modal.showModal()
    }
  })
  function quote(){
    const offer=k=>get(id,k)
    return {
      id,current:own(),serial:offer(F.YARD_SERIAL),cash:read(F.CREDITS),
      value:offer(F.YARD_VALUE),credit:offer(F.YARD_CREDIT),debt:offer(F.YARD_DEBT),
      cost:offer(F.YARD_COST),price:offer(F.YARD_PRICE),balance:offer(F.YARD_BALANCE),
      free:offer(F.YARD_FREE),capacity:offer(F.YARD_CAPACITY),crew:read(F.ROSTER_COUNT),
      block:offer(F.YARD_BLOCK),cargo:read(F.CARGO_COUNT),
      stamp:game.readGame(F.RIG,0,F.RIG_TOKEN),adjustment:rigTotal(F.RIG_ADJUSTMENT),wear:rigTotal(F.RIG_BILL),
      rebate:hullStatus(F.HULL_REPAIR),faults:hullStatus(F.HULL_BILL)-hullStatus(F.HULL_REPAIR)-rigTotal(F.RIG_BILL)
    }
  }
  const delta=q=>q.debt+q.cost
  const amount=q=>delta(q)>0?'Доплата':delta(q)<0?'К возврату':'Без доплаты'
  function totals(q){
    const row=(name,value,warn=false)=>'<div><span>'+name+'</span><b'+(warn?' class="yardWarn"':'')+'>'+value+'</b></div>'
    const price=row('Цена «'+short[id]+'»',credits(q.price))
    return price+row('За «'+short[q.current]+'»',credits(q.credit+q.rebate-q.adjustment))+
      (q.adjustment?row('Боевые системы и орудия',(q.adjustment<0?'−':'+')+credits(Math.abs(q.adjustment))):'')+
      (q.rebate?row('Удержат за повреждения','−'+credits(q.rebate)):'')+
      (q.debt?row('На долг экипажу',credits(q.debt)):'')+
      row(amount(q),credits(Math.abs(delta(q))))+row('В казне',credits(q.cash))+
      row(q.balance<0?'Дефицит':'Остаток',credits(Math.abs(q.balance)),q.balance<0)
  }
  function compare(q){
    const owned=id===q.current
    const seats=i=>q.crew+' / '+get(i,F.YARD_CAPACITY)
    const capacity=get(q.current,F.YARD_CAPACITY)
    const deltaSeats=q.capacity-capacity
    const sign=deltaSeats>0?'+':''
    const change=!owned?' → <b>'+seats(id)+'</b>':''
    const reserve=owned?'Свободно · '+q.free:'Мест в резерве · '+(capacity-read(F.BATTLE_LIMIT))+' → '+(q.capacity-read(F.BATTLE_LIMIT))
    $('yardComparison').innerHTML='<div>Экипаж · '+seats(q.current)+change+'</div>'+
      '<span>'+reserve+(owned?'':' ('+sign+deltaSeats+')')+'</span>'
    $('yardComparison').classList.toggle('yardWarn',q.free<0)
    $('yardTerms').innerHTML=owned?'<div>При обмене · <b>'+credits(q.value)+'</b></div><span>'+
      (q.rebate?'Уже вычтено за корпус · '+credits(q.rebate):q.faults?'Нужен ремонт модулей':
        (fitted(F.QUARTERS)?'Жилой блок':'Базовый корпус')+' · '+(fitted(F.INFIRMARY)?'улучшенный лазарет':'обычный лазарет'))+'</span>':
      '<div>'+amount(q)+' · <b>'+credits(Math.abs(delta(q)))+'</b></div><span>За «'+short[q.current]+'» · '+credits(q.credit)+
      (q.debt?' · долг '+credits(q.debt):'')+'</span>'
  }
  function render(receipt=''){
    const q=quote(),owned=id===q.current
    const contact=game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
    const dockable=!read(F.PORT_OPEN)&&read(F.DOCKED)>=0&&!contact
    for(let i=0;i<choices.length;i++){
      const b=choices[i],label=i===q.current?'Ваш корабль':credits(get(i,F.YARD_PRICE))
      const seats=get(i,F.YARD_CAPACITY)
      b.innerHTML=shipNames[i]+'<span>'+label+' · '+seats+(seats%10===4?' места':' мест')+'</span>'
      b.tabIndex=id===i?0:-1
      b.setAttribute('aria-pressed',String(i===id))
    }
    const card=products.HullKind[id]
    text('yardProducer',card.name+' · '+seriesLabel(card))
    view.setAttribute('aria-label','Осмотр · '+productTip(card))
    view.title=productTip(card)
    text('yardRig','Оснастить «'+short[q.current]+'»'+(q.wear?' · ремонт '+credits(q.wear):''))
    $('yardRig').classList.toggle('rigWorn',!!q.wear)
    compare(q)
    workshop()
    text('yardCarry',owned?(q.adjustment?'В зачёте за оснащение '+(q.adjustment>0?'+':'−')+credits(Math.abs(q.adjustment)):
      'Выберите другой корабль для сравнения.'):'Системы и орудия сменятся на штатные.')
    const issues=[]
    if(q.free<0)issues.push('Не хватает мест · '+(-q.free))
    if(q.balance<0)issues.push('Не хватает '+credits(-q.balance))
    if(contact)issues.push('При перехвате доступен только осмотр')
    else if(!read(F.PORT_OPEN))issues.push('Для покупки нужна стыковка')
    else if(q.block===F.YARD_LOCKED)issues.push('Обмен недоступен')
    const summary=hullStatus(F.HULL_BILL)&&!read(F.PORT_OPEN)&&owned?'Ремонт доступен в порту':owned?'Ваш корабль · '+shipNames[id]:issues.length?issues.join('. '):
      'Казна · '+credits(q.cash)+' → '+credits(q.balance)
    text('yardNotice',receipt||summary)
    $('yardNotice').classList.toggle('yardWarn',!owned&&(q.free<0||q.balance<0))
    review.hidden=owned||dockable||contact
    review.disabled=q.block!==F.YARD_READY
    review.textContent='Купить «'+short[id]+'»'
    $('yardDock').hidden=!dockable||owned&&!hullStatus(F.HULL_BILL)
    $('yardHull').hidden=!owned
  }
  function select(kind){
    if(id!==kind)reset()
    id=kind
  }
  choices.forEach((b,i)=>{
    b.onclick=()=>{select(i);render()}
    shipArrows(b,choices,i)
  })
  $('yardDock').onclick=dock
  $('yardHull').onclick=hull
  review.onclick=()=>{
    if(modal.open||review.hidden||review.disabled)return
    const q=quote()
    if(q.block!==F.YARD_READY)return render()
    order=q
    text('yardAction','ВЕРФЬ · ОБМЕН')
    text('yardTitle','«'+short[q.current]+'» → «'+short[id]+'»')
    const list=slots=>slots.map(i=>{
      const part=get(id,F.YARD_STOCK+i)
      return rigCodes[Math.floor(part/4)]+' '+rigGrades[part%4]
    }).join(', ')
    text('yardFinal','Старые системы и орудия останутся на верфи. Штатные системы · '+list([0,F.PW_MANEUVER,1,2,3,4,5])+
      '. Орудия от носа по часовой стрелке · '+list([6,7,8,9])+'. Займём '+q.crew+' из '+q.capacity+
      ' мест. Груз и установленные модули перенесём бесплатно. '+
      (q.faults?'Неисправные модули останутся повреждены. Ремонт обойдётся в '+credits(q.faults):
        'Лечение, занятия и заказы продолжатся.'))
    text('yardAccept','Обменять корабль')
    $('yardFinalTotals').innerHTML=totals(q)
    modal.showModal()
  }
  function dismiss(){
    modal.close()
    const back=repairs[order?.i]||review
    order=null
    back.focus()
  }
  $('yardBack').onclick=dismiss
  modal.oncancel=e=>{e.preventDefault();dismiss()}
  $('yardAccept').onclick=()=>{
    if(!order||!modal.open)return
    if(order.part!==undefined){
      const q=service(order.i),same=Object.keys(order).every(k=>order[k]===q[k])
      dismiss()
      if(!same||!q.valid||!game.act(F.REPAIR_HULL,q.part,q.price,q.receipt))return render('Проверьте условия ремонта.')
      save()
      render(parts[q.i]+' · ремонт −'+credits(q.price)+' · Остаток '+credits(q.balance))
      ;(repairs.find(b=>!b.hidden&&!b.disabled)||choices[id]).focus()
      return
    }
    const q=quote(),same=Object.keys(order).every(k=>order[k]===q[k])
    dismiss()
    if(!same||q.block!==F.YARD_READY||!game.act(F.BUY_HULL,id,q.serial,0)){
      render('Условия изменились. Проверьте расчёт ещё раз.')
      return
    }
    save()
    render('На борту «'+short[id]+'». Остаток '+credits(q.balance))
    $('yardHull').focus()
  }
  const shop=$('rigShop')
  const fittings=rigShop({save,dock})
  $('yardRig').onclick=()=>{
    shop.hidden=false
    onZoom(true)
    fittings.open()
  }
  function leaveShop(){
    shop.hidden=true
    onZoom(false)
    render()
    $('yardRig').focus()
  }
  return {render,select,draw,cancel,shrink:()=>{shop.hidden=true;enlarge(false)}}
}

// A quote is a projection of the fitted campaign ship. Selecting a slot,
// class or operation never starts a drill and never changes the ledger.
const rigTotal=key=>game.readGame(F.RIG,-1,key)
const rigCodes=products.Rig.map(x=>x.model)
const rigGrades=['','I','II','III']
function rigShop({save,dock}){
  const codes=rigCodes
  const names=['Маршевый','Реактор','Батарея','Конденсатор','Щиты','Маскировка','Нос','Правый борт','Корма','Левый борт','Маневровые']
  const icons=[
    'M10 4h4l3 5v8H7V9Zm-3 7-4 5v3h4m10-8 4 5v3h-4M10 20v2m4-2v2',
    'M4 8l8-5 8 5v8l-8 5-8-5Zm4 2 4-2 4 2v4l-4 2-4-2Z',
    'M3 7h16v10H3Zm18 3v4M7 10v4m4-4v4m4-4v4',
    'M3 12h6m0-7v14m6-14v14m0-7h6',
    'M4 5l8-2 8 2v6q-1 7-8 10-7-3-8-10Zm4 3 4-1 4 1',
    'M3 12q9-12 18 0-9 12-18 0Zm1 8L20 4',
    'M12 20V4m-7 7 7-7 7 7','M4 12h16m-7-7 7 7-7 7',
    'M12 4v16m-7-7 7 7 7-7','M20 12H4m7-7-7 7 7 7',
    'M3 11a9 9 0 0 1 16-5l2 3m0-5v5h-5M21 13a9 9 0 0 1-16 5l-2-3m0 5v-5h5'
  ]
  const slots=['Drive','Reactor','Cell','Cap','Shield','Cloak','Bow','Right','Stern','Left','Maneuver'].map(id=>$('rig'+id))
  const grades=rigGrades,gradeButtons=['rigOne','rigTwo','rigThree'].map($)
  const weapons=['rigKinetic','rigEnergy'].map($)
  const credits=n=>n+' кр.'
  const number=n=>String(Math.round(n*100)/100).replace('.',',')
  const txt=(id,value)=>$(id).textContent=value
  const get=(code,key)=>game.readGame(F.RIG,code,key)
  const power=(code,key)=>get(code,F.RIG_POWER+key)
  const press=(button,active)=>button.setAttribute('aria-pressed',String(active))
  const present=i=>power(i,F.PW_CLASS)>0
  const item=i=>present(i)?codes[power(i,F.PW_MODEL)]+' '+grades[power(i,F.PW_CLASS)]:'Нет модуля'
  const gun=()=>slot>=F.PW_GUN_BOW&&slot<=F.PW_GUN_LEFT
  const peer=()=>F.PW_GUN_BOW+(slot-F.PW_GUN_BOW+2)%F.NAV_GROUPS
  const code=choice=>slot+F.PW_SLOTS*choice
  const option=g=>(energy?F.RIG_ENERGY_I:F.RIG_I)+g-1
  const worn=i=>present(i)&&power(i,F.PW_CONDITION)<100
  const action=$('rigAccept')
  let slot,choice,energy,selected
  function select(i,receipt=''){
    slot=i
    choice=!receipt&&worn(i)?F.RIG_REPAIR:F.RIG_CURRENT
    energy=power(i,F.PW_MODEL)===F.PW_KB2
    render(receipt)
  }
  slots.forEach((b,i)=>b.onclick=()=>select(i))
  gradeButtons.forEach((b,i)=>b.onclick=()=>{choice=option(i+1);render()})
  weapons.forEach((b,i)=>b.onclick=()=>{
    const grade=power(code(choice),F.PW_CLASS)
    energy=!!i
    choice=option(grade)
    render()
  })
  $('rigSwap').onclick=()=>{choice=F.RIG_SWAP;energy=power(peer(),F.PW_MODEL)===F.PW_KB2;render()}
  $('rigRepair').onclick=()=>{choice=F.RIG_REPAIR;energy=power(slot,F.PW_MODEL)===F.PW_KB2;render()}
  $('rigRemove').onclick=()=>{choice=F.RIG_REMOVE;render()}
  $('rigReset').onclick=()=>select(slot,'Показано текущее оснащение')
  $('rigDock').onclick=dock
  function rack(){
    slots.forEach((b,i)=>{
      const hp=power(i,F.PW_CONDITION)
      b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[i]+'"/></svg>'+
        '<span>'+names[i]+'</span><span>'+item(i)+'</span><b>'+(present(i)?number(hp)+'%':'—')+'</b>'
      if(worn(i))b.title='Ремонт · '+credits(power(i,F.PW_REPAIR))
      else b.title=names[i]+' · '+item(i)
      b.classList.toggle('rigWorn',worn(i))
      press(b,i===slot)
    })
  }
  function options(id){
    const model=power(id,F.PW_MODEL),paired=gun()&&power(slot,F.PW_BARRELS)===2
    const design=products.Rig[model]
    txt('rigTitle',present(id)?design.name+' '+grades[power(id,F.PW_CLASS)]:names[slot]+' · Нет модуля')
    txt('rigMaker',seriesLabel(design)+(gun()?' · '+(paired?'2 ствола':'1 ствол'):''))
    $('rigGuns').hidden=!gun()
    weapons.forEach((b,i)=>press(b,!!i===energy))
    gradeButtons.forEach((b,i)=>{
      const projected=code(option(i+1))
      b.disabled=get(projected,F.RIG_BLOCK)===F.RIG_INCOMPATIBLE
      b.innerHTML=grades[i+1]+' класс<span>'+(b.disabled?'Не подходит':credits(power(projected,F.PW_PRICE)))+'</span>'
      press(b,!b.disabled&&power(id,F.PW_CLASS)===i+1)
    })
    txt('rigFit',!gradeButtons[2].disabled?'Доступны все три класса.':gun()&&!paired?
      'Одинарная установка · только I и II класс.':'На «Стриже» нет креплений для III класса.')
    const repair=$('rigRepair'),swap=$('rigSwap')
    repair.hidden=!worn(slot)
    if(!repair.hidden){
      repair.textContent='Ремонт · '+credits(power(slot,F.PW_REPAIR))
      press(repair,choice===F.RIG_REPAIR)
    }
    swap.hidden=!gun()
    if(gun()){
      swap.disabled=get(code(F.RIG_SWAP),F.RIG_BLOCK)===F.RIG_SAME
      swap.textContent='⇄ '+names[peer()]+' · '+item(peer())
      swap.title=swap.disabled?'Одинаковые установки':'Поменять группы местами вместе с износом'
      press(swap,choice===F.RIG_SWAP)
    }
    const remove=$('rigRemove')
    remove.hidden=slot!==F.PW_CLOAK||!present(slot)
    press(remove,choice===F.RIG_REMOVE)
    $('rigTools').hidden=repair.hidden&&swap.hidden&&remove.hidden
  }
  // All figures are the same power limits, health-adjusted capacities
  // and weapon profiles read by the helm. Energy is a separate pulse bus.
  function specs(id){
    function row(name,key,unit='',multiplier=1){
      const format=i=>{
        if(key==='chance')return game.readGame(F.CLOAK,i,F.CLOAK_CHANCE)+'%'
        if(key==='signature')return number(game.readGame(F.CLOAK,i,F.CLOAK_SIGNATURE)*100)+'%'
        if(!present(i))return '—'
        if(key==='range')return navalDistance(get(i,F.RIG_RANGE))
        if(key===F.PW_CLOAK_RANGE)return navalDistance(power(i,key))
        return number(power(i,key)*multiplier)+unit
      }
      const old=format(slot),now=format(id)
      return '<div><span>'+name+'</span><span>'+old+'</span><b'+(old===now?'':' class="rigChange"')+'>'+now+'</b></div>'
    }
    const mw=(label,key=F.PW_LIMIT)=>row(label,key,' МВт')
    let body=''
    if(gun()){
      body=row('Залп',F.PW_SHOT_COST,' МДж')+row('По щитам',F.PW_DAMAGE_SHIELD)+
        row('По корпусу',F.PW_DAMAGE_HULL)+row('Дальность','range')+row('Откат',F.PW_RELOAD_TIME,' с')
    }else if(slot===F.PW_DRIVE){
      body=mw('Полная тяга')+row('Отклик',F.PW_RESPONSE,'%',100)
    }else if(slot===F.PW_MANEUVER){
      body=mw('Расход')+row('Поворот на месте',F.PW_TURN_LIMIT,'°/с',180/Math.PI)+
        row('Разгон и гашение',F.PW_TURN_ACCELERATION,'°/с²',180/Math.PI)+
        row('Момент',F.PW_TORQUE,' МН·м',.001)+mw('При форсаже',F.PW_BOOST_LIMIT)
    }else if(slot===F.PW_REACTOR){
      body=mw('Выработка')+mw('При форсаже',F.PW_BOOST_LIMIT)
    }else if(slot===F.PW_CAPACITOR||slot===F.PW_BATTERY){
      body=row('Запас',F.PW_CAPACITY,' МДж')+mw('Отдача')+mw('Зарядка',F.PW_CHARGE_RATE)
    }else if(slot===F.PW_CLOAK){
      body=mw('Расход')+row('Радиус сканера врага','signature')+row('Скрытная стыковка','chance')+
        row('До перегрева',F.PW_CLOAK_TIME,' с')+row('В бою обнаружат с',F.PW_CLOAK_RANGE)
    }else{
      body=mw('Подпитка')+row('На сектор',F.PW_FIELD_MAX)
    }
    if(!gun())body+=row('Форсаж',F.PW_BOOST_COST,' МДж')+row('Износ',F.PW_BOOST_WEAR,' п.')
    $('rigSpecs').innerHTML='<div><span>Параметр</span><span>Сейчас</span><span>После</span></div>'+
      row('Состояние',F.PW_CONDITION,'%')+body
  }
  function forecast(id){
    const val=k=>get(id,k),mw=n=>number(n)+' МВт',mj=n=>number(n)+' МДж'
    const reactor=power(id,F.PW_GENERATION),cell=val(F.RIG_CELL_MW),available=reactor+cell
    const thrust=val(F.RIG_DRIVE_MW),cloak=val(F.RIG_CLOAK_MW),shield=val(F.RIG_FIELD_MW),cap=val(F.RIG_CAP_MW)
    const turn=power(slot===F.PW_MANEUVER?id:F.PW_MANEUVER,F.PW_LIMIT),move=thrust+turn
    const net=(target)=>{
      const deficit=target-available,drain=target-reactor
      if(deficit>1e-8)return '<span class="shipWarn">не хватит '+mw(deficit)+'</span>'
      if(drain>1e-8)return '<span>от батареи '+mw(drain)+'</span>'
      return '<span class="rigChange">запас '+mw(Math.max(0,-drain))+'</span>'
    }
    const row=(label,n)=>'<div><span>'+label+'</span><b>'+mw(n)+'</b></div>'
    const load=(label,n,ok,issue='нужен ремонт')=>'<div><span>'+label+'</span><b>'+(ok?mw(n):'—')+'</b></div><div>'+
      (ok?net(n):'<span class="shipWarn">'+issue+'</span>')+'</div>'
    $('rigSupply').innerHTML=row('Реактор',reactor)+row('Батарея · '+mj(val(F.RIG_CELL_MJ)),cell)+row('Доступно вместе',available)
    $('rigStress').innerHTML=load('Тяга + поворот',move,thrust&&turn)+load('Ход + щиты + зарядка',move+shield+cap,thrust&&turn&&shield&&cap)+
      load('Ход + маскировка',move+cloak,thrust&&turn&&cloak,present(slot===F.PW_CLOAK?id:F.PW_CLOAK)?'нужен ремонт':'нет модуля')
    const peak=val(F.RIG_PULSE_MJ),cost=gun()?power(id,F.PW_SHOT_COST):val(F.RIG_MAX_SALVO)
    const mask=val(F.RIG_GUN_WARNINGS),issues=names.slice(F.PW_GUN_BOW,F.PW_GUN_LEFT+1).filter((_,g)=>mask&(1<<g))
    $('rigBurst').innerHTML='<div>За '+number(power(id,F.PW_PULSE_TIME))+' с до <b>'+mj(peak)+'</b></div>'+
      '<div>'+(gun()?'Залп · '+names[slot]:'Самый мощный залп')+'<b>'+mj(cost)+'</b></div>'+
      (issues.length?'<span class="shipWarn">Не выстрелят без усиления или ремонта · '+issues.join(', ')+'</span>':
      '<span class="rigChange">Хватает на любую группу по отдельности.</span>')
  }
  function terms(id,receipt){
    const q=k=>get(id,k),price=q(F.RIG_PRICE),credit=q(F.RIG_CREDIT),debt=q(F.RIG_DEBT)
    const block=q(F.RIG_BLOCK),balance=q(F.RIG_BALANCE),cash=read(F.CREDITS)
    const dockable=!read(F.PORT_OPEN)&&read(F.DOCKED)>=0&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0
    const swap=choice===F.RIG_SWAP,repair=choice===F.RIG_REPAIR
    const remove=choice===F.RIG_REMOVE
    const summary=remove?'Снять '+item(slot)+' · зачёт '+credits(credit)+(debt?' · долг '+credits(debt):''):swap?names[slot]+' ⇄ '+names[peer()]+' · износ сохранится':
      repair?'Ремонт до 100% · '+credits(price):
      block===F.RIG_SAME?(present(slot)?'Установлено · '+item(slot):'Маскировка не установлена'):
      'Цена '+credits(price)+' · зачёт за '+item(slot)+' '+credits(credit)+(debt?' · долг '+credits(debt):'')
    const status=block===F.RIG_LOCKED?'Только осмотр':!read(F.PORT_OPEN)?'Для работ нужна стыковка':
      block===F.RIG_FUNDS?'Не хватает '+credits(-balance):block===F.RIG_SAME?'Выберите класс или операцию':''
    $('rigTerms').innerHTML='<b>'+(receipt||summary)+'</b><div>Казна '+credits(cash)+
      (balance===cash||balance<0?'':' → '+credits(balance))+(status?' · '+status:'')+'</div>'
    $('rigTerms').classList.toggle('shipWarn',block===F.RIG_FUNDS)
    $('rigReset').disabled=block===F.RIG_SAME
    action.hidden=dockable
    $('rigDock').hidden=!dockable
    action.disabled=block!==F.RIG_READY
    const verb=remove?'Снять':repair?'Починить':swap?'Переставить':'Установить'
    action.textContent=block===F.RIG_SAME?(present(slot)?'Установлено':'Пустой слот'):verb+' · '+(balance===cash?(swap?'бесплатно':'без доплаты'):(balance>cash?'+':'−')+credits(Math.abs(cash-balance)))
    selected={id,price,token:q(F.RIG_TOKEN)}
  }
  function render(receipt){
    const id=code(choice)
    rack()
    options(id)
    specs(id)
    forecast(id)
    terms(id,receipt)
  }
  action.onclick=()=>{
    if(action.hidden||action.disabled||$('rigShop').hidden)return
    const {id,price,token}=selected
    if(!game.act(F.RIG_ORDER,id,price,token))return select(slot,'Условия изменились. Проверьте расчёт.')
    save()
    const result=choice===F.RIG_REMOVE?'Снято':choice===F.RIG_SWAP?'Группы переставлены':choice===F.RIG_REPAIR?'Ремонт выполнен':'Установлено'
    select(slot,result+' · '+names[slot]+' · '+item(slot))
    slots[slot].focus()
  }
  return {open(){
    const damaged=slots.findIndex((_,i)=>worn(i))
    select(damaged<0?F.PW_REACTOR:damaged)
    slots[slot].focus()
  }}
}
