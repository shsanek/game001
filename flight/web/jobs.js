// Port paperwork and chart waypoints are projections of the same signed job.
// The view issues ordinary navigation commands, including free manual courses.
const jobUsesPad=get=>(get(F.JOB_TARGET)>>8&255)===F.URBAN_PAD
const padPoint=get=>[F.JOB_PAD_X,F.JOB_PAD_Y,F.JOB_PAD_Z].map(k=>get(k))
const padDistance=get=>get(F.JOB_PAD_DISTANCE).toFixed(1).replace('.',',')+' ед.'
function huntTrip(get,short=false){
  const ticks=get(F.JOB_HUNT_TICKS)
  if(ticks<0)return short?'':'Близкая встреча пока не ожидается. Ориентир на карте — база патруля.'
  const estimate=get(F.JOB_HUNT_DISTANCE).toFixed(1).replace('.',',')+' ед. · '+flightTime(ticks)
  if(short)return '≈ '+estimate
  const tracking=game.readGame(F.FLEET,-1,F.FLEET_TRACK)===(get(F.JOB_TARGET)&255)
  return 'До встречи ≈ '+estimate+(tracking?' по текущему курсу.':' при вылете сейчас. При первом сигнале выберите «Догнать».')
}
function padTrip(get){
  const home=get(F.JOB_RETURNING),here=ground.local(get(F.JOB_CLIENT))
  if(home&&!here)return 'Выплата в исходном порту на орбите.'
  if(home&&forecast(-1,F.CAN_ASCEND))return 'Поднимитесь на орбиту к заказчику.'
  if(get(F.JOB_ACTION)===F.JOB_LAND)return 'Место высадки достигнуто.'
  const risk=['','вдали от стай','возможна стая','территория стаи'][get(F.JOB_PAD_RISK)]
  const route=home?'До столицы':here?'До высадки':'От столицы до высадки'
  return route+' · '+padDistance(get)+' · '+flightTime(get(F.JOB_PAD_TICKS))+' · '+risk+'.'
}
function padAction(get){
  const client=get(F.JOB_CLIENT)
  if(ground.active){
    if(ground.local(client)&&!get(F.JOB_RETURNING)){
      if(get(F.JOB_ACTION)===F.JOB_LAND)return 'Высадиться'
      if(ship(F.UNDERWAY)&&ground.distance(ground.destination(),padPoint(get))<.001)
        return ship(F.PAUSED)?'Продолжить':'В пути'
      return 'К месту высадки'
    }
    return forecast(-1,F.CAN_ASCEND)?'На орбиту':'К столице'
  }
  if(get(F.JOB_ACTION)===F.JOB_CLAIM)return 'В порт'
  if((client>>16)!==read(F.SYSTEM_ID))return 'Перелёт'
  if(read(F.DOCKED)===(client&255))return 'Спуститься'
  return 'К планете'
}
function jobLocate(){
  const get=chartOrder
  const uid=get(F.JOB_GOAL)
  if(uid<0||journey.pending()||atlas.flying)return
  journal(false)
  if(!ship(F.PAUSED)){
    game.act(F.PAUSE_FLIGHT,1,0,0)
    journey.pauseChanged()
  }
  if(ground.active&&!ground.local(uid))return note(forecast(-1,F.CAN_ASCEND)?'Сначала поднимитесь на орбиту.':'Для взлёта вернитесь к столице.')
  if((uid>>16)!==read(F.SYSTEM_ID)){
    if(!atlas.active)atlas.toggle()
    atlas.select(uid>>16)
    return
  }
  atlas.close()
  if(ground.active){
    ground.overview(uid,jobUsesPad(get)&&!get(F.JOB_RETURNING)?padPoint(get):null)
    return note('Золотой ромб отмечает цель заказа')
  }
  const [x,z]=craft(),gx=get(F.JOB_X),gz=get(F.JOB_Z)
  camera.home((x+gx)/2,(z+gz)/2)
  const scale=Math.min(camera.zoom,W/(Math.abs(gx-x)+20),(H-240)/(.78*Math.abs(gz-z)+16))
  camera.scale(scale/camera.zoom)
  spin=0;follow=false;hover=-1;drag?.cancel()
  note('Золотой ромб отмечает цель заказа')
}

function jobHit(u,v){
  const get=chartOrder
  const goal=get(F.JOB_GOAL)
  if(ground.active||goal<0||(goal>>16)!==read(F.SYSTEM_ID))return false
  const [x,y]=camera.project(get(F.JOB_X),get(F.JOB_Z))
  const hunt=[F.FLEET,F.SIGNAL].includes(goal>>8&255)
  // Match the projected diamond in view/stellar.inc with a small pointer
  // tolerance for its vertical pulse. Empty space keeps the free course.
  const r=hunt?1.26*camera.zoom+10:ports[ground.planetOf(goal)].r*camera.zoom*1.59+6
  if(Math.abs(x-u)>12||Math.abs(y-.78*r-16-v)>15)return false
  jobRoute()
  return true
}

const jobOffers=[F.JOB_HUNT,F.JOB_RAID,F.JOB_DELIVERY,F.JOB_ARCHIVE,F.JOB_SHUTTLE,F.JOB_DOWNLOAD,F.JOB_SHIFT,F.JOB_SALVAGE]
// The district is supplied by the port. Signed contracts keep their original site.
const jobDistrict=get=>get(F.JOB_DISTRICT)
const jobLanding=get=>jobDistrict(get)>=0?urbanAreas[jobDistrict(get)][0]:
  get(F.JOB_KIND)===F.JOB_RAID?'Высадиться':get(F.JOB_KIND)===F.JOB_SHIFT?'К цеху':get(F.JOB_KIND)===F.JOB_SALVAGE?'К судну':get(F.JOB_KIND)===F.JOB_SHUTTLE?'К складу':'К терминалу'
