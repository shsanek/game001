// Display projections only. All transactions and ratios come from C++.
const supplyNames=['Провизия','Ремкомплекты','Аптечки','Заряды']
const supplyUse=['Питание всего экипажа','15 прочности за комплект','Лечение временных травм','Пополнение ячеек после боя']
const amountText=n=>String(Math.round(n*100)/100).replace('.',',')
const portPerson=(slot,key)=>game.readGame(F.PERSON,slot,key)
const portName=slot=>crewName(portPerson(slot,F.PERSON_ID))
function portElement(parent,tag,style,text=''){
  const el=document.createElement(tag)
  el.className=style
  if(text)el.textContent=text
  parent.append(el)
  return el
}
function portButton(parent,style,text,fn,disabled=false){
  const el=portElement(parent,'button',style,text)
  el.type='button'
  el.disabled=!!disabled
  el.onclick=()=>{if(!el.disabled)fn()}
  return el
}
// Service signs and ship stores share their silhouettes with the chart.
// Counts, prices and compatibility are always read from the campaign.
const portGlyphs={
  coin:'M12 2 21 7v10l-9 5-9-5V7z M12 6l4 6-4 6-4-6z',
  food:'M4 20 18 6 M10 14C4 15 3 12 3 8c5 0 7 2 7 6Zm4-4C8 11 7 7 8 4c4 0 6 2 6 6Zm1-1C14 4 17 2 22 2c0 5-3 7-7 7ZM9 15c5-1 7 1 7 5-5 1-7-1-7-5Zm5-5c4-1 7 2 7 5-5 1-7 0-7-5Z',
  tools:'M21 5a6 6 0 0 1-7 8L6 21a2 2 0 1 1-3-3l8-8a6 6 0 0 1 8-7l-4 4 2 2Z',
  aid:'M8 3h8v3h5v15H3V6h5z M3 6h18 M12 10v7m-3.5-3.5h7',
  power:'M9 2h6v3h3v17H6V5h3ZM13 7l-4 7h3l-1 5 4-7h-3z',
  portOrders:'M5 5h14v16H5z M8 3h8v4H8z M8 11h8m-8 4h5',
  portHire:'M14 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21v-1a8 7 0 0 1 16 0v1 M19 6v6m-3-3h6',
  portMarket:'M3 9h18l-3-6H6ZM5 12v9h14v-9M9 21v-6h6v6M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0',
  portShip:'M12 2 9 10 2 6l2 13 5-4 3 7 3-7 5 4 2-13-7 4Z M12 9v5',
  portRest:'M19 18A9 9 0 0 1 8 3a9 9 0 0 0 11 15ZM17 2v8m-4-4h8',
  portCrew:'M12 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0ZM2 20c0-8 13-8 13 0M16 5a3.5 3.5 0 0 1 0 7m1 3q5 1 5 5',
  portCargo:'M3 7 12 2l9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10 M8 5l8 5v5',
  portCourses:'M5 6l5 12 9-13m-9 13 9 1 M3 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M17 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M8 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0'
}
const portSymbol=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+portGlyphs[key]+'"/></svg>'
const supplies=['food','tools','aid','power']
function stockFigures(onlyStores=false){
  const numbers=[read(F.CREDITS),read(F.PROVISIONS),amountText(read(F.REPAIR_KITS)),read(F.MEDICINE),read(F.AMMUNITION)]
  const titles=['Казна',...supplyNames]
  const html=['coin',...supplies].map((key,i)=>!i&&onlyStores?'':'<span title="'+titles[i]+'" aria-label="'+titles[i]+' '+numbers[i]+'">'+
    portSymbol(key)+numbers[i]+(i?'':' кр.')+'</span>').join('')
  return html+(!onlyStores&&read(F.UNPAID)?'<b>Долг '+read(F.UNPAID)+'</b>':'')
}
const industryNames=['Фермы','Ткацкие цеха','Карьер','Плавильня','Лесопитомник','Соляные бассейны','Фотоника','Кристаллические шахты']
const quayVoices=[
  'С первой смены в доках пахнет свежей зеленью.',
  'Новая смена шьёт термокостюмы для спасателей.',
  'На погрузке ни одной задержки. Весь карьер гудит.',
  'На верфи разгружают металл для нового корвета.',
  'Деревья из питомника уже выше крыши вокзала.',
  'Холодильники клиники заполняют на год вперёд.',
  'Всем посёлкам протянули связь. Теперь берутся за орбиту.',
  'После смены шахтёров домой развозят шаттлы.'
]
const frontierVoices=[
  'У оранжереи раздают кочерыжки. Очередь с ночи.',
  'Обрезки ткани уносят домой в рукавах.',
  'Из битых блоков сложили ночлежку.',
  'У остывающих печей сушат одеяла.',
  'Бывшие лесорубы ночуют под стеллажами.',
  'Соль разъедает сапоги за одну смену.',
  'Внизу темно. Весь свет уходит в цеха.',
  'Шахтёры ждут расчёта третью неделю.'
]
function quayReport(id,state,owner){
  if(owner===F.FCT_CHOIR)return 'У причала Ирт принимают груз. К колыбелям без ответа дозора не пускают.'
  const made=tradeQuote(id,F.PRODUCES)
  if(!state)return quayVoices[made]
  if(ground.station(id))return ['',
    'Сборщики ставят новую обшивку на внешний док.',
    'Вместо кают за переборкой заваренный пролом.',
    'Вахта живёт у причала. Дальнее кольцо разгерметизировано.'][state]
  if(state===F.WAR_DEVASTATED)return [
    'На весь город горстка людей. Ночью дорогу к ним укажут огни дока.',
    'Из приёмника ещё звучит приказ об эвакуации. Передатчик так и не нашли.',
    'На стене причала тысячи имён. Напротив десятка стоят даты возвращения.'
  ][made%3]
  if(state===F.WAR_REBUILDING)return [
    'На бывшей полосе обстрела поднимают первые жилые блоки.',
    'Строители вернули свет в школу. На очереди больница.',
    'Открыли старую линию шаттлов. Первым рейсом летят семьи из убежищ.'
  ][made%3]
  return frontierVoices[made]
}
function portSpecialty(id){
  const made=tradeQuote(id,F.PRODUCES),wanted=tradeQuote(id,F.NEEDS)
  if(made<0||wanted<0)return
  const line=portElement($('portType'),'span','tradeLine')
  line.innerHTML='<span>'+commodityIcon(made)+industryNames[made]+' · <b>'+commodityNames[made]+'</b></span>'+
    '<span>'+commodityIcon(wanted)+'Спрос · <b>'+commodityNames[wanted]+' ×'+tradeQuote(id,F.DEMAND,wanted)+'</b></span>'
  line.title=tradeSummary(id)
}
function portInterface({save,dock,leave,time,launch}){
  const sections={portOrders:'Заказы',portHire:'Найм',portMarket:'Рынок',portCargo:'Склад',portAccount:'Казна',
    portCourses:'Маршруты',portRest:'Отдых'}
  const content=$('portContent'),scroll=$('portScroll'),notice=$('portNotice'),account=$('shipAccount')
  const jobs=jobsUI({core:game,game:read,commit,scout:point=>{
    leave()
    if(!game.act(F.COURSE,...point,0))return
    journey.changeCourse()
    if(ship(F.PAUSED))pause()
  },route:(locate=false)=>{leave();if(locate)jobLocate();else jobRoute()}})
  const hud=$('supplyHud'),panel=$('portPanel'),scene=$('portView')
  let tab,member=0,trade,lastTrade,cache='',lastHud=''
  let returnToShip
  const job=k=>game.readGame(F.JOB,-1,k)
  // Copy the opaque port mesh while it belongs to this canvas. The globe,
  // shipyard and portraits reuse both Wasm buffers on the following draw.
  const fronts=['portOrders','portHire','portMarket','portRest','portShip'].map($)
  let lots,mesh,lit
  function mapFronts(){
    const view=new Float32Array(game.memory.buffer,game.worldView(),48)
    if(view[47]!==-1)return
    lots=view.slice(16,36)
    mesh=new Float32Array(game.memory.buffer,game.mesh(),game.opaqueCount()*4).slice()
    const width=scene.clientWidth,height=scene.clientHeight
    const compact=height<=510||(width<=440&&height<710)
    for(let i=0;i<fronts.length;i++){
      const button=fronts[i]
      let x=.5+.5*lots[i*4]/view[0]
      let y=.5-.5*view[5]+.5*view[7]*lots[i*4+1]/view[1]
      if(width<=555){
        const inset=i<3?.184:.254
        x=i===0?.5:x<.5?inset:1-inset
      }
      if(i===0)y=width<=440?.597:.61
      else if(i<3)y=Math.max(.591,y+(width<=700?.061:.032))
      else y=Math.min(.835,y+.049)
      button.style.left=x*100+'%'
      button.style.top=compact?'':y*100+'%'
    }
  }
  function hitFront(e){
    if(tab!=='portSquare'||!mesh)return
    const r=scene.getBoundingClientRect()
    const x=2*(e.clientX-r.left)/r.width-1,y=1-2*(e.clientY-r.top)/r.height
    let best=1,hit=-1
    // Interpolate projected depth at the pointer. Railings, the inn and
    // the ship can all cross a different silhouette in a narrow layout.
    for(let i=0;i<mesh.length;i+=12){
      const ax=mesh[i],bx=mesh[i+4],cx=mesh[i+8]
      if((x<ax&&x<bx&&x<cx)||(x>ax&&x>bx&&x>cx))continue
      const ay=mesh[i+1],by=mesh[i+5],cy=mesh[i+9]
      if((y<ay&&y<by&&y<cy)||(y>ay&&y>by&&y>cy))continue
      const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay)
      if(!det)continue
      const b=((x-ax)*(cy-ay)-(y-ay)*(cx-ax))/det
      const c=((y-ay)*(bx-ax)-(x-ax)*(by-ay))/det
      if(b<0||c<0||b+c>1)continue
      const z=mesh[i+2]*(1-b-c)+mesh[i+6]*b+mesh[i+10]*c
      if(z<best){best=z;hit=i/4}
    }
    return fronts.find((button,i)=>hit>=lots[4*i+2]&&hit<lots[4*i+3])
  }
  function highlight(button){
    if(button===lit)return
    lit?.classList.remove('pointed')
    scene.style.cursor=button?'pointer':''
    lit=button
    lit?.classList.add('pointed')
  }
  scene.onpointermove=e=>highlight(hitFront(e))
  scene.onpointerleave=()=>highlight()
  scene.onclick=e=>hitFront(e)?.click()
  function draw(){
    if(!panel.open||!gpu.port)return
    const ratio=Math.min(devicePixelRatio||1,2)
    const w=Math.min(canvas.width,Math.round(scene.clientWidth*ratio))
    const h=Math.min(canvas.height,Math.round(scene.clientHeight*ratio))
    if(!w||!h)return
    const id=read(F.DOCKED),output=tradeQuote(id,F.PRODUCES),wanted=tradeQuote(id,F.NEEDS)
    const key=[w,h,tradeQuote(id,F.STOCK,output),tradeQuote(id,F.DEMAND,wanted),read(F.WORLD_SEED),read(F.SYSTEM_ID),read(F.GROUND_PLANET),read(F.DOCKED),read(F.WORLD_HOUR),game.readGame(F.HULL,-1,F.HULL_ID)].join('/')
    if(key===cache)return
    scene.width=w;scene.height=h
    gpu.port(scene)
    mapFronts()
    cache=key
  }
  function status(){
    if(panel.open)draw()
    hud.hidden=!!journey.pending()||atlas.active||!$('pirateContact').hidden
    if(hud.hidden)return
    const reserve=journey.reserves()
    const key=[F.CREDITS,F.PROVISIONS,F.REPAIR_KITS,F.MEDICINE,F.AMMUNITION,F.UNPAID,F.FOOD_RATE].map(read).join('/')+reserve
    if(key===lastHud)return
    lastHud=key
    hud.innerHTML=stockFigures()+'<span class="rationNote">'+reserve+'</span>'
    hud.title='Казна, снабжение и расходы · '+reserve
    hud.classList.toggle('low',read(F.PROVISIONS)<read(F.FOOD_RATE)||!!read(F.UNPAID))
  }
  hud.onclick=()=>{
    if(tactical||journey.pending()||atlas.active||account.open)return
    journal(false)
    if(!game.act(F.DIALOGUE,1,0,0))return
    statement($('accountBody'))
    account.showModal()
  }
  const close=()=>{account.close();game.act(F.DIALOGUE,0,0,0);last=undefined}
  $('closeAccount').onclick=close
  account.oncancel=e=>{e.preventDefault();close()}
  function commit(cmd,a=0,b=0,c=0){
    const was=read(F.CREDITS)
    const changes=reputation.receipt()
    const lot=cmd===F.SELL_CARGO?game.readGame(F.CARGO,a,F.TRADE_KIND):-1
    const margin=lot<0?0:game.readGame(F.CARGO,a,F.SELL_PRICE)-game.readGame(F.CARGO,a,F.PAID_PRICE)
    if(!game.act(cmd,a,b,c)){
      notice.textContent='Действие недоступно. Проверьте остаток и свободные места.'
      return false
    }
    if(cmd===F.JOB_ORDER&&a===F.JOB_LAND||cmd===F.STORY_ORDER&&c===F.STORY_LAND){
      panel.close()
      return launch()
    }
    const change=read(F.CREDITS)-was
    save()
    render()
    notice.textContent=changes()
    if(cmd===F.MINE_ORDER){
      revision=-1
      notice.textContent=a===F.MINE_BUY?'Координаты записаны в журнал · −'+oreRead(F.ORE_FEE)+' кр.':
        a===F.MINE_REFINE?'Получено ремкомплектов · '+oreRead(F.ORE_KITS):'Иридий продан за '+oreRead(F.ORE_PRICE)+' кр.'
      return true
    }
    if(cmd===F.STORY_ORDER)return true
    if(cmd===F.JOB_ORDER&&(a===F.JOB_SCRAP_SELL||a===F.JOB_SCRAP_FIT)){
      notice.textContent=a===F.JOB_SCRAP_SELL?salvageParts[c]+' · Продано за '+salvageRead(F.SALVAGE_PRICE,c)+' кр.':
        c===2?'Установлен жилой блок · +4 места':'Лазарет готов к работе'
      return true
    }
    const label=cmd===F.TRYOUT?'Осмотр · '+crewNameByProfile(candidateRead(a,F.PROFILE_ID)):
      cmd===F.HIRE?'В экипаже '+portName(read(F.ROSTER_COUNT)-1):
      cmd===F.BUY_CARGO?'Куплено · '+(a>=firstCommodity?commodityNames[a-firstCommodity]:[...supplyNames,...itemNames][a]):
      lot>=0?commodityNames[lot]+' · разница '+tradeDelta(margin)+' кр.':
      cmd===F.SELL_CARGO?'Продано':cmd===F.FIT_CARGO?'Снаряжение обновлено':cmd===F.REPAIR_CARGO?'Очередь ремонта обновлена':jobEvents[game.readGame(F.JOB,0,F.JOB_EVENT)]
    if(cmd===F.JOB_ORDER&&[F.JOB_CLAIM,F.JOB_SHIFT_HIRE,F.JOB_DONATE,F.JOB_CANCEL].includes(a))return true
    notice.textContent=label+(change?'   /   '+(change>0?'+':'−')+Math.abs(change)+' кр.':'')+
      (notice.textContent?' · '+notice.textContent:'')
    if(cmd===F.HIRE&&read(F.ROSTER_COUNT)===read(F.ROSTER_LIMIT))
      notice.textContent+=game.readGame(F.HULL,F.QUARTERS,F.MODULE_INSTALLED)
        ?' · Штат полон.':' · Мест нет. Расширить штат можно в разделе «Корабль».'
    return true
  }
  const recruits=hireDesk({content,notice,commit,crew})
  function render(){
    closeStockTip()
    const square=tab==='portSquare'
    scene.hidden=false
    panel.classList.add('quay')
    panel.classList.toggle('atDesk',!square)
    panel.setAttribute('aria-labelledby',square?'portName':'portService')
    const n=read(F.ROSTER_COUNT),id=read(F.DOCKED)
    const size=tradeQuote(id,F.SETTLEMENT)
    const type=ground.station(id)?'СТАНЦИЯ':ground.active&&id?
      ['','ПОСЕЛЕНИЕ · ФОРПОСТ','ПОСЕЛЕНИЕ','ГОРОД'][size]:size===3?'ГОРОД-ПОРТ':'ПОРТ'
    $('portType').textContent=type+' · ДЕНЬ '+read(F.WORLD_DAY)+' · '+time()
    const section=ground.active?F.TOWN:F.TILE
    const state=game.readGame(section,id,F.WAR_STATE)
    const uid=game.readGame(section,id,F.UID),operator=factions.port(uid)
    if(square){
      if(operator>=0){
        const owner=portElement($('portType'),'span','portOwner',factions.name(operator))
        portElement(owner,'span','',factions.role(uid))
        owner.title=factions.interest(operator)
      }
      const line=portElement($('portType'),'span','portCondition',portCondition(section,id,false))
      line.setAttribute('data-war',state)
      portSpecialty(id)
    }
    const news=square&&(storyPortNews()||debtNotice())
    if(news)portElement($('portType'),'span','storyNews',news)
    else if(square){
      const voice=quayReport(id,state,operator)
      if(voice)portElement($('portType'),'span','quayVoice',voice)
    }
    $('portCrew').textContent='Команда '+n+'/'+read(F.ROSTER_LIMIT)
    $('portReport').disabled=false
    $('portReport').innerHTML=stockFigures()
    $('portCash').textContent=read(F.CREDITS)+' кр.'
    $('portService').textContent=sections[tab]||''
    $('portMeta').textContent=''
    $('portMast').hidden=$('portNav').hidden=$('portRim').hidden=!square
    $('portDesk').hidden=$('portBack').hidden=notice.hidden=square
    $('portCargo').hidden=$('portAccount').hidden=$('portCourses').hidden=false
    for(const key of Object.keys(sections))$(key).setAttribute('aria-pressed',String(tab===key))
    $('portJobs').hidden=tab!=='portOrders'
    $('portConnections').hidden=tab!=='portCourses'
    if(tab==='portCourses')journey.routes()
    content.hidden=square||!$('portJobs').hidden||!$('portConnections').hidden
    content.textContent=notice.textContent=''
    $('portBack').textContent=returnToShip&&tab==='portHire'?'← К кораблю':'← В порт'
    if(square){
      let fresh=0
      for(let i=0;i<read(F.APPLICANTS);i++)fresh+=game.readGame(F.APPLICANT,i,F.STOCK)
      const active=job(F.JOB_ID)>0||storyRead(F.STORY_ACTIVE)>=0
      const sign=(key,name,count)=>$(key).innerHTML=portSymbol(key)+'<span>'+name+'</span>'+
        (count===undefined?'':'<b>'+count+'</b>')
      sign('portOrders','Заказы',active?undefined:jobs.count())
      $('portOrders').title=active?jobs.goal():'Предложения порта'
      if(oreTracking())$('portOrders').innerHTML+='<small>'+mineName()+'</small>'
      if(active)$('portOrders').innerHTML+='<small>'+jobs.goal()+'</small>'
      sign('portHire','Найм',fresh)
      sign('portMarket','Рынок')
      $('portMarket').title=tradeSummary(id)
      sign('portShip','Корабль')
      sign('portRest','Отдых')
      sign('portCargo','Склад',read(F.CARGO_COUNT))
      sign('portCourses','Маршруты')
      $('portAccount').innerHTML=portSymbol('coin')+'Казна'
      $('portReport').title='Казна и расходы за рейс'
      $('portShip').title=shipNames[game.readGame(F.HULL,-1,F.HULL_ID)]+' · Команда, корпус и верфь (B)'
    }
    if(tab==='portOrders')jobs.render($('portJobs'))
    if(tab==='portHire')recruits()
    if(tab==='portMarket'||tab==='portCargo'){
      const updateTrade=focus=>{trade.focus=focus;render()}
      exchangeDesk(content,trade,{member,commit,crew,refresh:updateTrade,
        changeMember:i=>{member=i;updateTrade('member')}})
    }
    if(tab==='portAccount')statement(content,rest)
    if(tab==='portRest')camp(content,rest)
    status()
  }
  function rest(){
    leave()
    if(!read(F.CAMP_TICKS)&&!game.act(F.CAMP,0,0,0))return dock(tab)
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    // Every intervening tick is simulated. A warning or contact can stop camp.
    while(read(F.CAMP_TICKS)&&!read(F.WORLD_STOPPED)){
      if(!game.act(F.ADVANCE,Math.min(3600,read(F.CAMP_TICKS)),0,0))break
    }
    save()
    update()
    if(read(F.CAMP_TICKS))return note('Стоянка прервана. Проверьте обстановку на карте.')
    dock(tab)
    notice.textContent='Отдых завершён. Запасы и состояние экипажа обновлены.'
  }
  function crew(serial=trade?.source===F.CARGO?trade.id:-1,person=member,gearSlot=trade?.slot,shipBack){
    const dossier=tab==='portHire'&&serial<0&&!shipBack
    const context={port:tab,member:person,trade,serial,gearSlot,shipBack,dossier,equipment:!dossier,scroll:scroll.scrollTop}
    closeStockTip()
    leave()
    roster.show(F.VOYAGE,context)
  }
  function show(next,context){
    if(!panel.open&&!context)lastTrade=null
    if(!context&&next===lastTrade?.tab)context=lastTrade
    tab=next
    member=context?.member??0
    trade=context?.trade??((tab==='portMarket'||tab==='portCargo')?exchangeState(tab==='portCargo'):null)
    if(!context){returnToShip=null;jobs.reset()}
    render()
    scroll.scrollTop=context?.scroll??0
  }
  function refresh(){
    const top=scroll.scrollTop
    render()
    scroll.scrollTop=top
  }
  function hireFromShip(shipBack){
    if(tab==='portHire')return
    const origin=tab,context={member,trade,scroll:scroll.scrollTop}
    returnToShip=()=>{
      returnToShip=null
      show(origin,context)
      shipBack()
    }
    show('portHire',{})
  }
  function back(){
    if(tab==='portHire'&&returnToShip)return returnToShip()
    if(tab==='portSquare')return leave()
    if(tab==='portOrders'&&jobs.back())return
    const prev=tab
    if(trade)lastTrade={tab,member,trade}
    show('portSquare')
    $(prev).focus({preventScroll:true})
  }
  for(const id of Object.keys(sections))$(id).onclick=()=>show(id)
  $('portReport').onclick=$('portAccount').onclick
  $('portBack').onclick=back
  // Handle Escape as navigation before the browser tries to close the
  // entire modal. In particular a held Escape must not leave the port.
  panel.onkeydown=e=>{
    if(e.code!=='Escape'||!panel.open||$('shipDesk').open||e.target?.tagName==='SELECT')return
    e.preventDefault()
    e.stopPropagation()
    if(e.repeat)return
    if(trade?.inspect){
      trade.inspect=false
      trade.focus='item'
      return render()
    }
    back()
  }
  document.addEventListener?.('keydown',e=>{if(e.target===document.body)panel.onkeydown(e)})
  return {show,status,crew,refresh,hireFromShip,back,draw}
}
function camp(root,rest){
  const rate=read(F.FOOD_RATE),wage=read(F.DAILY_PAY)
  const card=portElement(root,'section','portCamp')
  portElement(card,'i','').innerHTML=portSymbol('portRest')
  portElement(card,'h3','','Сутки у причала')
  portElement(card,'p','','Здоровье и прочность восстанавливаются вдвое быстрее. Патруль может прервать стоянку.')
  const clinic=clinicNote()
  if(clinic)portElement(card,'p','jobReceipt',clinic)
  for(const [name,value,cost] of [['Казна',read(F.CREDITS),wage],['Провизия',read(F.PROVISIONS),rate]]){
    const row=portElement(card,'div','entry'+(value<cost?' shortage':''))
    portElement(row,'span','',name+' · '+value)
    portElement(row,'b','','−'+cost+' в сутки')
  }
  if(read(F.UNPAID))portElement(card,'p','','Долг экипажу · '+read(F.UNPAID)+' кр.')
  portButton(card,'portGold restHere',read(F.CAMP_TICKS)?'Продолжить стоянку':'Стоянка на сутки',rest,!read(F.CAN_DEPART))
}
function statement(root,rest){
  root.textContent=''
  const report=portElement(root,'section','portLedger')
  function line(parent,title,value,style=''){
    const row=portElement(parent,'div','entry '+style)
    portElement(row,'span','',title)
    portElement(row,'b','',value)
  }
  const cash=portElement(report,'article',''),supply=portElement(report,'article','')
  const repairs=hullStatus(F.HULL_RECEIPT)+rigTotal(F.RIG_PAID)
  const fittings=rigTotal(F.RIG_SPENT),returned=rigTotal(F.RIG_EARNED)
  const upgrades=game.readGame(F.HULL,-1,F.HULL_SPENT)
  const hulls=game.readGame(F.YARD,-1,F.YARD_SPENT),credit=game.readGame(F.YARD,-1,F.YARD_EARNED)
  portElement(cash,'h3','','Казна · кредиты')
  const spent=read(F.TRADE_OUTLAY),sold=read(F.TRADE_SALES)
  for(const [title,key,sign] of [
    ['На старте',F.INITIAL_FUNDS,''],['Заказы',F.REWARDS,'+'],['Продажи',F.SALES,'+'],
    ['Найм',F.HIRING,'−'],['Закупки',F.OUTLAY,'−'],['Жалованье',F.PAYROLL,'−']
  ]){
    const amount=read(key)-(key===F.OUTLAY?upgrades+hulls+spent+repairs+fittings:key===F.SALES?credit+sold+returned:key===F.HIRING?read(F.TRYOUT_SPENT):0)
    line(cash,title,(amount?sign:'')+amount)
    if(key===F.HIRING&&read(F.TRYOUT_SPENT))line(cash,'Осмотры','−'+read(F.TRYOUT_SPENT))
    if(key===F.SALES&&sold)line(cash,'Продажа грузов','+'+sold)
    if(key===F.OUTLAY&&spent)line(cash,'Покупка грузов','−'+spent)
    if(key===F.SALES&&credit)line(cash,'Зачёт за корабли','+'+credit)
    if(key===F.SALES&&returned)line(cash,'Зачёт за оснащение','+'+returned)
    if(key===F.OUTLAY&&fittings)line(cash,'Системы и орудия','−'+fittings)
    if(key===F.OUTLAY&&hulls)line(cash,'Покупка кораблей','−'+hulls)
    if(key===F.OUTLAY&&repairs)line(cash,'Ремонт на верфи','−'+repairs)
    if(key===F.OUTLAY&&upgrades)line(cash,'Модули корабля','−'+upgrades)
  }
  line(cash,'Остаток',read(F.CREDITS),'balance')
  if(read(F.UNPAID))line(cash,'Долг экипажу',read(F.UNPAID),'shortage')
  portElement(supply,'h3','','На борту / израсходовано')
  line(supply,'Провизия',read(F.PROVISIONS)+' / '+read(F.FOOD_USED))
  line(supply,'Ремкомплекты',amountText(read(F.REPAIR_KITS))+' / '+amountText(read(F.REPAIRED)/15))
  line(supply,'Аптечки',read(F.MEDICINE)+' / '+read(F.MEDICINE_USED))
  line(supply,'Заряды',read(F.AMMUNITION)+' / '+read(F.AMMO_USED))
  line(supply,'Нужно восстановить',read(F.REPAIR_DUE)+' ед.')
  line(supply,'Временные травмы',read(F.CARE_DUE))
  if(read(F.HUNGER))line(supply,'Нехватка провизии',read(F.HUNGER),'shortage')
  const rate=read(F.DESTINATION)>=0?1:game.probe(ship(F.SHIP_X),ship(F.SHIP_Z),F.FOOD_MULT)
  if(hullStatus(F.MODULE_BROKEN,F.QUARTERS))line(supply,'Из них потери в жилом блоке',read(F.ROSTER_COUNT),'shortage')
  line(supply,'Провизия в сутки'+(rate>1?' ×'+rate:''),read(F.FOOD_RATE),'balance')
  const payroll=portElement(root,'details','portPay')
  portElement(payroll,'summary','','Экипаж · '+read(F.ROSTER_COUNT)+' чел.   /   '+read(F.DAILY_PAY)+' кр. в сутки')
  for(let i=0;i<read(F.ROSTER_COUNT);++i){
    const get=key=>portPerson(i,key)
    line(payroll,portName(i)+(i>=read(F.CREW_COUNT)?' · резерв':'')+' · ур. '+get(F.RANK),
      'Здоровье '+get(F.HP)+'/'+get(F.MAX_HP)+' · '+get(F.WAGE)+' кр.')
  }
  portElement(root,'p','careNote','В пути каждый час прибавляется 1 здоровья и '+hullStatus(F.HULL_SERVICE)+' прочности каждой вещи. На стоянке вдвое больше. На рассвете каждая временная травма требует 1 аптечку.'+
    (game.readGame(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED)&&!hullStatus(F.MODULE_BROKEN,F.INFIRMARY)?' На койках лазарета дополнительно +'+game.readGame(F.WARD,-1,F.WARD_BONUS)+' здоровья в час.':''))
  if(rest&&clinicNote())portElement(root,'p','jobReceipt',clinicNote())
  if(read(F.UNPAID))portElement(root,'p','careNote','Следующие поступления в казну пойдут на погашение долга.')
  if(rest)portButton(root,'portGold restHere',read(F.CAMP_TICKS)?'Продолжить стоянку':'Стоянка на сутки · '+read(F.DAILY_PAY)+' кр. и '+read(F.FOOD_RATE)+' провизии',rest,!read(F.CAN_DEPART))
}
