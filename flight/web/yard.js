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
    const bill=hullStatus(F.HULL_BILL)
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
      rebate:hullStatus(F.HULL_REPAIR),faults:hullStatus(F.HULL_BILL)-hullStatus(F.HULL_REPAIR)
    }
  }
  const delta=q=>q.debt+q.cost
  const amount=q=>delta(q)>0?'Доплата':delta(q)<0?'К возврату':'Без доплаты'
  function totals(q){
    const row=(name,value,warn=false)=>'<div><span>'+name+'</span><b'+(warn?' class="yardWarn"':'')+'>'+value+'</b></div>'
    const price=row('Цена «'+short[id]+'»',credits(q.price))
    return price+row('За «'+short[q.current]+'»',credits(q.credit+q.rebate))+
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
    view.setAttribute('aria-label','Осмотр · '+shipNames[id])
    compare(q)
    workshop()
    text('yardCarry',q.faults?'Модули перейдут с повреждениями.':q.rebate?'За повреждения вычтено '+credits(q.rebate):owned?'Выберите другой корабль для сравнения.':'Модули и груз перейдут на новый борт.')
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
    text('yardFinal','Порт заберёт прежний корабль. На новом займём '+q.crew+' из '+q.capacity+
      ' мест. Перенос груза и модулей бесплатный. '+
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
  return {render,select,draw,cancel,shrink:()=>enlarge(false)}
}