const jobRiskLabel=rating=>rating>0?'Риск '+'◆'.repeat(rating):'Риск неясен'
function jobSummary(get){
  const kind=get(F.JOB_KIND),uid=get(F.JOB_GOAL),district=jobDistrict(get)
  if(get(F.JOB_RETURNING))return {task:'Сдать заказ',place:storyPlace(uid),terms:''}
  const name=storyPlace(uid)
  const venue=site=>name+' · '+(district>=0?urbanAreas[district][0]:site)
  const rounds=get(F.JOB_DURATION)
  switch(kind){
    case F.JOB_HUNT:return {task:'Перехватить '+name,place:'У порта '+storyPlace(get(F.JOB_NEAR)),terms:'вернуть маяк · '+get(F.JOB_SIZE)+' чел.'}
    case F.JOB_RAID:return {task:'Налёт на базу пиратов',place:patrol.den(uid&255)+' · порт '+storyPlace(get(F.JOB_CLIENT)),terms:'отключить узел связи'}
    case F.JOB_DELIVERY:{
      const product=get(F.JOB_PRODUCT)
      const goods=['фитогель','термоткань','пенокамень','титанат','светосмолу','криосоль','фотонить','гелиодрузы']
      const cargo=get(F.JOB_MAIL)>0?'почту':product>=0?goods[product]:'семена'
      return {task:'Доставить '+cargo,place:name,terms:get(F.JOB_RELIEF)>0?'помощь +20%':get(F.JOB_PREMIUM)>0?'спрос +20%':'оплата на месте'}
    }
    case F.JOB_ARCHIVE:return {task:'Забрать звёздный архив',place:name,terms:'возврат в порт '+storyPlace(get(F.JOB_CLIENT))}
    case F.JOB_DOWNLOAD:return {task:'Скопировать журнал смены',place:venue(get(F.JOB_SITE)===F.DECK?'Отсек станции':'Грузовой квартал'),
      terms:'удержать '+rounds+' раунд'+(rounds<5?'а':'ов')}
    case F.JOB_SHUTTLE:return {task:'Вывезти фильтры на челноке',place:venue('Склад'),terms:'взлёт до конца '+rounds+'-го раунда'}
    case F.JOB_SHIFT:return {task:'Вывести рабочих из цеха',place:venue('Ремонтный цех'),terms:'запустить подъёмник'}
    case F.JOB_SALVAGE:return {task:'Снять детали с сухогруза',place:venue('«Иней»'),terms:salvageChoice(get)}
    case F.JOB_URBAN:return {task:urbanTasks[district],place:venue(),terms:'удержать пульт'}
  }
}
function jobHeader(panel,add,icon,issuer,rating,task,place){
  add(panel,'div','jobSeal',icon+'<span>'+issuer+'</span><span class="risk">'+jobRiskLabel(rating)+'</span>')
  add(panel,'h3','jobHeading',task)
  add(panel,'p','jobPlace',place)
}
const jobEvents=['Заказ принят','Предложение отклонено','Условия улучшены','Условия прежние','Переговоры сорваны',
  'Победа в бою','Отступление','Маяк у вас','Архив на борту','Заказ оплачен','Заказ отменён','Заказ провален','Архив отдан порту','Данные получены','Контейнер на борту','Смена спасена','Трофеи на борту','Район под контролем','Узел связи отключён']
function jobEntry(i,get){
  const val=k=>get(k,i)
  const signed=n=>(n>0?'+':'')+String(n).replace('.',',')
  const money=val(F.JOB_EVENT_CREDITS),fame=val(F.JOB_EVENT_FAME),standing=val(F.JOB_EVENT_RELATION)
  const event=val(F.JOB_EVENT)
  return jobEvents[event]+(money?' · '+(event===F.JOB_CANCELED?'−':'+')+money+' кр.':'')+
    (fame?' · Известность '+signed(fame):'')+(standing?' · Доверие порта '+signed(standing):'')
}
// The signed grade is part of the price. It stays fixed even after a
// detour, while the route planner can show a different estimate ahead.
function jobRisk(get){
  const level=get(F.JOB_RATING),local=ground.satellite(get(F.JOB_CLIENT))
  if(get(F.JOB_KIND)===F.JOB_HUNT)return ''
  if(get(F.JOB_KIND)===F.JOB_RAID){
    const watch=get(F.JOB_SIZE)/get(F.JOB_WAVES)
    return 'На посту '+watch+' чел. После тревоги прибудет ещё '+(get(F.JOB_SIZE)-watch)+'. Отключение · '+get(F.JOB_DURATION)+' раунда.'
  }
  if(get(F.JOB_KIND)===F.JOB_URBAN)return 'Противник · '+get(F.JOB_SIZE)+' чел. Удержите пульт до конца раунда.'
  if(get(F.JOB_KIND)===F.JOB_SHIFT)return 'Цех · два этажа. Пираты в цехе — '+get(F.JOB_SIZE)+' чел.'
  if(get(F.JOB_KIND)===F.JOB_SALVAGE)return salvageBudget(get)
  if(get(F.JOB_KIND)===F.JOB_SHUTTLE)return 'Охрана · '+get(F.JOB_SIZE)+' чел. Взлёт до конца '+get(F.JOB_DURATION)+'-го раунда.'
  if(get(F.JOB_KIND)===F.JOB_DOWNLOAD)return 'Охрана · '+get(F.JOB_SIZE)+' чел. в '+get(F.JOB_WAVES)+' волнах.'
  if(!get(F.JOB_ROUTE_GRADED))return 'Условия старого договора сохранены. Сверьте риск по карте.'
  if(!local&&get(F.JOB_KIND)===F.JOB_ARCHIVE)
    return ['','На подлёте к портам спокойно.','У портов возможны встречи с пиратами.','На подлёте к порту вероятен перехват.'][level]
  if(local)return ['','Прямая дуга проходит вдали от стай.','По пути можно встретить стаю.','Прямая дуга пересекает территорию стаи.'][level]+
    (level>1?' При погоне смените курс или выберите «Обойти».':'')
  return ['','На прямом пути пока спокойно.','У трассы замечены пираты. Возможен перехват.',
    'На прямом пути вероятен перехват пиратами.'][level]+
    (level>1?' При сигнале выберите точку в стороне от курса.':'')
}
// Both the on-board journal and port use live roster checks from the core.
// Only the first missing condition competes for space on a folded board.
function jobProgress(get,compact=false){
  const level=get(F.JOB_GRADE)
  if(level<0)return ''
  const wave=get(F.JOB_WAVE),next=get(F.JOB_NEXT_WAVE)
  const fleet=(wave?'Патрули пополняют экипажи на базах и проверяют соседние трассы. ':'')+
    (next>0?'Следующее пополнение с '+next+'-го дня.':'Базы набирают полные экипажи.')+
    ' У цели принятого заказа состав сохранится.'
  let title='Открыты все рейсы',body=''
  if(get(F.JOB_NEXT_PAY)>0){
    const fame=get(F.JOB_RENOWN),power=get(F.JOB_STRENGTH),ready=get(F.JOB_READY_COUNT)
    const seats=get(F.JOB_NEXT_SEATS),requirements=[]
    if(power<get(F.JOB_NEXT_STRENGTH))requirements.push('сила '+power+'/'+get(F.JOB_NEXT_STRENGTH)+' · найм или повышение')
    if(ready<get(F.JOB_NEXT_COUNT))requirements.push('в строю '+ready+'/'+get(F.JOB_NEXT_COUNT)+' с защитой от '+get(F.JOB_NEXT_ARMOR))
    if(get(F.JOB_NEXT_WARD))requirements.push('установите лазарет')
    if(read(F.ROSTER_LIMIT)<seats)requirements.push('нужно '+seats+' места на борту')
    if(fame<get(F.JOB_NEXT_FAME))requirements.push('известность '+fame+'/'+get(F.JOB_NEXT_FAME))
    const mail=level<get(F.JOB_REQUIRED)
    title=(mail?'Для груза вместо почты':'Дальше · доставка +'+get(F.JOB_NEXT_PAY)+'%')+' · '+
      (compact?requirements.join(' · '):requirements[0])
    body='<p>Условия для более дорогих рейсов на орбите · известность '+fame+'/'+get(F.JOB_NEXT_FAME)+
      ', сила '+power+'/'+get(F.JOB_NEXT_STRENGTH)+'.'+(get(F.JOB_NEXT_WARD)?' Установите лазарет.':'')+
      (seats?' Нужно '+seats+' места на борту.':'')+'</p>'+
      '<p>Готовы в строю · '+ready+'/'+get(F.JOB_NEXT_COUNT)+'. У каждого должны быть шлем и костюм с общей защитой от '+get(F.JOB_NEXT_ARMOR)+
      ', рабочий модуль и хотя бы половина здоровья. Проверьте заряды, ремонт и временные травмы.</p>'+
      '<p>Силу дают до 12 лучших бойцов, включая резерв. Известность растёт за победы и рейсы, на рассвете теряется до 3.</p>'+
      '<p>Из-за пиратов заказчики повышают требования к охране грузов. Почту можно возить с любой командой.</p>'
  }
  if(compact)return '<span class="jobRoad">'+title+'</span>'
  return '<details class="jobRoad"><summary>'+title+'</summary>'+body+'<p>'+fleet+'</p></details>'
}
function jobJournal(){
  const get=(key,i=-1)=>game.readGame(F.JOB,i,key)
  const goal=get(F.JOB_GOAL),events=get(F.JOB_EVENTS)
  const story=storyRead(F.STORY_ACTIVE)
  let html=(story<0?'':storyJournal(story))+oreLog()
  const entries=storyReceipts()
  if(goal<0&&!events&&!entries.length&&!html)
    html+='<strong>Заказы в портах</strong><p>Выберите планету или станцию. По прибытии нажмите «Стыковка» или D.</p>'
  if(goal>=0&&story<0){
    const {task,place}=jobSummary(get)
    html+='<strong>Заказ · '+task+'</strong><p>'+place+' · Система '+atlas.name(goal>>16)+
      ' · К выплате '+get(F.JOB_DUE)+' кр.</p>'
    if(get(F.JOB_KIND)===F.JOB_HUNT&&!get(F.JOB_RETURNING))html+='<p>'+huntTrip(get)+'</p>'
    if(jobUsesPad(get))html+='<p>'+padTrip(get)+'</p>'
    if(get(F.JOB_SETTLEMENT))html+='<p>'+debtContract(get(F.JOB_SETTLEMENT))+'</p>'
    if(!get(F.JOB_RETURNING))html+='<p>При выдаче · '+jobRiskLabel(get(F.JOB_RATING))+' '+jobRisk(get)+'</p>'
    if(!atlas.flying&&!journey.pending())
      html+='<section><button data-chart="jobGoal">На карте</button><button data-chart="jobRoute">'+
        (jobUsesPad(get)?padAction(get):get(F.JOB_ACTION)===F.JOB_LAND&&get(F.JOB_KIND)===F.JOB_RAID?'Высадиться':get(F.JOB_ACTION)>0?'В порт':'Вылететь')+'</button></section>'
  }
  for(let i=0;i<events;i++)entries.push({day:get(F.JOB_EVENT_DAY,i),text:jobEntry(i,get)})
  html+=reputation.journal()+jobProgress(get)
  if(entries.length){
    html+='<details class="jobHistory"><summary>Журнал заказов · Известность '+get(F.JOB_RENOWN)+'</summary>'
    for(const entry of entries.sort((a,b)=>b.day-a.day))html+='<p>День '+entry.day+' · '+entry.text+'</p>'
    html+='</details>'
  }
  return html
}

