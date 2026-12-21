// A survey is independent of signed orders. An accepted employer gets
// navigation priority. The team retains the coordinates in the log.
const oreRead=(key,id=-1)=>game.readGame(F.MINE,id,key)
const mineName=(uid=oreRead(F.ORE_SITE))=>'Рудник «'+['Излом','Свод','','Опал','Серп','Срез','','Игла'][uid&255]+'»'
const oreAllowed=action=>oreRead(F.ORE_ALLOWED,action)===1
const oreTracking=()=>oreRead(F.ORE_TRACK)===1
function chartOrder(key){
  if(oreTracking())switch(key){
    case F.JOB_CLIENT:case F.JOB_GOAL:return oreRead(F.ORE_SITE)
    case F.JOB_X:return oreRead(F.ORE_ORBIT_X)
    case F.JOB_Z:return oreRead(F.ORE_ORBIT_Z)
    case F.JOB_TARGET:return F.URBAN_PAD<<8
    case F.JOB_ACTION:return oreRead(F.ORE_HERE)?F.JOB_LAND:F.JOB_NONE
    case F.JOB_RETURNING:return 0
    case F.JOB_PAD_X:return oreRead(F.ORE_X)
    case F.JOB_PAD_Y:return oreRead(F.ORE_Y)
    case F.JOB_PAD_Z:return oreRead(F.ORE_Z)
    case F.JOB_PAD_TICKS:return oreRead(F.ORE_TICKS)
    case F.JOB_PAD_RISK:return oreRead(F.ORE_RISK)
    case F.JOB_PAD_DISTANCE:return oreRead(F.ORE_DISTANCE)
  }
  return game.readGame(F.JOB,-1,key)
}
function oreLog(){
  const cargo=oreRead(F.ORE_CARGO),uid=oreRead(F.ORE_SITE)
  let msg=''
  if(uid>=0){
    msg='<strong>'+mineName()+' · '+storyPlace(uid)+'</strong>'
    if(!oreTracking())msg+='<p>Маршрут к руднику вернётся после текущего заказа.</p>'
    else{
      msg+='<p>'+padTrip(chartOrder)+' Встаньте на гекс бура. К вылету соберите отряд на бирюзовой площадке.</p>'
      if(!atlas.flying&&!journey.pending())msg+='<section><button data-chart="jobGoal">На карте</button><button data-chart="jobRoute">'+padAction(chartOrder)+'</button></section>'
    }
  }
  if(oreRead(F.ORE_RAISED)>0||oreRead(F.ORE_LOST)>0){
    msg+='<strong>Редкая руда · '+cargo+' на борту</strong><p>Вывезено '+oreRead(F.ORE_RAISED)+
      ' · продано '+oreRead(F.ORE_SOLD)+' за '+oreRead(F.ORE_RETURNS)+' кр. · переработано '+oreRead(F.ORE_REFINED)+
      ' · срывов '+oreRead(F.ORE_LOST)+'. '+(cargo?'В порту откройте «Рынок» → «Руда».':'')+'</p>'
  }
  return msg
}
function oreCounter(root,commit){
  const cargo=oreRead(F.ORE_CARGO),price=oreRead(F.ORE_PRICE),uid=oreRead(F.ORE_PORT)
  const row=portElement(root,'div','oreCounter')
  portElement(row,'b','','На борту · '+cargo+' ед. руды')
  if(!cargo)return
  const transact=action=>{
    if(!commit(F.MINE_ORDER,action,uid))return
    if($('oreMarket').open){
      if(!oreRead(F.ORE_CARGO))$('oreMarket').close()
      else openOreMarket(commit)
    }
  }
  portButton(row,'oreSell','Продать 1 за '+price+' кр.',()=>transact(F.MINE_SELL),!oreAllowed(F.MINE_SELL))
  portButton(row,'oreRefine','1 → '+oreRead(F.ORE_KITS)+' ремкомплектов',()=>transact(F.MINE_REFINE),!oreAllowed(F.MINE_REFINE))
  if(!oreAllowed(F.MINE_REFINE))portElement(root,'p','','Освободите место для ремонтных комплектов.')
}
function openOreMarket(commit){
  const popup=$('oreMarket')
  popup.textContent=''
  portElement(popup,'h3','','Редкая руда · иридий')
  oreCounter(popup,commit)
  portButton(popup,'oreBack','Вернуться на рынок',()=>popup.close())
  if(!popup.open)popup.showModal()
}
function mineDesk(root,commit,route){
  $('portBack').textContent='← К заказам'
  $('portService').textContent='Геологоразведка'
  const active=oreRead(F.ORE_SITE)>=0,uid=oreRead(active?F.ORE_SITE:F.ORE_OFFER)
  if(uid>=0){
    const panel=portElement(root,'section','mineBrief')
    const price=oreRead(F.ORE_QUOTE),fee=oreRead(F.ORE_FEE)
    portElement(panel,'small','',storyPlace(uid)+' · '+(active?'Координаты куплены':'Отчёт последней смены'))
    portElement(panel,'h3','',mineName(uid))
    portElement(panel,'p','','В штольнях осталась жила иридия. Последняя смена ушла, когда на шум бура из трёх выработок хлынули твари.')
    const note=portElement(panel,'div','oreQuote')
    for(const [label,value] of [['Сведения',fee+' кр.'],['Скупка в столице',price+' кр./ед.'],['От столицы',flightTime(oreRead(F.ORE_TICKS))]]){
      const box=portElement(note,'div','')
      portElement(box,'small','',label)
      portElement(box,'b','',value)
    }
    portElement(panel,'p','','Расставьте отряд до запуска. Бур даёт по одной порции за раунд, с третьего — по две. Каждая волна сильнее предыдущей.')
    portElement(panel,'p','oreWarning','Для вывоза соберите всех у трапа. При отступлении руда пропадёт. После вывоза штольни обрушатся.')
    const buttons=portElement(panel,'div','oreButtons')
    if(active){
      portButton(buttons,'oreDepart',padAction(chartOrder),()=>route())
      portButton(buttons,'oreLocate','На карте',()=>route(true))
    }else{
      portButton(buttons,'oreBuy','Купить координаты · '+fee+' кр.',()=>commit(F.MINE_ORDER,F.MINE_BUY,uid),!oreAllowed(F.MINE_BUY))
      if(!oreAllowed(F.MINE_BUY))portElement(panel,'small','','Недостаточно средств на сведения.')
    }
  }else portElement(root,'p','','В этой системе не осталось разведанных жил.')
  if(oreRead(F.ORE_CARGO)>0)oreCounter(root,commit)
}
function quarryPanel(update,focus){
  const active=oreRead(F.ORE_ACTIVE)===1,panel=$('quarryPanel'),marks=$('quarryMarkers')
  const action=$('quarryAct'),find=$('quarryFind'),gates=Array.from(marks.querySelectorAll('.oreGate'))
  marks.hidden=panel.hidden=!active
  function refresh(){
    if(!active)return
    marks.hidden=panel.hidden=!!(read(F.OUTCOME)||read(F.WITHDRAWING))
    if(panel.hidden)return
    const wave=oreRead(F.ORE_WAVE),load=oreRead(F.ORE_AMOUNT),away=oreRead(F.ORE_MUSTER)
    const canGo=oreAllowed(F.MINE_GO),canStart=oreAllowed(F.MINE_START)
    $('quarryTotal').textContent=wave?'Иридий · '+load+' ед. ≈ '+(load*oreRead(F.ORE_QUOTE))+' кр.':'Подготовьте позиции'
    const waiting=oreRead(F.ORE_WAITING)
    $('quarryHint').textContent=wave?'Волна '+wave+' · далее +'+oreRead(F.ORE_NEXT)+' к стае · +'+oreRead(F.ORE_MORE)+' ед.':
      canStart?'Шум сразу привлечёт тварей':'Встаньте на золотой гекс бура'
    $('quarryGate').textContent=wave&&away?'Вне зоны · '+away:'Трап'
    $('quarryDrill').textContent=waiting?'Резерв стаи · '+waiting:wave?'Бур работает':'Запуск'
    find.textContent=wave?away?'Вне зоны · '+away:'Все у трапа':'К буру'
    find.title=wave?'Показать зону эвакуации. Верните туда всех, кто ещё в бою.':'Показать бур. До запуска атак нет.'
    find.onclick=()=>focus(oreRead(wave?F.ORE_EXIT:F.ORE_DRILL))
    action.hidden=!(canGo||canStart)
    action.textContent=canGo?'Погрузить и взлететь':'Запустить бур'
    action.onclick=()=>{
      if(game.act(F.MINE_ORDER,canGo?F.MINE_GO:F.MINE_START,oreRead(F.ORE_SITE),0))update()
    }
    gates.forEach((label,i)=>label.classList.toggle('next',wave>=2||i===wave||wave===1&&i===2))
  }
  function project(camera,hidden){
    if(!active||panel.hidden)return
    marks.hidden=!!hidden
    if(!hidden)jobMarkers(camera,[
      [$('quarryGate'),oreRead(F.ORE_EXIT),1.9],[$('quarryDrill'),oreRead(F.ORE_DRILL),2.1],
      ...gates.map((label,i)=>[label,oreRead(F.ORE_GATE,i),1.3])])
  }
  return {active,refresh,project}
}
