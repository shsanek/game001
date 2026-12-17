// Neighbouring controls are a single stop in the Tab order. Arrows select
// adjacent rooms. A dialog shortcut takes focus first and opens on Enter.
function shipArrows(button,choices,i){
  button.onkeydown=e=>{
    const d={ArrowLeft:-1,ArrowRight:1}[e.code]
    if(!d)return
    e.preventDefault()
    const next=choices[(i+d+choices.length)%choices.length]
    if(next!==$('shipCrewTab'))next.onclick()
    next.focus()
  }
}
function shipPortrait(id,slot){
  const portrait=$(id)
  portrait.style.backgroundPosition=portraitPosition(portPerson(slot,F.PERSON_ID))
  outfitPortrait(portrait,slot)
}
function shipDesk({save,time,dock,trades}){
  const desk=$('shipDesk'),open=$('shipOpen'),cell=$('recycleCell')
  const get=(i,key)=>game.readGame(F.WORKSHOP,i,key)
  const total=key=>get(-1,key)
  const cargo=(i,key)=>game.readGame(F.CARGO,i,key)
  const labels=['Ячейка','Аптечка','Ремкомплект']
  const percent=(i,recipe)=>Math.floor(100*get(i,F.CRAFT_PROGRESS)/get(recipe,F.CRAFT_TICKS))
  const pending=()=>game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
  const blocks=['','Очередь полна','Мало провизии','Мало ремкомпл.','Мало зарядов','Нужна ячейка','Нет места','Только осмотр','Предел']
  const buttons=['makeCell','makeMed','makeKit']
  let tab='hull',world,lastBatch,unseen=false,inspection=false,trail=[]
  function changed(){
    save()
    indicators()
  }
  const hull=hullPanel({save:changed,dock:enterPort,ward:()=>go('ward','hullToWard'),
    hire:()=>{close();trades.hireFromShip(()=>launch(false,true,'hull','hullToHire'))}})
  const ward=wardPanel({save:changed,member,upgrade:()=>go('hull','wardUpgrade',F.INFIRMARY)})
  const market=yardPanel({save:changed,dock:enterPort,hull:()=>go('hull','yardHull'),onZoom:backLabel})
  $('hullToYard').onclick=()=>{
    market.select(game.readGame(F.HULL,-1,F.HULL_ID))
    go('yard','hullToYard')
  }
  const pages={
    hull:{tab:'shipHullTab',panel:'shipHull',name:'Корпус',icon:'portShip',back:'К корпусу',render:hull.render},
    ward:{tab:'shipWardTab',panel:'shipWard',name:'Лазарет',icon:'aid',back:'В лазарет',render:ward.render},
    crew:{tab:'shipCrewTab',name:'Команда',icon:'portCrew'},
    craft:{tab:'shipCraftTab',panel:'shipWorkshop',name:'Мастерская',icon:'tools',back:'В мастерскую',render:workshop},
    yard:{tab:'shipYardTab',panel:'shipYard',name:'Верфь',icon:'coin',back:'На верфь',render:market.render}
  }
  const keys=Object.keys(pages),tabs=keys.map(key=>$(pages[key].tab))
  function indicators(){
    $('shipIntegrity').textContent='Корпус · '+hullStatus(F.HULL_HP)+'/100'
    $('shipIntegrity').classList.toggle('shipWarn',!!hullStatus(F.HULL_BILL))
    $('hullName').textContent=shipNames[game.readGame(F.HULL,-1,F.HULL_ID)]
    const n=read(F.ROSTER_COUNT)
    let hurt=0,ready=0
    for(let i=0;i<n;++i){
      const id=portPerson(i,F.PERSON_ID)
      hurt+=game.readGame(F.WARD,id,F.WARD_ELIGIBLE)
      if(portPerson(i,F.UNSPENT_RANKS))ready++
    }
    const count=total(F.CRAFT_COUNT)
    const notes=[n+' / '+read(F.ROSTER_LIMIT)+' мест',hurt?'Ранены · '+hurt:'Все здоровы',
      ready?'Повышения · '+ready:'В строю · '+read(F.CREW_COUNT),unseen?'Готово':count?'В работе · '+percent(0,get(0,F.CRAFT_RECIPE))+'%':'Нет заказов',
      read(F.CREDITS)+' кр.']
    tabs.forEach((b,i)=>{
      const {name,icon}=pages[keys[i]]
      b.innerHTML=portSymbol(icon)+'<span>'+name+(keys[i]==='crew'?' <b>'+n+'</b>':'')+'<em>'+notes[i]+'</em></span>'
      b.classList.toggle('attention',keys[i]==='ward'&&hurt>0||keys[i]==='craft'&&unseen)
    })
  }
  const exitName=()=>inspection?'К перехвату':read(F.PORT_OPEN)?'В порт':'К карте'
  function backLabel(large){
    $('shipReturn').textContent=large?'К сравнению':trail.length?pages[trail[trail.length-1].tab].back:exitName()
    $('shipBack').title=$('shipReturn').textContent+' (Esc)'
  }
  function show(next,focus){
    tab=next
    market.shrink()
    keys.forEach((key,i)=>{
      tabs[i].setAttribute('aria-pressed',String(tab===key))
      tabs[i].tabIndex=tab===key?0:-1
      if(pages[key].panel)$(pages[key].panel).hidden=tab!==key
    })
    $('shipClose').setAttribute('aria-label',exitName())
    $('shipClose').title=exitName()
    $('shipTime').textContent='Пауза · День '+read(F.WORLD_DAY)+' · '+time()
    const work=!inspection&&tab==='craft'
    const moving=ship(F.UNDERWAY)&&!atlas.planning
    const action=$('shipFlight')
    action.hidden=!work||!read(F.CAN_DEPART)
    action.textContent=read(F.PORT_OPEN)?'Выйти из порта и задать курс →':atlas.planning?'К выбору звезды →':
      moving?ship(F.PAUSED)?'Снять паузу и лететь →':'Продолжить полёт →':'Задать курс на карте →'
    $('shipHold').hidden=!action.hidden
    $('shipHold').textContent=inspection?'Перехват · только осмотр':
      work?'Вылет сейчас недоступен':tab==='ward'?'Лечение в пути и на стоянке':
      read(F.PORT_OPEN)?'В порту · '+ground.name(read(F.DOCKED)):'Установка и обмен в порту'
    pages[tab].render(tab==='ward'&&focus?true:undefined)
    indicators()
    const target=focus&&$(focus)
    if(target&&!target.hidden&&!target.disabled)target.focus()
    else $(pages[tab].tab).focus()
  }
  // Tabs are peers. Only a shortcut into a different room adds a level.
  function go(next,focus,selection){
    if(trail.length&&trail[trail.length-1].tab===next&&selection===undefined)return back()
    trail.push({tab,focus,selection:hull.selected()})
    if(selection!==undefined)hull.select(selection)
    show(next)
  }
  function back(){
    if(market.cancel())return
    const prev=trail.pop()
    if(!prev)return close()
    hull.select(prev.selection)
    show(prev.tab,prev.focus)
  }
  tabs.forEach((b,i)=>{
    b.title=pages[keys[i]].name+' ('+(i+1)+')'
    b.setAttribute('aria-keyshortcuts',String(i+1))
    b.onclick=keys[i]==='crew'?()=>member(-1,-1,'shipCrewTab'):()=>{trail=[];show(keys[i])}
    shipArrows(b,tabs,i)
  })
  function close(){
    desk.close()
    if(!inspection)game.act(F.DIALOGUE,+atlas.planning,0,0)
    if(read(F.PORT_OPEN))trades.refresh()
    last=undefined
  }
  $('shipFlight').onclick=()=>{
    if($('shipFlight').hidden||inspection)return
    close()
    if(read(F.PORT_OPEN))$('leavePort').onclick()
    else if(!atlas.planning&&ship(F.UNDERWAY)&&ship(F.PAUSED))pause()
  }
  $('shipBack').onclick=back
  $('shipClose').onclick=close
  desk.oncancel=e=>{e.preventDefault();back()}
  desk.onkeydown=e=>{
    if(!desk.open||$('yardConfirm').open||e.metaKey||e.altKey||e.ctrlKey||e.target===cell)return
    if(e.code==='Escape'){
      e.preventDefault()
      e.stopPropagation?.()
      if(!e.repeat)back()
    }else if(/^Digit[1-5]$/.test(e.code)||e.code==='KeyC'){
      e.preventDefault()
      e.stopPropagation?.()
      if(!e.repeat)(e.code==='KeyC'?$('shipCrewTab'):tabs[Number(e.code.at(-1))-1]).onclick()
    }else if(e.repeat&&(e.code==='Enter'||e.code==='Space'))e.preventDefault()
  }
  document.addEventListener?.('keydown',e=>{if(e.target===document.body)desk.onkeydown(e)})
  function member(slot,serial=-1,focus){
    const fromPort=!!read(F.PORT_OPEN),contact=inspection
    const origin=tab,trigger=focus||{ward:'wardMember',craft:'shipToHold'}[tab]
    const shipBack=()=>launch(contact,fromPort,origin,trigger)
    close()
    if(contact){
      if(trigger!=='shipCrewTab')return
      $('boardingNotice').close()
    }
    if(fromPort)trades.crew(serial,slot,undefined,shipBack)
    else roster.show(F.VOYAGE,{equipment:true,member:slot,serial,shipBack,contact})
  }
  function enterPort(){
    close()
    dock()
    if(read(F.PORT_OPEN))launch(false,true,tab)
  }
  open.onclick=()=>launch(false)
  $('portShip').hidden=false
  $('portShip').onclick=()=>{hull.select(F.QUARTERS);launch(false,true)}
  $('boardingWorkshop').onclick=()=>launch(true)
  function launch(contact,fromPort=false,resume,focus){
    if(tactical||journey.pending()||desk.open||pending()!==contact||roster.open())return
    if(fromPort?!read(F.PORT_OPEN):journey.open())return
    drag?.cancel();hover=-1;spin=0
    journal(false)
    if(!contact&&!atlas.planning&&!game.act(F.DIALOGUE,1,0,0))return
    inspection=contact
    if(!resume)trail=[]
    if(world!==read(F.WORLD_SEED)){
      world=read(F.WORLD_SEED)
      tab='hull'
      hull.select(F.QUARTERS)
    }
    save()
    desk.showModal()
    const showOrders=inspection?total(F.CRAFT_COUNT)>0:unseen
    show(resume||(fromPort?'hull':showOrders?'craft':tab),focus)
  }
  function status(){
    if(desk.open&&(tab==='hull'||tab==='yard'))market.draw(tab==='hull')
    open.hidden=journey.pending()||!read(F.ROSTER_COUNT)
    if(open.hidden)return
    const n=total(F.CRAFT_COUNT),recipe=n?get(0,F.CRAFT_RECIPE):-1
    const done=labels.map((_,i)=>get(i,F.CRAFT_COMPLETED))
    const batch=done.reduce((a,b)=>a+b,0)
    if(lastBatch!==undefined&&batch!==lastBatch)unseen=batch>lastBatch
    lastBatch=batch
    const text=n?labels[recipe]+' · '+percent(0,recipe)+'%':''
    const warning=hullStatus(F.HULL_BILL)>0?' · Корпус '+hullStatus(F.HULL_HP)+'/100 · Ремонт на верфи '+hullStatus(F.HULL_BILL)+' кр.':''
    const title='Корабль (B)'+warning+(n?' · '+text:'')+(unseen?' · Готово':'')
    if(open.title!==title){
      open.title=title
      open.classList.toggle('damaged',!!warning)
      $('shipLabel').textContent=warning?'Ремонт':'Корабль'
      open.setAttribute('aria-label',title)
      open.classList.toggle('crafted',unseen)
      $('shipGauge').hidden=!n
      $('shipGauge').style.width=n?percent(0,recipe)+'%':'0'
    }
    if(!pending())return
    const summary=$('boardingWorkshop')
    const label='Корабль · '+(n?text:'осмотр')+' →'
    summary.hidden=false
    if(label!==summary.textContent)summary.textContent=label
  }
  function commit(cmd,id,arg=0){
    if(game.act(cmd,id,arg,0))changed()
    workshop()
  }
  function workshop(){
    unseen=false
    const n=total(F.CRAFT_COUNT),limit=total(F.CRAFT_CAPACITY)
    const cells=[]
    for(let i=0;i<read(F.CARGO_COUNT);++i){
      if(cargo(i,F.KIND)!==F.POWER_CELL)continue
      cells.push({serial:cargo(i,F.SERIAL),amount:cargo(i,F.CONDITION),reserved:cargo(i,F.IN_WORKSHOP),
        loot:cargo(i,F.DISPOSITION)===F.TROPHY})
    }
    const free=cells.filter(x=>!x.reserved).sort((a,b)=>a.amount-b.amount||a.serial-b.serial)
    $('shipStock').innerHTML=[
      ['Ремкомпл.','tools',read(F.REPAIR_KITS),total(F.CRAFT_HELD_KITS)],
      ['Заряды','power',read(F.AMMUNITION),total(F.CRAFT_HELD_AMMO)],
      ['Провизия','food',read(F.PROVISIONS),total(F.CRAFT_HELD_FOOD)],
      ['Ячейки','portCargo',free.length,total(F.CRAFT_HELD_CELLS)],
      ['Аптечки','aid',read(F.MEDICINE),0]
    ].map(([label,icon,count,held])=>'<div><span>'+portSymbol(icon)+label+'</span><b>'+amountText(count)+
      '</b>'+(held?'<em>Резерв '+held+'</em>':'')+'</div>').join('')
    const ammo=get(F.CRAFT_CELL,F.CRAFT_AMMO)
    const selected=Number(cell.value)
    cell.textContent=''
    cell.disabled=inspection||!free.length
    if(!free.length)portElement(cell,'option','','Нет ячеек')
    // Group cells with the same charge and origin. Each order still
    // reserves one real item, and a previous choice survives a redraw.
    const options=new Map()
    for(const entry of free){
      const label=(entry.loot?'Трофей ':'Ячейка ')+entry.amount+'/'+ammo
      if(!options.has(label))options.set(label,{count:0,serial:entry.serial})
      const group=options.get(label)
      group.count++
      if(entry.serial===selected)group.serial=selected
    }
    for(const [label,{serial,count}] of options){
      const option=portElement(cell,'option','',label+(count>1?' ×'+count:''))
      option.value=String(serial)
    }
    if(free.length)cell.value=String(free.find(x=>x.serial===selected)?.serial??free[0].serial)
    $('kitLoss').textContent=free.length?'Заряд сгорит':'Разбор ячейки'
    $('cellGlyph').innerHTML=itemIcon(F.POWER_CELL)
    $('cellSize').textContent='Заряд '+ammo+'/'+ammo
    $('cellCost').textContent=get(F.CRAFT_CELL,F.CRAFT_KITS)+' ремкомпл. + '+ammo+' зарядов'
    $('medCost').textContent=get(F.CRAFT_MEDICINE,F.CRAFT_KITS)+' ремкомпл. + '+get(F.CRAFT_MEDICINE,F.CRAFT_FOOD)+' провизии'
    const bonus=total(F.CRAFT_SPEED)
    buttons.forEach((id,i)=>{
      const b=$(id),why=get(i,F.CRAFT_BLOCK)
      const ticks=Math.ceil(get(i,F.CRAFT_TICKS)*100/(100+bonus))
      b.disabled=!!why
      b.textContent=blocks[why]||'В очередь · '+flightTime(ticks)
      b.setAttribute('aria-label',labels[i]+' · '+b.textContent)
      b.onclick=()=>{
        if(!b.disabled)commit(F.CRAFT,i,i===F.CRAFT_KIT?Number(cell.value):-1)
      }
    })
    $('craftHeading').textContent='Очередь · '+n+' / '+limit
    $('craftRate').textContent='Только в полёте'+(bonus?' · Скорость +'+bonus+'%':'')
    const queue=$('craftQueue')
    queue.textContent=''
    if(!n)portElement(queue,'p','craftEmpty',inspection?'Очередь пуста':'Выберите, что собрать')
    let duration=0
    for(let i=0;i<n;++i){
      const recipe=get(i,F.CRAFT_RECIPE),id=get(i,F.CRAFT_ID),serial=get(i,F.CRAFT_SERIAL)
      const part=percent(i,recipe),remaining=get(i,F.CRAFT_REMAINING)
      duration=duration<0||remaining<0?-1:duration+remaining
      const entry=portElement(queue,'div','craftRow')
      const title=portElement(entry,'span','',labels[recipe])
      if(recipe===F.CRAFT_KIT)portElement(title,'em','','Разбор · '+cells.find(x=>x.serial===serial).amount+'/'+ammo)
      const state=remaining<0?'Освободите склад':i?duration<0?'Ждёт':'Через '+flightTime(duration):part+'% · ещё '+flightTime(remaining)
      const meter=portElement(entry,'div','craftMeter',state)
      if(!i){
        const track=portElement(meter,'progress','')
        track.max=100;track.value=part
        track.setAttribute('aria-label',labels[recipe])
      }
      const cancel=portButton(entry,'','Отменить',()=>{
        commit(F.CANCEL_CRAFT,id)
        const next=queue.children[Math.min(i,total(F.CRAFT_COUNT)-1)]?.children[2]
        if(next)next.focus()
        else $(buttons[recipe]).focus()
      },inspection)
      cancel.title=inspection?'Только осмотр':'Вернуть материалы · '+labels[recipe]+(part?' · прогресс пропадёт':'')
      cancel.setAttribute('aria-label',cancel.title)
    }
    const made=labels.flatMap((name,i)=>{
      const amount=get(i,F.CRAFT_COMPLETED)
      return amount?[name+' ×'+amount]:[]
    })
    $('craftReady').textContent=made.length?'За кампанию · '+made.join(' · '):n&&!inspection?'Отмена вернёт материалы':'Ячейки поступают на склад'
    const latest=total(F.CRAFT_LAST_CELL)
    const choose=free.some(entry=>entry.serial===latest)
    $('shipToHold').textContent=inspection?'К перехвату →':choose?'Выдать ячейку →':'На склад →'
    $('shipToHold').onclick=()=>member(undefined,choose?latest:-1)
  }
  return {status}
}