function jobRoute(){
  if(tactical||journey.pending()||atlas.flying||read(F.PORT_OPEN))return
  const get=chartOrder
  const uid=get(F.JOB_GOAL)
  if(uid<0){
    const desk=get(F.JOB_RAID_PORT)
    if(desk<0)return
    choose(desk&255)
    if(ship(F.PAUSED)&&ship(F.UNDERWAY))pause()
    return
  }
  journal(false)
  const star=uid>>16,id=uid&255
  if(jobUsesPad(get)){
    if(ground.active){
      if(!ground.local(uid)||get(F.JOB_RETURNING)){
        if(!ground.change())return
        if(get(F.JOB_ACTION)===F.JOB_CLAIM)return journey.dock('portOrders')
        return
      }
      if(get(F.JOB_ACTION)===F.JOB_LAND){
        if(!journey.land(get(F.JOB_ID)))note('Для высадки нужен боеспособный отряд и место на складе.')
        return
      }
      if(!read(F.CAN_DEPART))return note('Для вылета проверьте состав и склад.')
      const point=padPoint(get)
      const changed=game.act(F.COURSE,...point.map(q=>Math.round(q*1e6)))
      if(!changed&&!ship(F.UNDERWAY))return
      if(!changed&&!ship(F.PAUSED)){ground.overview(uid,point);return}
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
      journey.changeCourse()
      return
    }
    if(!get(F.JOB_RETURNING)&&star===read(F.SYSTEM_ID)&&id===read(F.DOCKED)){
      atlas.close()
      if(ground.change())ground.overview(uid,padPoint(get))
      return
    }
  }
  if(ground.active&&get(F.JOB_KIND)>=F.JOB_DOWNLOAD&&!get(F.JOB_RETURNING)&&!ground.change())return
  if(ground.active&&!ground.local(uid)&&!ground.change())return
  if(star!==read(F.SYSTEM_ID)){
    if(!atlas.active)atlas.toggle()
    atlas.select(star)
    atlas.depart()
    return
  }
  home()
  const raid=get(F.JOB_KIND)===F.JOB_RAID&&!get(F.JOB_RETURNING)
  if(raid&&get(F.JOB_ACTION)===F.JOB_LAND){
    if(!journey.land(get(F.JOB_ID)))note('Для высадки нужен боеспособный отряд и место на складе.')
    return
  }
  if(get(F.JOB_ACTION)>0)return journey.dock("portOrders")
  if(!read(F.CAN_DEPART))return note('Вылет недоступен. Проверьте состав и склад.')
  if(raid||(uid>>8&255)===F.SIGNAL){
    if(game.act(F.COURSE,Math.round(get(F.JOB_X)*1000),Math.round(get(F.JOB_Z)*1000),0))journey.changeCourse()
  }else if((uid>>8&255)===F.FLEET){
    if(game.readGame(F.FLEET,id,F.FLEET_VISIBLE))journey.pursue(id)
    else{
      const changed=game.act(F.COURSE,Math.round(get(F.JOB_X)*1000),Math.round(get(F.JOB_Z)*1000),0)
      if(changed)journey.changeCourse()
      note('Дождитесь патруля у базы и выберите «Догнать».')
    }
  }else if(ground.local(uid))return choose(ground.sites.find(s=>s.uid===uid).id)
  else if(ground.satellite(uid)){
    if(read(F.DOCKED)!==ground.planetOf(uid))choose(ground.planetOf(uid))
    else if(ground.change())return choose(ground.sites.find(s=>s.uid===uid).id)
    else return
  }else choose(id)
  if(ship(F.PAUSED))pause()
}

