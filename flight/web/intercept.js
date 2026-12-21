// Display projections only. The scanner, steering, contact, side masks,
// previous outcomes and the pending battlefield all come from the campaign.
const raiderTitles=[
  ['Пират','Меняет модуль, если его теснит отряд.'],
  ['Страж','Отвлекает противников от раненых союзников и стрелков.'],
  ['Обходчик','Заходит сбоку к стрелкам. Против брони применяет «Фазу».'],
  ['Дозорный','Предпочитает дистанцию от четырёх гексов. Вблизи использует контактный навык.'],
  ['Часовой','Предпочитает удерживать позицию.'],
  ['Громила','Старается оглушить тех, кто ещё не ходил в этом раунде.'],
  ['Дуэлянт','Выбирает раненых. В окружении готовит ответ на промах.'],
  ['Наводчик','Ищет линию без помех. На дальней дистанции выбирает фокус.'],
  ['Капитан','Сосредотачивает огонь на бойцах с половиной здоровья и меньше.'],
  ['Проходчик','Применяет «Скол», если у цели осталось хотя бы 30 единиц брони корпуса.',F.MINE_CHIP,'повреждает броню корпуса.'],
  ['Стивидор','Старается вытянуть стрелков и бойцов в стойке. Занятый гекс на пути или «Бастион» помешают стяжке.',F.PORT_HAUL,'подтягивает бойца с двух гексов.'],
  ['Бортэлектрик','Выбирает бойцов в стойке и уставших, у которых впереди ход. Вблизи меняет модуль.',F.DECK_TRIP,'снимает «Заслон» или «Реверс».'],
  ['Голос','Целится в плотный строй. Разведите бойцов хотя бы на два гекса, чтобы звук не задел соседей.',F.IRT_CHORD],
  ['Ткач','Тянет в строй Ирт стрелков и бойцов в стойке. Закройте промежуток или включите «Бастион».',F.IRT_SNARE],
  ['Страж','Ставит «Заслон» возле противника. Выбирает для оглушения тех, кто ещё не ходил.',F.IRT_BASH]
]
function raiderHabit(speciality,kind){
  if(kind>=F.MOD_FAN&&kind<=F.MOD_BEAM)return 'Выбирает сектор, где можно задеть нескольких противников, не зацепив своих.'
  if(speciality===F.RAIDER_GUARD){
    if(kind===F.MOD_GUARD)return 'Вблизи противника включает «Заслон», чтобы прикрыть соседей.'
    if(kind===F.MOD_TICK)return 'Сдвигает тех, кто теснит раненого союзника или мешает стрелку.'
  }
  if(speciality===F.RAIDER_SENTRY){
    if(kind===F.MOD_PIKE)return 'Держит позицию. Предпочитает делать «Выпад» через союзника.'
    if(kind===F.MOD_FORK)return 'Держит позицию. Если шлем слабее корпуса, выбирает «Пик».'
  }
  return raiderTitles[speciality][1]
}
const raiderNames=['Веста','Торн','Кай','Вея','Кряж','Сова','Мираж','Лис','Зола','Штиль','Скат','Иней']
function irtName(id,seat){
  const first=['Аш','Эр','Эй','Ул','Кэ','Ри','Ха','Ти','Иш','Со','Ка','Нэ']
  const suffix=['рил','хан','эй','ар','ти','им','нэ','са','ун','ши','ил','ит']
  const n=game.readGame(F.FLEET,id,F.FLEET_IRT_NAME0+seat)
  return n<0?'Ирт':first[Math.floor(n/12)]+suffix[n%12]
}
function irtAboard(){
  const id=game.readGame(F.FLEET,-1,F.FLEET_PENDING)
  return id>=0&&game.readGame(F.FLEET,id,F.FLEET_BOARDING)===1?id:-1
}
const engagement=key=>game.readGame(F.ENCOUNTER,0,key)
function engagementReport(){
  const result=engagement(F.EN_LAST_RESULT)
  if(result<=F.NAV_LIVE)return ''
  const rival=['«Веспер»','«Стриж»','«Аргос»','«Игла» Ирт','«Мантия» Ирт'][engagement(F.EN_LAST_ENEMY)]
  const title=['','','Цель уничтожена','Корабль потерян','Отрыв','Абордаж','Контакт потерян'][result]
  const lost=engagement(F.EN_LAST_LOST),loot=engagement(F.EN_LAST_LOOT),cost=engagement(F.EN_LAST_REPAIR)
  return '<strong>Схватка · День '+engagement(F.EN_LAST_DAY)+'</strong><p>'+title+'. Противник · '+rival+
    '. Корпус '+engagement(F.EN_LAST_BEFORE)+' → '+engagement(F.EN_LAST_AFTER)+'/100.'+
    (engagement(F.EN_LAST_WORN)?' Повреждено узлов · '+engagement(F.EN_LAST_WORN)+'.':'')+
    (cost?' Ремонт после схватки · '+cost+' кр.':'')+
    (loot>=0?' Трофей · '+itemNames[loot]+'.':'')+
    (lost===1?' Маяк потерян. Заказ сорван.':lost===2?' Фильтры конвоя потеряны.':'')+'</p>'
}
function interception(){
  const ships=['Ворон','Набат','Грач','Иней','Стужа','Кречет','Призрак','Сирин','Клин','Морок','Чиж','Коршун','Кондор']
  const bases=['Пустошь','Колокол','Утёс','Мгла','Кратер','Осколок','Ярус','Рубеж','Отмель','Омут','Закуток','Створ','Сухой док']
  const vessel=id=>'«'+(ships[id]??('Борт '+id))+'»'
  const den=id=>'«'+(bases[id]??('Форт '+id))+'»'
  const get=(id,key)=>game.readGame(F.FLEET,id,key)
  const contracted=id=>get(id,F.FLEET_CONTRACT)>=0
  const pending=()=>get(-1,F.FLEET_PENDING)
  const positions=new Map()
  const marker=new Map()
  const beacons=new Map()
  const dialog=$('boardingNotice'),alert=$('pirateContact')
  const irt=irtRadio(get,set)
  let selected=-1,radioSignals=0
  const visitors=()=>!tactical&&!journey.pending()&&!roster.open()&&read(F.GROUPS)>0
  function set(id,value){
    if($(id).textContent!==value)$(id).textContent=value
  }
  function followTarget(id){
    if(id<0||!visitors())return
    journal(false)
    if(!journey.pursue(id))return
    if(!ground.active&&!visible(camera.project(...craft())))home()
    follow=true
    if(ship(F.PAUSED))pause()
  }
  $('pirateTrack').onclick=()=>followTarget(selected)
  dialog.oncancel=e=>e.preventDefault()
  $('boardingCrew').onclick=()=>{
    if(!dialog.open)return
    dialog.close()
    roster.show(F.VOYAGE,{contact:true,equipment:true})
  }
  $('boardingAvoid').onclick=()=>{
    if(!dialog.open||!ground.active||!game.act(F.AVOID,0,0,0))return
    dialog.close()
    if(ship(F.UNDERWAY)&&ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    journey.pauseChanged()
    last=undefined
    update()
  }
  $('openNaval').onclick=()=>{
    if(!dialog.open||!menu||!game.act(F.OPEN_NAVAL,0,0,0))return
    dialog.close()
    menu.engage()
  }
  $('boardingStart').onclick=()=>{
    if(!dialog.open)return
    dialog.close()
    if(!journey.intercept())note('Не удалось начать бой.')
  }
  function broadcast(id){
    if(journey.pending()||atlas.flying)return
    if(atlas.active)atlas.close()
    if(ground.active||get(id,F.FLEET_VISIBLE)===1)return followTarget(id)
    if(!irt.type(id)&&get(id,F.FLEET_STRENGTH)<7)return
    journal(false)
    if(!game.act(F.COURSE,Math.round(get(id,F.FLEET_BEACON_X)*1000),Math.round(get(id,F.FLEET_BEACON_Z)*1000),0))return
    home()
    journey.changeCourse()
    if(ship(F.PAUSED))pause()
    if(irt.type(id))return note('Курс на базу Ирт '+irt.base(id)+' · При сигнале выберите «Вызвать»')
    note('Курс на базу '+den(id)+' · При сигнале выберите «Догнать»')
  }
  function targets(){
    if(!campaign||!atlas.enabled||journey.pending()||atlas.flying||!read(F.ROSTER_COUNT))return ''
    let html='',signals=''
    for(let i=0;i<read(F.GROUPS);++i){
      if(irt.type(i)){signals+=irt.entry(i);continue}
      if(!ground.active&&get(i,F.FLEET_RESULT)!==F.ONGOING)continue
      const size=get(i,ground.active?F.FLEET_SIZE:F.FLEET_STRENGTH)
      if(size<(ground.active?5:7))continue
      const title=ground.active?faunaName(get(i,F.FLEET_SPECIES)):den(i)
      const track=ground.active||get(i,F.FLEET_VISIBLE)===1
      html+='<button class="patrolSignal" data-band="'+i+'"><b>'+title+' ×'+size+'</b><span>'+
        (track?'Догнать':'К базе')+' →</span><small>'+get(i,F.FLEET_REWARD)+' опыта до дележа</small></button>'
    }
    const choir=signals?'<strong class="irtTitle">Хор Ирт</strong><p>Ирт обитают в туманностях. С войны их дозоры не доверяют людям. Узнают корабли по ритму двигателя. Бирюзовые маяки отмечают их базы.</p>'+signals:''
    const report=engagementReport()
    if(!html)return report+choir
    return report+choir+'<strong class="huntTitle">'+(ground.active?'Большие стаи':'Маяки пиратских баз')+'</strong><p>'+
      (ground.active?'По сигналу вожака можно догнать стаю. При встрече доступен обход.':
      'Курс ведёт к базе. В поле зрения догоните патруль. Для дальних баз нужен опытный отряд.')+'</p>'+html
  }
  const metric=n=>String(Number(n.toFixed(2))).replace('.',',')
  function veil(){
    const part=k=>game.readGame(F.RIG,F.PW_CLOAK,F.RIG_POWER+k)
    const field=k=>game.readGame(F.CLOAK,F.PW_CLOAK,k)
    const grade=part(F.PW_CLASS),health=part(F.PW_CONDITION),chance=field(F.CLOAK_CHANCE)
    const need=part(F.PW_LIMIT),supply=field(F.CLOAK_SUPPLY)
    const power='нужно '+metric(need)+' из '+metric(supply)+' МВт'
    const status=!grade?'Модуль маскировки снят':!health?'Маскировка сломана':
      !chance?'Не хватает питания · '+power:
      rigCodes[part(F.PW_MODEL)]+' '+rigGrades[grade]+' · состояние '+metric(health)+'% · '+power
    return {chance,status}
  }
  function contact(id){
    if(menu&&engagement(F.EN_RESULT)>F.NAV_IDLE)return menu.engage()
    const alien=irt.type(id)
    if(alien&&!get(id,F.FLEET_BOARDING))return irt.contact(id)
    if(dialog.open)return
    const site=get(-1,F.FLEET_SITE),where=get(-1,F.FLEET_LOCATION)
    const far=menu&&engagement(F.EN_CAN_FIGHT)===1
    const quiet=read(F.INFILTRATION)===1
    const title=ground.active?'Встреча · '+names[ground.planet]:
      quiet&&site===F.SURFACE?'Склад · '+names[where]:
      quiet&&site===F.ASTEROID?'Прииск · «'+chart.regions[where]+'»':site===F.SURFACE?'Высадка · '+names[where]:
      site===F.ASTEROID?'Пояс «'+chart.regions[where]+'»':'Абордаж · Борт №'+where
    set('boardingTitle',title)
    $('boardingAvoid').hidden=!ground.active
    set('enemyGroup',ground.active?'Стая':factions.name(factions.fleet(id))||'Пираты')
    const trace=site===F.SURFACE?'Патруль вернулся на склад.':site===F.ASTEROID?'Патруль ушёл на прииск.':'Маяк на борту.'
    const bounty=quiet||site===F.DECK&&get(id,F.FLEET_CONTRACT)>0
    const origin=bounty?'Цель заказа · '+vessel(id)+'. '+trace:
      (contracted(id)?'Цель заказа · ':'Корабль ')+vessel(id)+' с базы '+den(id)+'.'
    set('boardingOrigin',ground.active?faunaEncounter(id):origin+(site===F.DECK?' Бой начнётся сразу.':''))
    const local=raiderTitles[get(-1,F.FLEET_SPECIALIST)]
    set('boardingSpecialist',local?.[2]?local[0]+' · «'+abilityNames[local[2]]+'» '+local[3]:'')
    if(alien){
      const own=game.readGame(F.HULL,-1,F.HULL_DEFENDING)
      const model=game.readGame(F.HULL,-1,F.HULL_ID)
      const ship=shipNames[model]
      const spaces=[['Батареи','Привод','Трюмы'][model]]
      if(game.readGame(F.HULL,F.QUARTERS,F.MODULE_INSTALLED))spaces.push('каюты')
      if(game.readGame(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED))spaces.push('лазарет')
      const intruder=irt.vessel(id)
      set('boardingTitle',own?'Оборона · '+ship:'Абордаж · '+intruder)
      set('boardingOrigin',(own?'Ирт с корабля '+intruder+(far?' идут на абордаж. ':' прорвались на вашу палубу. '):
        far?'Цель абордажа — корабль Хора. ':'Ваш отряд переходит на корабль Хора. ')+(own?spaces.join(', '):
          get(id,F.FLEET_IRT)===F.IRT_NEEDLE?'Две ветви резонатора':'Кольцо колыбелей')+'. Бой начнётся сразу.')
      const hints=['Голос бьёт по плотному строю','Ткач притягивает бойцов','Страж оглушает щитом']
      const posts=Array.from({length:6},(_,i)=>get(id,F.FLEET_IRT_ROLE0+i))
      set('boardingSpecialist',hints.filter((_,i)=>posts.includes(i+1)).join('. ')+'.')
    }
    const xp=get(id,F.FLEET_REWARD)
    set('boardingBounty',xp>0?'Базовая награда · до '+xp+' опыта на отряд':'')
    $('boardingApproach').hidden=!quiet
    dialog.setAttribute('aria-describedby','boardingOrigin boardingSpecialist '+(quiet?'boardingApproach ':'')+'boardingHull boardingRisk')
    renderHullWarning(site)
    $('openNaval').hidden=$('approachNaval').hidden=!far
    $('boardingStart').hidden=far&&!!alien
    $('boardingStart').disabled=false
    set('boardingStart','Начать бой')
    if(far){
      const distance=navalDistance(engagement(F.EN_DISTANCE))
      const model=['корвет','курьер','транспорт','разведчик Ирт','страж Ирт'][engagement(F.EN_RIVAL)]
      const goal=engagement(F.EN_OBJECTIVE)
      set('boardingBounty',xp>0?'Победа на палубе · до '+xp+' опыта на отряд':'')
      if(!alien){
        const {chance,status}=veil()
        set('boardingTitle',vessel(id)+' · '+model)
        set('boardingOrigin',(bounty?trace:'База '+den(id)+'.')+' Нас ещё не заметили.')
        set('boardingStart','Скрытная стыковка · '+chance+'%')
        $('boardingStart').disabled=!chance
        set('dockingField',status)
        $('dockingField').classList.toggle('unavailable',!chance)
      }
      $('dockingField').hidden=!!alien
      const choice=alien?'Ирт знают наши координаты. ':
        'При успехе сразу вступим в открытый бой на палубе. При неудаче или атаке начнётся бой кораблей. '
      set('navalRisk',choice+'Начальная дистанция '+distance+'. Потеря судна завершит рейс.'+
        (goal===1?' Для возврата маяка нужен абордаж. Отрыв или уничтожение цели сорвёт заказ.':
         goal===2?' Нужен абордаж. При отрыве или уничтожении цели потеряем фильтры.':''))
      dialog.setAttribute('aria-describedby',dialog.getAttribute('aria-describedby')+(alien?'':' dockingField')+' navalRisk')
    }
    if(!far&&engagement(F.EN_OBJECTIVE)===2&&storyRead(F.STORY_STAGE)===F.STORY_STAGE_FILTERS){
      set('boardingTitle','Абордаж · '+vessel(id))
      set('boardingOrigin','Заберите футляр из пиратского трюма и вернитесь к шлюзу. С 5-го раунда фильтры начнут портиться.')
    }
    set('boardingAllies',String(read(F.CREW_COUNT)))
    set('boardingEnemies',String(get(id,F.FLEET_SIZE)))
    drag?.cancel()
    hover=-1
    spin=0
    dialog.showModal()
    $(far&&(alien||$('boardingStart').disabled)?'openNaval':'boardingStart').focus()
  }
  function update(){
    const active=visitors()
    const id=active?pending():-1
    if(id<0&&dialog.open)dialog.close()
    if(!active||id>=0){
      alert.hidden=true
      if(id>=0)contact(id)
      return
    }
    const tracking=get(-1,F.FLEET_TRACK)
    const [x,z]=craft()
    if(ground.active){
      alert.classList.remove('irt')
      set('pirateTrack','Догнать')
      selected=-1
      for(let i=0;i<read(F.GROUPS);i++){
        if(get(i,F.FLEET_STATE)===F.HUNTING)selected=i
        if(i===tracking){selected=i;break}
      }
      alert.hidden=selected<0
      if(selected<0)return
      const chase=tracking===selected
      set('pirateName',(chase?'Догоняем · ':'Преследует · ')+faunaRoster(selected))
      set('pirateOrder',chase?'Смените курс, чтобы отменить погоню':ship(F.PAUSED)?'Пауза · Смените курс или продолжите путь':'При встрече можно обойти стаю')
      $('pirateTrack').hidden=chase
      $('pirateTrack').title='Сблизиться со стаей'
      alert.setAttribute('aria-label','Стая')
      return
    }
    // The journal switches between the base and a live hail as the
    // radio signal rises or fades, even without a new flight log entry.
    let signals=0
    for(let i=0;i<read(F.GROUPS);i++)if(get(i,F.FLEET_VISIBLE)===1&&irt.type(i))signals|=1<<i
    if(signals!==radioSignals){radioSignals=signals;revision=-1}
    let nearest=Infinity
    selected=-1
    for(let i=0;i<read(F.GROUPS);i++){
      if(get(i,F.FLEET_VISIBLE)!==1||get(i,F.FLEET_STATE)===F.GOING_HOME)continue
      const d=Math.hypot(get(i,F.FLEET_X)-x,get(i,F.FLEET_Z)-z)
      if(i===tracking){selected=i;break}
      if(contracted(i)&&tracking<0){selected=i;break}
      if(d<nearest){selected=i;nearest=d}
    }
    alert.hidden=selected<0
    if(selected<0)return
    const chase=get(selected,F.FLEET_STATE)===F.HUNTING
    const trackingThis=selected===tracking
    if(irt.type(selected)){
      alert.classList.add('irt')
      alert.setAttribute('aria-label','Сигнал Хора Ирт')
      const status=trackingThis?'Сближение':chase?'Перехват':irt.clear(selected)?'Свободный проход':''
      set('pirateName',factions.name(factions.fleet(selected))+' · '+irt.vessel(selected)+' ×'+get(selected,F.FLEET_SIZE)+
        (status?' · '+status:''))
      set('pirateOrder',trackingThis?'Смените курс, чтобы отменить вызов':(ship(F.PAUSED)?'Пауза · ':'')+'База '+irt.base(selected)+' · '+(irt.clear(selected)?'Ваш ритм знаком':'Ирт ждут ответа'))
      set('pirateTrack','Вызвать')
      $('pirateTrack').hidden=trackingThis
      $('pirateTrack').title='Сблизиться и выйти на связь с Хором Ирт'
      return
    }
    alert.classList.remove('irt')
    set('pirateTrack','Догнать')
    $('pirateTrack').title='Следовать за кораблём, пока он в поле зрения'
    alert.setAttribute('aria-label','Сигнал пиратов')
    const heading=chase?'Нас преследует':trackingThis?'Догоняем':contracted(selected)?'Цель заказа':'Замечен корабль'
    const n=get(selected,F.FLEET_SIZE)
    const pursuit=reputation.get(F.REP_PURSUIT)
    const detail=chase?(pursuit?'Рейдеры ускорились на '+pursuit+'% · при сближении бой':'Нас заметили · при сближении начнётся бой кораблей'):
      ship(F.PAUSED)?'Пауза · Для обхода смените курс на карте':'В пределах видимости'
    const faction=factions.name(factions.fleet(selected))
    set('pirateName',heading+' '+vessel(selected)+' · '+(faction?faction+' ×'+n:n+(n===1?' пират':n<5?' пирата':' пиратов')))
    const critical=!trackingThis&&!hullStatus(F.HULL_SURRENDER)&&hullStatus(F.HULL_HP)>0
    set('pirateOrder',critical?'Уходите от погони. При сдаче палубы потеряем корабль.':detail)
    if(menu&&!chase&&(trackingThis||!critical)&&get(selected,F.FLEET_DETECTION)>=0){
      const range=get(selected,F.FLEET_DETECTION),distance=Math.hypot(get(selected,F.FLEET_X)-x,get(selected,F.FLEET_Z)-z)
      const {chance,status}=veil()
      const warning=(chance?'Маскировка':status)+' · обнаружат с '+metric(range)+' ед.'
      set('pirateOrder',(trackingThis?'До цели '+metric(distance)+' ед. · ':ship(F.PAUSED)?'Пауза · ':'')+warning)
      alert.title=status+' · Смена курса отменит погоню'
    }else alert.title=''
    // The bounty already has a persistent 'Догнать' action on the chart.
    $('pirateTrack').hidden=trackingThis||contracted(selected)
  }
  function label(key,position,caption,used,base,alien=false){
    let el=marker.get(key)
    if(!el){
      el=document.createElement('span')
      el.className=base?'campTag':'shipTag'
      $('marks').append(el)
      marker.set(key,el)
    }
    el.classList.toggle('irtTag',alien)
    const [x,y]=position
    const d=Math.max(21,camera.zoom*(ground.active?.55:alien?base?1.48:1.2:base?1.18:1.04)+15)
    const choices=[y-d,y+d]
    if(alien&&y>H*.4875)choices.reverse()
    const b=choices.find(v=>v>155&&v<H-(W<586?160:106)&&
      !used.some(([a,h,r,w=r])=>Math.abs(x-a)<w+54&&Math.abs(v-h)<r+13))
    el.hidden=!b||x<55||x>W-55
    if(el.hidden)return
    if(el.textContent!==caption)el.textContent=caption
    el.style.left=x+'px'
    el.style.top=b+'px'
    used.push([x,b,17,54])
  }
  function labels(used){
    for(const el of marker.values())el.hidden=true
    positions.clear()
    beacons.clear()
    if(!visitors())return
    const n=read(F.GROUPS)
    if(!ground.active)for(let i=0;i<n;i++)if(irt.type(i)){
      const rect=(a,b,factor)=>used.push([...camera.project(get(i,a),get(i,b)),Math.max(14,camera.zoom*factor)])
      if(get(i,F.FLEET_BASE)===1)rect(F.FLEET_BEACON_X,F.FLEET_BEACON_Z,1.36)
      if(get(i,F.FLEET_VISIBLE)===1)rect(F.FLEET_X,F.FLEET_Z,1.14)
    }
    for(let i=0;i<n;i++)if(get(i,F.FLEET_VISIBLE)===1){
      const xy=ground.active?ground.project([F.FLEET_X,F.FLEET_Y,F.FLEET_Z].map(k=>get(i,k)),.38):
        camera.project(get(i,F.FLEET_X),get(i,F.FLEET_Z))
      if(ground.active){
        if(!xy[2]||!visible(xy))continue
        positions.set(i,xy)
        if(xy[2]>14||get(i,F.FLEET_SIZE)>=7||get(i,F.FLEET_STATE)===F.HUNTING||i===get(-1,F.FLEET_TRACK))
          label(i,xy,faunaLabel(i),used,false)
        continue
      }
      const leaving=get(i,F.FLEET_STATE)===F.GOING_HOME
      if(!leaving)positions.set(i,xy)
      if(irt.type(i))label(i,xy,'Ирт '+irt.vessel(i)+' ×'+get(i,F.FLEET_SIZE),used,false,true)
      else label(i,xy,leaving?'Уходит':(contracted(i)?'◆ ':'')+vessel(i)+' ×'+get(i,F.FLEET_SIZE),used,false)
      used.push([...xy,14])
    }
    if(ground.active)return
    for(let i=0;i<n;i++){
      if(irt.type(i)){
        const xy=camera.project(get(i,F.FLEET_BEACON_X),get(i,F.FLEET_BEACON_Z))
        beacons.set(i,xy)
        label('b'+i,xy,'Ирт '+irt.base(i),used,true,true)
        continue
      }
      const members=get(i,F.FLEET_STRENGTH)
      if(members>=7&&get(i,F.FLEET_RESULT)===F.ONGOING){
        const xy=camera.project(get(i,F.FLEET_BEACON_X),get(i,F.FLEET_BEACON_Z))
        beacons.set(i,xy)
        label('b'+i,xy,den(i)+' ×'+members,used,true)
      }else if(get(i,F.FLEET_BASE)===1){
        const xy=camera.project(get(i,F.FLEET_BASE_X),get(i,F.FLEET_BASE_Z))
        label('b'+i,xy,(get(i,F.FLEET_DISABLED)===1?'Связь отключена · ':'База ')+den(i),used,true)
      }
    }
  }
  function choose(u,v){
    if(atlas.enabled&&jobHit(u,v))return true
    for(const [id,[x,y,z]] of positions){
      const el=marker.get(id)
      const tagged=el&&!el.hidden&&Math.abs(u-x)<(ground.active?54:40)&&Math.abs(v-parseFloat(el.style.top))<12
      if(!tagged&&Math.hypot(u-x,v-y)>Math.max(11,.94*(z||camera.zoom)))continue
      followTarget(id)
      return true
    }
    for(const [id,[x,y]] of beacons){
      const el=marker.get('b'+id)
      if((!el.hidden&&Math.abs(u-x)<50&&Math.abs(v-parseFloat(el.style.top))<13)||Math.hypot(u-x,v-y)<11){
        broadcast(id)
        return true
      }
    }
    return false
  }
  return {update,labels,choose,vessel,den,irt,targets,broadcast,open:()=>!!dialog.open||!!$('irtRadio').open}
}

// An explicit clash commits the encounter before the shared deployment
// dialog opens. The two diplomatic replies still bypass combat entirely.
function irtRadio(get,set){
  const radio=$('irtRadio')
  const type=id=>!ground.active&&get(id,F.FLEET_IRT)>F.IRT_NONE
  const guard=id=>get(id,F.FLEET_IRT)===F.IRT_MANTLE
  const names=['Игла','Мантия','Нить','Скат','Иней','Прилив','Отзвук',
    'Лепесток','Мгла','Кокон','Искатель','Атлас','Луч','Хранитель']
  const index=id=>2*read(F.SYSTEM_ID)+Number(guard(id))
  const vessel=id=>'«'+names[index(id)]+'»'
  const bases=['Завязь','Купол','Тихий риф','Волна','Покров','Роса','Течение',
    'Щель','Око','Семя','Прядь','Дыхание','Искра','Ореол']
  const base=id=>'«'+bases[index(id)]+'»'
  const pass=id=>get(id,F.FLEET_PASS)===1
  const clear=id=>pass(id)||(!guard(id)&&reputation.get(F.REP_PASSAGE)>0)
  const visits=id=>get(id,F.FLEET_VISITS)
  const role=['','Голос','Ткач','Страж']
  function crew(id){
    const members=[]
    for(let i=0;i<6;i++){
      const rank=get(id,F.FLEET_IRT_ROLE0+i)
      if(rank<1)continue
      const name=irtName(id,i)
      members.push('<span><b>'+name+'</b>'+role[rank]+'</span>')
    }
    return members.join('')
  }
  function entry(id){
    if(get(id,F.FLEET_RESULT)===F.VICTORY)return '<p>'+base(id)+' · '+vessel(id)+' больше не выходит на связь.</p>'
    return '<button class="patrolSignal irtBeacon" data-band="'+id+'"><b>'+base(id)+'</b><span>'+
      (get(id,F.FLEET_VISIBLE)===1?'Вызвать':'К базе')+' →</span><small>'+vessel(id)+' · '+
      (clear(id)?'Свободный проход':guard(id)?'Охрана кладки':'Разведка')+'</small></button>'
  }
  function contact(id){
    if(radio.open)return
    const accepted=pass(id),count=visits(id),called=get(id,F.FLEET_INVITED)===1
    set('irtChannel',factions.name(factions.fleet(id))+' · '+(count?'Встреча №'+(count+1):'Первый контакт'))
    set('irtShip',(guard(id)?'Страж ':'Разведчик ')+vessel(id))
    $('irtShip').title=productTip(products.IrtHull[get(id,F.FLEET_IRT)])
    set('irtOrigin',(called?'Ответ на вызов':'Перехват')+' · База '+base(id))
    set('irtMessage',accepted?'«Узнаём ваш ритм. Слышите долгий звон? Это наши дети отвечают сквозь скорлупу».':
      guard(id)?'«Двигатель заглушает биение кладки. Повторите наш ритм, и мы отличим ваш след от зова детёнышей».':
      '«Мы вплетаем пути в песню, чтобы наши дети нашли дорогу домой. Каким ритмом нам отметить ваш корабль?»')
    $('irtCrew').className=get(id,F.FLEET_SIZE)===4?'quartet':''
    $('irtCrew').innerHTML=crew(id)
    set('irtOffer',accepted?'Этот экипаж уже знает ваш сигнал. Теперь вы можете пролетать мимо его базы без остановки.':
      (clear(id)?'Разведчики уже пропускают вас. Повторите ритм для личного соглашения':'Повторите ритм, чтобы получить свободный проход у этого экипажа')+
      (read(F.DISCOVERIES)<read(F.SIGNALS)?(clear(id)?' и координат объекта разведки':' и координаты объекта разведки'):'')+'. Молчание даст пройти один раз. Хор Ирт · ответ '+
      reputation.signed(reputation.get(F.REP_PEACE))+' · конфликт '+reputation.signed(reputation.get(F.REP_CLASH))+'.')
    $('irtDecline').hidden=$('irtBreach').hidden=accepted
    set('irtRisk',accepted?'':called?'Перед высадкой на чужой борт можно маневрировать. На палубе бой начнётся сразу.':
      'Если заглушить сигнал, Ирт пойдут на абордаж. До стыковки можно маневрировать. '+hullRisk())
    set('irtClash',called?'Начать атаку':'Заглушить сигнал · Оборона')
    set('irtAccept',accepted?'Завершить связь':'Повторить ритм')
    drag?.cancel()
    hover=-1
    spin=0
    radio.showModal()
    $('irtAccept').focus()
  }
  function reply(answer){
    if(!radio.open||!game.act(answer<0?F.IRT_CLASH:F.IRT_REPLY,answer<0?0:answer,0,0))return
    radio.close()
    revision=-1
    journey.save()
    last=undefined
    update()
  }
  radio.oncancel=e=>e.preventDefault()
  $('irtClash').onclick=()=>reply(-1)
  $('irtAccept').onclick=()=>reply(1)
  $('irtDecline').onclick=()=>reply(0)
  return {type,vessel,base,pass,clear,entry,contact}
}