function jobCompass(){
  const button=$('jobRoute'),text=$('jobDestination')
  const get=chartOrder
  let previous=-1,world=-1,lastEvent='',returning=0,lastStory=-1,lastPhase=-1
  button.onclick=jobRoute
  return function sync(){
    const uid=get(F.JOB_GOAL),id=get(F.JOB_ID)
    const story=storyRead(F.STORY_ACTIVE),phase=storyRead(F.STORY_PHASE)
    const event=[story,phase,id,uid,get(F.JOB_ACTION),get(F.JOB_EVENTS),game.readGame(F.JOB,0,F.JOB_EVENT),get(F.JOB_RENOWN)].join('.')
    if(event!==lastEvent){revision=-1;lastEvent=event}
    if(previous>0&&id<0&&world===read(F.WORLD_SEED)&&game.readGame(F.JOB,0,F.JOB_EVENT)===F.JOB_FAILED)
      note('Заказ провален. Известность −75, отношения −20.')
    if(id===previous&&id>0&&!returning&&get(F.JOB_RETURNING)&&get(F.JOB_KIND)===F.JOB_HUNT)
      note('Маяк у вас. Вернитесь в порт '+atlas.localName(uid>>16,uid&255)+' за оплатой.')
    if(world===read(F.WORLD_SEED)&&lastStory>=0){
      if(story===lastStory&&phase!==lastPhase){
        if(story===F.STORY_CONVOY&&phase===F.STORY_HOME_B)note('Фильтры у вас. Мара ждёт в порту '+storyPlace(uid)+'.')
        if(story===F.STORY_ECHO&&lastPhase===F.STORY_SCAN)note('Запись принята. Доставьте её в студию · '+storyPlace(uid))
      }else if(story<0&&storyRead(F.STORY_PHASE,lastStory)===F.STORY_LOST)note('Связь потеряна. Заказ сорван.')
    }
    lastStory=story;lastPhase=phase
    returning=get(F.JOB_RETURNING)
    world=read(F.WORLD_SEED)
    previous=id
    const desk=uid<0?get(F.JOB_RAID_PORT):-1
    button.hidden=uid<0&&desk<0||journey.pending()||atlas.flying||game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
    if(button.hidden)return
    if(desk>=0){
      const line='Заказ на налёт · '+storyPlace(desk)
      if(text.textContent!==line)text.textContent=line
      button.title='База разведана. Вернитесь в порт '+storyPlace(desk)+' за заказом на налёт.'
      return
    }
    const star=uid>>16,n=uid&255,action=get(F.JOB_ACTION)
    const hunt=(uid>>8&255)===F.FLEET
    const remote=star!==read(F.SYSTEM_ID)
    const signal=(uid>>8&255)===F.SIGNAL
    const raid=hunt&&get(F.JOB_KIND)===F.JOB_RAID
    const label=remote?atlas.name(star):raid?patrol.den(n):signal?'Зонд «Эхо»':hunt?patrol.vessel(n):ground.portName(uid)
    if(jobUsesPad(get)){
      const onboard=ground.local(uid)&&!returning
      const area=oreTracking()?mineName():urbanAreas[jobDistrict(get)][0]
      const target=onboard?area:ground.active?ground.name(0):label
      const verb=action===F.JOB_CLAIM?'Сдать заказ':padAction(get)
      const line=verb+' · '+target+(action===F.JOB_CLAIM?' · '+get(F.JOB_DUE)+' кр.':'')
      if(text.textContent!==line)text.textContent=line
      button.title=(oreTracking()?'Добыча иридия':jobSummary(get).task)+' · '+area+' · '+line
      return
    }
    const verb=ground.active&&!ground.local(uid)?(forecast(-1,F.CAN_ASCEND)?'На орбиту':'К столице'):
      !ground.active&&ground.satellite(uid)&&!remote&&read(F.DOCKED)===ground.planetOf(uid)?'Спуск':remote?'Перелёт':
      signal?'К сигналу':story>=0&&action>0?storyAction(story):action===F.JOB_LAND?jobLanding(get):action===F.JOB_CLAIM?'Сдать заказ':action===F.JOB_COLLECT?'Забрать архив':
      raid?'К базе':hunt?game.readGame(F.FLEET,n,F.FLEET_VISIBLE)?'Догнать':'К базе':get(F.JOB_RETURNING)?'За оплатой':'К цели'
    const risk=story>=0?storyRead(F.STORY_RISK):get(F.JOB_RATING)
    const grade=risk>0&&!action?' · '+'◆'.repeat(risk):''
    const line=verb+' · '+label+(action===F.JOB_CLAIM?' · '+get(F.JOB_DUE)+' кр.':grade)
    if(text.textContent!==line)text.textContent=line
    const hint=(story>=0?storyScene(story).task:jobSummary(get).task)+' · '+line+(grade&&story<0&&!hunt?' · Оценка при выдаче — '+jobRisk(get):'')
    if(button.title!==hint)button.title=hint
  }
}

function jobNeed(get){
  const reason=get(F.JOB_NEED)
  switch(reason){
    case F.NEED_BEACON:return 'У причала замечен патруль с украденным маяком.'
    case F.NEED_RAID:return 'Патруль '+patrol.vessel(get(F.JOB_TARGET)&255)+' мешает рейсам. База разведана.'
    case F.NEED_MAIL:return 'Письма ждут отправки. Для груза нужна дополнительная охрана.'
    case F.NEED_RELIEF:return 'После войны не хватает материалов для '+['','строек','временных укрытий','полевых больниц'][get(F.JOB_WAR_STATE)]+'.'
    case F.NEED_MATERIAL:return 'Получатель ищет сырьё для местного производства.'
    case F.NEED_STOCK:return 'У причала есть партия для пополнения запасов соседнего порта.'
    case F.NEED_RELAY:return 'У старого узла Ирт сверяют списки пропавших после войны.'
    case F.NEED_RECORDS:return 'При обстрелах потеряны списки экипажей.'
    case F.NEED_REGISTER:return 'Поселению нужны копии записей из столицы.'
    case F.NEED_MISSING:return 'После налётов семьи ищут пропавших на трассе.'
    case F.NEED_WRECK:return 'После войны докам нужны детали с брошенных судов.'
    case F.NEED_PARTS:return 'Мастерские ищут узлы для ремонта судов.'
    case F.NEED_LIFT:return 'Пираты отрезали смену от подъёмника.'
    case F.NEED_SIGNAL:return 'На подступах пираты. Пропала связь с рабочей сменой.'
    case F.NEED_WARD:return 'Без сменных мембран клиника останется без чистой воды.'
    case F.NEED_FILTERS:return 'Пираты перекрыли доступ к запасу фильтров.'
    default:return ''
  }
}
function jobAftermath(get){
  const state=get(F.JOB_WAR_STATE),kind=get(F.JOB_KIND)
  if(state<0)return ''
  if(!state)return ''
  const need=['','строек','временных укрытий','полевых больниц'][state]
  if(kind===F.JOB_DELIVERY)return get(F.JOB_RELIEF)?'Груз нужен для '+need+'.':''
  const area=['','Восстановление','Разорение','Опустошение'][state]
  const reason=kind===F.JOB_ARCHIVE?'поиск архивов в пострадавших портах':
    kind===F.JOB_HUNT||kind===F.JOB_RAID?'охрану трасс у бывшего фронта':
    kind===F.JOB_SALVAGE?'запчасти для ремонта доков':'работу без прикрытия местной охраны'
  return area+' · +'+get(F.JOB_WAR_RATE)+'% к ставке за '+reason+'.'
}

function jobsUI({core,game,commit,route,scout}){
  const readJob=(key,i=-1)=>core.readGame(F.JOB,i,key)
  const number=n=>String(n).replace('.',',')
  const factor=n=>n.toFixed(2).replace('.',',')
  const icons=[
    'M16 1l4 10 9 4-9 4-4 12-4-12-9-4 9-4ZM10 7a10 10 0 0 0-5 5m22 0a10 10 0 0 0-5-5M6 20l5 5m15-5-5 5M16 10v11',
    'M4 9l12-6 12 6v14l-12 6-12-6Zm0 0 12 7 12-7M16 16v13M10 6l12 6v7l-4 2v-7L6 8',
    'M16 2l12 7v14l-12 7-12-7V9Zm0 5 7 9-7 9-7-9Zm0 0v18m-7-9h14M4 9l5 7-5 7m24-14-5 7 5 7',
    'M5 4h22v17H5z M16 8v9m-5-5 5 5 5-5M9 21l-4 7h22l-4-7M12 25h8',
    'M3 16h26v12H3z M9 16v12m14-12v12m-10-6h6M16 13V2m-5 5 5-5 5 5M3 12l5-6m21 6-5-6',
    'M5 3v26m22-26v26M3 8h26M3 24h26M16 12v8m-4-4 4-4 4 4M10 27h12',
    'M4 23 14 13Q11 3 21 3l-4 5 6 6 5-4q0 10-10 7L8 28zM7 23l2 2',
    'M4 23h24l-3-15H7zM11 18l5-6 5 6M16 12v15M4 27h24',
    'M8 29h16M11 29l5-15 5 15M13 24h6M16 14v-4M11 6a7 7 0 0 0 0 10m10 0a7 7 0 0 0 0-10M7 2a13 13 0 0 0 0 18m18 0a13 13 0 0 0 0-18'
  ]
  const icon=i=>'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+icons[i]+'"/></svg>'
  const client=uid=>ground.portName(uid)
  const detail=storyPlace
  const entry=i=>jobEntry(i,readJob)
  // The sign and the board share a single source of available offers.
  function offers(){
    const items=[]
    for(const i of jobOffers)if(readJob(F.JOB_ID,i)>0)items.push({job:i})
    for(const i of storyIds)if(storyRead(F.STORY_OFFERED,i)===1)items.push({story:i})
    return items
  }
  function preview({job,story}){
    if(story!==undefined)return storyOffer(story)
    const get=key=>readJob(key,job),total=get(F.JOB_TOTAL)
    const summary=jobSummary(get)
    if(job===F.JOB_HUNT&&get(F.JOB_HUNT_TICKS)>0)summary.terms=get(F.JOB_SIZE)+' чел. · '+huntTrip(get,true)
    if(jobUsesPad(get))summary.terms=padDistance(get)+' · '+flightTime(get(F.JOB_PAD_TICKS))
    return {...summary,icon:icon(job),risk:get(F.JOB_RATING),amount:total,pay:total+' кр.'}
  }
  let selected=-1,picked=-1,mode='',lastJob=-1,lastKind=-1,portKey='',host,scrollTop=0
  function reset(){
    selected=picked=-1
    mode=''
    scrollTop=0
  }
  function back(){
    if(mode)mode=''
    else if(picked>=0&&storyRead(F.STORY_ACTIVE)<0)picked=-1
    else if(selected>=0)selected=-1
    else return false
    $('portNotice').textContent=''
    render(host)
    return true
  }
  function goal(){
    const story=storyRead(F.STORY_ACTIVE)
    if(story>=0)return storyAction(story)+' · '+storyPlace(storyRead(F.STORY_GOAL))
    const action=readJob(F.JOB_ACTION)
    if(jobUsesPad(readJob)&&!readJob(F.JOB_RETURNING))return padAction(readJob)+' · '+jobLanding(readJob)
    return (action===F.JOB_CLAIM?'Сдать заказ':action===F.JOB_LAND?'Высадиться':jobSummary(readJob).task)+' · '+readJob(F.JOB_DUE)+' кр.'
  }
  function render(container){
    host=container
    const current=readJob(F.JOB_ID),active=current>0
    const key=[game(F.WORLD_SEED),game(F.SYSTEM_ID),game(F.GROUND_PLANET),game(F.DOCKED),game(F.WORLD_DAY)].join('.')
    const finished=portKey===key&&lastJob>0&&!active
    if(portKey!==key||current!==lastJob)reset()
    const justShift=finished&&lastKind===F.JOB_SHIFT
    portKey=key;lastJob=current;lastKind=readJob(F.JOB_KIND)
    container.textContent=''
    $('portScroll').scrollTop=0
    const add=(parent,tag,style,html)=>{
      const el=portElement(parent,tag,style)
      if(html)el.innerHTML=html
      return el
    }
    function button(parent,style,label,handler){
      const b=add(parent,'button',style,label)
      b.type='button';b.onclick=handler
      return b
    }
    const root=add(container,'section','jobDesk')
    const change=next=>{mode=next;$('portNotice').textContent='';render(container)}
    const select=id=>{picked=id;change('')}
    const story=storyRead(F.STORY_ACTIVE)
    if(mode==='mine')return mineDesk(root,commit,route)
    if(mode==='factions'){
      $('portBack').textContent=active||picked>=0||selected>=0?'← К условиям':'← К заказам'
      $('portService').textContent='Фракции'
      add(root,'div','repOverview',reputation.overview())
      return
    }
    if(story>=0)picked=story
    if(!active&&picked>=0){
      if(storyRead(F.STORY_FINISHED,picked))mode=''
      return storyPanel(picked,{root,add,button,commit,route,mode,change,select})
    }
    const available=active?[]:offers()
    if(!available.some(item=>item.job===selected))selected=-1
    const history=readJob(F.JOB_EVENTS)
    const receipt=finished&&history>0
    const list=!active&&selected<0
    $('portBack').textContent=mode?'← К условиям':active||list?'← В порт':'← К заказам'
    $('portService').textContent=active?'Мой заказ':list?'Заказы':'Условия'
    if(list){
      const bar=add(root,'div','jobStats','<span>По риску ↑ · '+available.length+'</span><span>Известность <b>'+readJob(F.JOB_RENOWN)+
        '</b></span><span>Доверие порта <b>'+number(readJob(F.JOB_RELATIONS))+'</b></span>')
      bar.title='Доверие порта · 50 из 100 в начале рейса'
      if(oreRead(F.ORE_OFFER)>=0||oreRead(F.ORE_SITE)>=0||oreRead(F.ORE_CARGO)>0)
        button(bar,'mineLink',oreTracking()?'◆ Рудник':'Рудник',()=>change('mine'))
      reputation.link(button,bar,change)
      const block=reputation.blocked()
      if(block)add(root,'p','jobSituation',block)
      if(readJob(F.JOB_GRADE)>=0)add(root,'div','jobTrack',jobProgress(readJob,true))
      if(receipt)add(root,'div','jobReceipt',entry(0))
      if(readJob(F.SHIFT_WORKSHOP)===1)add(root,'p','jobReward','Цех работает. Местные запчасти снизили цену ремкомплектов на 25%.')
      if(readJob(F.SHIFT_MASTER)>=0&&receipt&&justShift)
        add(root,'p','jobReward','Мастер Янка в экипаже. В команде можно выбрать ему место в строю.')
      if(debtRead(F.STORY_PHASE)===F.STORY_END_B&&(receipt||debtRead(F.DEBT_BALANCE)))add(root,'p','jobSupply',debtAccount())
      else if(debtRead(F.STORY_PHASE)===F.STORY_END_A&&debtRead(F.STORY_HERE))add(root,'p','jobReward',debtContact())
      const supplied=[1,2].filter(i=>readJob(F.JOB_SUPPLIED,i)===1)
      if(supplied.length){
        const label=supplied.length===2?'Оба заказа выполнены':supplied[0]===F.JOB_ARCHIVE?'Архив доставлен':'Груз доставлен'
        add(root,'p','jobSupply',label+'. Проверьте соседние города. Здесь ждут снабжения на '+readJob(F.JOB_SUPPLY_DAY)+
          '-й день. Поставку ускорит доставка груза или звёздного архива между столицей и портом за пределами планеты.')
      }else if(!available.length)add(root,'p','jobBody','Сейчас свободных заказов нет. Сводку обновляют на рассвете.')
      if(!ground.active&&core.readGame(F.TILE,game(F.DOCKED),F.WAR_STATE)===F.WAR_DEVASTATED)
        add(root,'p','jobSupply',core.readGame(F.TILE,game(F.DOCKED),F.STATION)?
          'Станция держит склады открытыми. Больницу эвакуировали.':
          'Цех, больница и склады закрыты. Терминалы отключены.')
      const board=add(root,'nav','jobList')
      board.setAttribute('aria-label','Предложения порта')
      const rows=available.map(item=>({...item,...preview(item)}))
      rows.sort((a,b)=>(a.risk>0?a.risk:Infinity)-(b.risk>0?b.risk:Infinity)||b.amount-a.amount)
      for(const row of rows){
        const {job,story,icon,task,place,terms,risk,pay}=row
        const employer=story===undefined?factions.job(job):factions.story(story)
        const why=story===undefined?jobNeed(key=>readJob(key,job)):''
        const caption=icon+'<span>'+task+'<small><span class="repSource">'+reputation.identity(employer)+'</span> · '+place+(terms?' · '+terms:'')+
          '</small>'+(why?'<small class="jobNeed">'+why+'</small>':'')+'</span>'+
          '<span class="risk">'+jobRiskLabel(risk)+'</span><b>'+pay+'</b><i aria-hidden="true">›</i>'
        const choice=button(board,'jobChoice',caption,()=>{
          scrollTop=$('portScroll').scrollTop
          if(story!==undefined)return select(story)
          selected=job
          change('')
        })
        if(story!==undefined)choice.setAttribute('data-story',story)
        else choice.setAttribute('data-job',job)
      }
      const tip=readJob(F.JOB_TIP_PORT)
      if(tip>=0){
        const kind=readJob(F.JOB_TIP_KIND)
        const work=['','доставить груз','забрать архив','скопировать журнал','вывезти фильтры','вывести рабочих','снять детали']
        const task=kind===F.JOB_DELIVERY&&!ground.active&&readJob(F.JOB_GRADE)<readJob(F.JOB_REQUIRED)?'доставить почту':work[kind]
        add(root,'p','jobTip','<b>'+client(tip)+'</b> · По последней сводке там просят '+task+'.')
      }
      $('portScroll').scrollTop=scrollTop
    }else{
      const panel=add(root,'article','jobSheet')
      const get=k=>readJob(k,active?-1:selected)
      const order=get(F.JOB_ID),kind=get(F.JOB_KIND),action=get(F.JOB_ACTION),returning=!!get(F.JOB_RETURNING)
      const uid=get(F.JOB_TARGET),issuer=get(F.JOB_CLIENT),size=get(F.JOB_SIZE)
      const submit=act=>()=>{
        mode=''
        if(!commit(F.JOB_ORDER,act,order))change('error')
      }
      const download=kind===F.JOB_DOWNLOAD,shuttle=kind===F.JOB_SHUTTLE
      const shift=kind===F.JOB_SHIFT,salvage=kind===F.JOB_SALVAGE
      const street=kind===F.JOB_URBAN,raid=kind===F.JOB_RAID
      const district=jobDistrict(get),{task,place:address}=jobSummary(get)
      jobHeader(panel,add,icon(kind),'Заказчик · '+client(issuer),get(F.JOB_RATING),task,address)
      const why=!active&&jobNeed(get),relief=why&&get(F.JOB_NEED)===F.NEED_RELIEF
      if(why)add(panel,'p',relief?'jobNeed jobSituation':'jobNeed',why)
      if(kind===F.JOB_HUNT&&!returning)add(panel,'p','jobFlight',huntTrip(get))
      reputation.order(add,button,panel,change,active?-1:selected,get)
      if(jobUsesPad(get)&&!returning)add(panel,'p','jobFlight',padTrip(get)+' Обратно — в столицу и на орбиту.')
      const n=size+(size===1?' пират':size<5?' пирата':' пиратов')
      const base=kind===F.JOB_HUNT?get(F.JOB_HIDEOUT):-1
      const hideout=base<0?'':((base>>8)&255)===F.SIGNAL?
        'на прииске в поясе «'+chart.regions[base&255]+'»':'на складе в порту '+client(base)
      const place=hideout?'У базы ищите маяк '+hideout+'. Здесь можно подойти скрытно. Вдали от базы маяк на борту.':
        'Ищите маяк на борту.'
      const body=raid?(returning?
        'База '+patrol.den(get(F.JOB_TARGET)&255)+' замолчала. Новый патруль отсюда не выйдет. Сдайте отчёт в порту '+detail(issuer)+'.':
        'Летите к базе. На борту встаньте на бирюзовый гекс узла связи и нажмите «Отключить». Держите пост в конце каждого раунда. '+
        'Без связи пираты покинут этот маршрут. При отступлении база уцелеет, заказ сорвётся.'):
        jobUsesPad(get)&&!returning?(shuttle?
        'Заберите фильтры на бирюзовом гексе. Вызовите челнок. Через раунд он будет на месте. Верните носителя и весь отряд в зону взлёта.':
        'Займите бирюзовый гекс терминала и нажмите «Подключить». Копирование идёт, пока в конце раунда на точке стоит ваш боец. Отступление сорвёт заказ.'):
        street?(returning?urbanAreas[district][3]+' Сдайте заказ диспетчеру порта.':
        urbanAreas[district][2]+' Цель — '+urbanAreas[district][1].toLowerCase()+'. В конце раунда на бирюзовом гексе должен стоять ваш боец. Отступление сорвёт заказ.'):
        shift?shiftDescription(get,returning):salvage?salvageDescription(get,returning):shuttle?(returning?'Фильтры на борту. Передайте опечатанный контейнер смене порта '+detail(issuer)+'.':
        '«У нас воды на одну смену. Верните последние мембраны для очистки». '+
        'Встаньте на гекс контейнера, заберите его и вызовите челнок. Он прибудет в следующем раунде. '+
        'Соберите носителя и всех оставшихся на поле бойцов в бирюзовой зоне. Можно улететь при живой охране.'):
        download?(returning?'Копия сменного журнала на борту. Передайте её диспетчеру в порту '+detail(issuer)+'.':
        '«Мы потеряли связь со сменой. В журнале остались координаты их челнока». '+
        'Займите бирюзовый гекс терминала и нажмите «Подключить». Удерживайте точку в конце каждого раунда. '+
        'Если отойдёте, копирование приостановится. При 100% отряд уйдёт с данными, даже если враги уцелеют. Отступление сорвёт заказ.'):
        returning?(kind===F.JOB_HUNT?'Маяк у вас. «Слышу вас. Впервые за месяц без помех». ':'Архив на борту. В полях карты — сотни имён пропавших. ')+'Сдайте заказ в порту '+detail(issuer)+'.':
        kind===F.JOB_HUNT?'В патруле '+n+'. '+
          (get(F.JOB_OFFER_GRADE)<0?'«Пираты ведут суда на камни нашим же маяком». ':place+' При абордаже бой начнётся сразу. Если нас догонят на маршруте, под ударом окажется наш корабль. '+
            (hullStatus(F.HULL_SURRENDER)?'':'Сдадим палубу — потеряем корабль. '))+
          'Верните маяк в порт '+detail(issuer)+'. При отступлении заказ будет сорван.':
        action===F.JOB_CLAIM?'«Уже прогрели почву. Слышите, как гудит купол?» Передайте семена получателю.':
        kind===F.JOB_DELIVERY?'«После заморозков у нас осталась одна живая теплица». Доставьте контейнер с семенами. Получатель оплатит рейс на месте.':
        action===F.JOB_COLLECT?'«Заберёте карты — в следующий туман мы потеряем ещё один корабль». Отдать архив местным или отвезти заказчику?':
        '«Мой сын исчез на старом фарватере. В архиве должны быть отметки о пропавших». Заберите карты и привезите их в порт '+detail(issuer)+'.'
      const product=get(F.JOB_PRODUCT),mail=get(F.JOB_MAIL)>0
      add(panel,'p','jobBody',mail?(action===F.JOB_CLAIM?'Передайте письма получателю.':
        'У трасс усилились патрули. Чтобы доверить вам груз, порт требует больше охраны. Пока доставьте письма.') : product<0?body:
        (action===F.JOB_CLAIM?'Передайте груз получателю.':'Доставьте груз. Получатель оплатит рейс на месте.')+
        ' '+commodityNames[product]+(get(F.JOB_PREMIUM)?' · за высокий спрос +20% к ставке.':'.'))
      const trace=active&&storyNext(kind)
      if(trace)add(panel,'p','jobSituation',trace)
      const note=!relief&&jobAftermath(get)
      if(note&&!returning)add(panel,'p','jobSituation',note)
      if(district>=0&&!returning){
        const role=get(F.JOB_DISTRICT_ROLE)
        const guard=role>0?raiderTitles[role][0]+' '+raiderTitles[role][3]+' ':''
        const pin=shuttle?'Контейнер':'Терминал'
        const hint=street?'Пираты · '+size+' чел.':district===7?
          pin+' на 43-м этаже. '+(shuttle?'Вернитесь с грузом на 41-й.':'Поднимитесь по жёлтым лестницам.'):
          pin+' · '+urbanAreas[district][1]+'.'
        add(panel,'p','jobBudget',hint+' '+guard)
      }
      if((shift||salvage||raid)&&!returning)add(panel,'p','jobBudget',jobRisk(get))
      else if(shuttle&&!returning){
        const deadline=get(F.JOB_DURATION)
        add(panel,'p','jobBudget','Охрана · '+size+' чел. Вызов до конца '+(deadline-1)+'-го раунда. Взлёт до конца '+deadline+
          '-го. Опоздание, отступление или потеря отряда сорвут заказ.')
      }else if(download&&!returning){
        const interval=get(F.JOB_INTERVAL)
        const delay=interval===1?'раунд':interval+' раунда'
        add(panel,'p','jobBudget','Копирование · '+get(F.JOB_DURATION)+' раунд'+(get(F.JOB_DURATION)<5?'а':'ов')+
          '. Охрана · '+size+' чел. Первая волна войдёт при подключении, '+
          (get(F.JOB_WAVES)===2?'вторая через '+delay:'ещё две с интервалом в '+delay)+'.')
      }else if(!street&&kind!==F.JOB_HUNT&&action===F.JOB_NONE&&!returning)
        add(panel,'p','jobHelp',(active?'При выдаче · ':'')+jobRisk(get))
      if(get(F.JOB_OFFER_GRADE)>=0){
        const local=ground.satellite(issuer),rate=get(F.JOB_TARIFF)
        const cargo=street||shift||salvage||shuttle||download||raid?'Оплата за выполнение':mail?'Почта · сила '+get(F.JOB_SIGNED_STRENGTH):local?'Местный заказ':kind===F.JOB_HUNT?'Награда за цель':rate===100?'Базовая ставка':'Ставка +'+(rate-100)+'%'
        add(panel,'p','jobReward',cargo+' · Известность +'+get(F.JOB_GAIN)+' при сдаче')
        if(!active&&get(F.JOB_JUMP_TICKS)>0){
          const ticks=2*get(F.JOB_JUMP_TICKS),days=ticks/forecast(-1,F.DAY_TICKS)
          add(panel,'p','jobBudget','Прыжки туда и обратно · '+flightTime(ticks)+' без подлётов. Минимум '+
            Math.floor(2*read(F.ROSTER_COUNT)*days)+' провизии и '+Math.floor(days)*read(F.DAILY_PAY)+' кр. на оклады.')
        }else if(!active&&kind===F.JOB_DELIVERY&&local===!!ground.active){
          const id=local?ground.sites.find(s=>s.uid===uid)?.id:uid&255
          if(id>=0)add(panel,'p','jobBudget','Прямой путь · '+flightTime(forecast(id,F.DURATION))+' · '+
            forecast(id,F.FOOD_USED)+' провизии · '+forecast(id,F.PAYROLL)+' кр. на оклады')
        }
      }
      const money=add(panel,'div','jobPrice')
      for(const [label,k] of [[active?'Получено':'Аванс',F.JOB_ADVANCE],['При сдаче',F.JOB_DUE],['Всего',F.JOB_TOTAL]])
        add(money,'span','',label+'<b>'+get(k)+' кр.</b>')
      if(get(F.JOB_SETTLEMENT))add(panel,'p','jobSupply',debtContract(get(F.JOB_SETTLEMENT)))
      const blocked=salvage&&returning&&action===F.JOB_CLAIM&&salvagePayoff(panel,get,
        (a,b=order,c=0)=>commit(F.JOB_ORDER,a,b,c))
      const controls=add(panel,'div','jobControls')
      const primary=(caption,handler)=>button(controls,'jobMain',caption,handler)
      const alt=(caption,handler)=>button(controls,'',caption,handler)
      const explain=message=>add(panel,'p','jobHelp',message)
      if(mode==='cancel'||mode==='decline'||mode==='donate'){
        const cancel=mode==='cancel',donate=mode==='donate'
        const refund=get(F.JOB_REFUND)
        const terms=refund<0?'Аванс остаётся у вас.':'Из казны вернётся заказчику '+refund+' кр.'+
          (refund<get(F.JOB_ADVANCE)?' Остаток простят.':'')
        if(cancel&&shift&&returning)explain('Рабочие и мастер вернутся в цех. Оплаты не будет.')
        explain(cancel?'Известность −100. Доверие порта заказчика −10. '+terms:
          donate?'Местный порт +15. Известность −200, доверие порта заказчика −100. Доплаты не будет.':
          'Порт снимет объявление. Штрафа нет.')
        primary('Назад',()=>change(''))
        alt(cancel?'Отменить заказ':donate?'Отдать архив':'Отклонить',submit(cancel?F.JOB_CANCEL:donate?F.JOB_DONATE:F.JOB_DECLINE))
      }else if(mode==='talk'){
        if(get(F.JOB_ADVANCE))primary('Увеличить аванс',submit(F.JOB_EARLY))
        alt('Поднять плату',submit(F.JOB_MORE))
        explain('За каждую просьбу доверие порта −0,5. Повторный торг может сорвать сделку.')
      }else if(active){
        if(shift&&action===F.JOB_CLAIM){
          primary('Вернуть смену в цех',submit(F.JOB_CLAIM))
          alt('Взять мастера',submit(F.JOB_SHIFT_HIRE)).disabled=!get(F.SHIFT_CAN_HIRE)
          if(!get(F.SHIFT_CAN_HIRE))explain('Для мастера нет места. Освободите койку или верните смену в цех.')
        }else if(action===F.JOB_CLAIM)primary('Сдать за '+get(F.JOB_DUE)+' кр.',submit(F.JOB_CLAIM)).disabled=blocked
        else if(action===F.JOB_LAND){
          const land=primary('Высадиться',submit(F.JOB_LAND))
          land.disabled=!game(F.CAN_DEPART)
          if(land.disabled)explain('Для высадки нужен боеспособный отряд и место на складе.')
        }else if(action===F.JOB_COLLECT){
          primary('Забрать архив',submit(F.JOB_COLLECT))
          alt('Оставить в порту',()=>change('donate'))
        }else{
          primary(jobUsesPad(get)?padAction(get):'Вылететь к цели',()=>route(false))
          alt('На карте',()=>route(true))
        }
        if(action!==F.JOB_COLLECT)alt('Отменить заказ',()=>change('cancel'))
      }else{
        primary('Принять заказ',submit(F.JOB_ACCEPT))
        alt('Торг',()=>change('talk'))
        if(kind===F.JOB_HUNT&&get(F.JOB_SCOUT)>=0){
          const point=[F.JOB_SCOUT_X,F.JOB_SCOUT_Z].map(k=>Math.round(get(k)*1000))
          const survey=alt('На разведку',()=>scout(point))
          survey.disabled=!game(F.CAN_DEPART)
          survey.dataset.scout=''
          explain('Можно вылететь без договора. Засеките базу и вернитесь в порт за заказом на налёт, пока патруль мешает рейсам.')
        }
        alt('Отказаться',()=>change('decline'))
      }
      if(!active&&!get(F.JOB_ADVANCE))explain(raid?'Вся сумма при сдаче отчёта в этом порту.':'При отрицательной известности вся сумма выплачивается при сдаче.')
      if(mode==='error')explain('Сделка недоступна. Проверьте текущее предложение.')
      const math=add(panel,'details','jobMath')
      add(math,'summary','','Расчёт оплаты и опасности')
      if(product>=0&&!ground.satellite(issuer))add(math,'p','',mail?'Плата за почту зависит от расстояния и силы команды при подписании. Почта не пополняет склады.':
        'Груз пополняет склады в обоих портах. Следующую партию этот заказчик отправит другому покупателю.')
      add(math,'p','','Основа '+get(F.JOB_BASE)+' кр. × ставка '+factor(get(F.JOB_RATE))+' × опасность '+
        factor(get(F.JOB_DANGER_PAY))+' × известность '+factor(get(F.JOB_FAME_PAY))+'. Переговоров — '+get(F.JOB_TALKS)+'.')
      if(salvage)add(math,'p','','Условия фиксируются при подписании.')
      else if(street||download||shuttle||shift||raid)add(math,'p','','Плата зависит от силы охраны. Условия фиксируются при подписании.')
      else if(kind!==F.JOB_HUNT)add(math,'p','',(get(F.JOB_ROUTE_GRADED)?'Риск прямого пути входит в цену. ':'')+'После принятия заказа оплата сохраняется при любом маршруте.')
      else add(math,'p','','Сила при расчёте '+get(F.JOB_SIGNED_STRENGTH)+', сейчас '+readJob(F.JOB_STRENGTH)+'. Множитель опасности '+factor(get(F.JOB_DIFFICULTY))+
        '. Бюджет '+factor(get(F.JOB_BUDGET))+'. Учитываются до 12 сильнейших, включая резерв.')
    }
  }
  return {render,back,reset,goal,count:()=>offers().length}
}
