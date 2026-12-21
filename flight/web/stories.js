// Port, chart and journal read the same persistent scenes. No story flags,
// rewards, choices or deadlines live in browser storage outside the snapshot.
const storyRead=(key,id=-1)=>game.readGame(F.STORY,id,key)
const storyIds=Array.from({length:F.STORY_COUNT},(_,i)=>i)
const storyData=[
  {
    title:'Ушли без огней',voice:'Мара · диспетчер',
    seal:'M3 23l8-6 7 3 11-8m-23 2 6-5 5 2m4 0 6-7m0 0v5m0-5h-5M4 27l8-5 6 3 10-7',
    open:'«Конвой шёл на посадку с фильтрами для купола. Разом погасли все четыре судна. На башне осталась запись последних секунд».',
    ask:'Запросить запись у башни',
    fork:'«Слышите шипение? Это капсулы уходят вниз. А вот и второй двигатель. Пираты увели груз. Успеете только за кем-то одним».',
    branches:['Спасти выживших','Догнать пиратов'],
    steps:['Забрать людей','Догнать пиратов'],
    lines:['«Я вывесил жёлтое одеяло на крышу. Нас девять. Если видите нас, мигните фарами».',
      '«Код контейнера совпал. Под куполом уже дышат по очереди. Если отступите, след потеряем».'],
    finals:['Люди на борту. Радист просит оставить свет в шлюзе. Ещё час назад он думал, что ослеп.',
      'В трюме нашлись фильтры и девять запечатанных писем. Мара просит не вскрывать конверты.'],
    ends:['Мара встречает девятерых по именам. Фильтры так и не нашли. Теперь каждый вечер в башне зажигают жёлтую лампу.',
      'Под куполом снова можно дышать. В зале прилёта висят девять портретов. На каждом жёлтая лента.'],
    rumours:['Башня зажгла огонь для спасённых','Фильтры работают. Девять семей ждут вестей']
  },{
    title:'Соль для спящих',voice:'Лея · врач',
    seal:'M16 3v26M5 10l22 12M5 22l22-12M10 6l6 5 6-5M10 26l6-5 6 5M3 16l7-1-2-7m21 8-7 1 2 7M8 24l2-7-7-1m26 0-7-1 2-7',
    open:'«У нас двадцать коек, а холода осталось на шесть. Купите партию криосоли на ледниках. Я попробую собрать деньги».',
    ask:'Встретить врача на ледниках',
    fork:'Лея протягивает список больных. Поверх имён загорается встречная заявка. «Архив семян заплатит больше. Без холода вымрет последний сад».',
    branches:['Охладить палату','Сберечь семена'],
    steps:['Сдать криосоль клинике','Сдать криосоль садовникам'],
    lines:['Лея считает колбы по одной. «Транспорт ждёт на площадке. Не отдавайте соль перекупщикам».',
      '«На ящике написано „груша“. Я никогда их не видел. Как думаете, они сладкие?»'],
    ends:['На всех двадцати койках погас красный свет. Лея прислала запись тихого, ровного дыхания.',
      'Хранитель прислал под стеклом первую веточку груши. Лея больше не отвечает. В эфире клиники читают имена.'],
    rumours:['Клиника сняла аварийный режим','В холодном саду распустились почки']
  },{
    title:'Лишний голос',voice:'Сев · звукорежиссёр',
    seal:'M3 15v2m4-8v14m4-17v20m5-15v10m5-18v26m4-21v16m4-12v8',
    open:'«В первой экспедиции было сорок человек. Я насчитал сорок один голос. Найдите старый зонд „Эхо“. Сверим дорожки».',
    ask:'Отнести запись в студию',
    fork:'«Слышно, как девочка просит выключить сирену. Всю жизнь нам говорили, что детей тогда вывезли. В управе готовы выкупить единственную копию».',
    branches:['Дать запись в эфир','Продать запись управе'],
    steps:['Включить поселковую антенну','Передать единственную копию'],
    lines:['«Когда загорится красная лампа, уберите руку с ключа. Пусть в этот раз она договорит».',
      '«В другой системе вас примет секретарь. Распишитесь за пустую кассету. Остальное он сделает сам».'],
    ends:['Девочка называет улицу и дом. Вечером у антенны собирается очередь. Каждый принёс фотографию.',
      'Секретарь стирает дорожку при вас. В новом издании летописи снова сорок голосов. Сев уходит со станции.'],
    rumours:['У антенны ищут родных по снимкам','Управа закрыла архив переселенцев']
  },{
    title:'Смена под землёй',voice:'Ника · горный мастер',
    seal:'M4 7h24M8 7l4 19h8l4-19M12 12l8 3-7 3 6 3-5 3M5 11l-2 6m24-6 2 6',
    open:'«Шахту закрыли лет восемь назад. Сегодня кто-то позвонил снизу. Поезжайте на пост. Там чудом уцелела лента».',
    ask:'Прослушать ленту на посту',
    fork:'«Три звука — вызов. Ответьте у клети в обратном порядке. А вот и хозяин рудника. Он заплатит за то, чтобы лента пропала».',
    branches:['Ответить у клети','Отдать ленту хозяину'],
    steps:['Подать ответный сигнал','Отдать ленту хозяину'],
    lines:['«У привода остался один пуск. Перепутаете порядок — тормоз заклинит. Дайте мне послушать ленту ещё раз».',
      '«Бухгалтерия в столице. Назовите номер смены. Не оборачивайтесь, если снова зазвонит».'],
    ends:['Клеть останавливается вровень с площадкой. Внутри старый мастер и ящик табелей. Восемь лет он ставил себе ночные смены.',
      'В столице списали подъёмник. Ника оставляет рацию на посту. По ночам там всё ещё слышно три звука.'],
    rumours:['Старый мастер требует плату за восемь лет','Пост закрыт по решению хозяина']
  },{
    title:'Пустые койки',voice:'Ива · дежурный врач',
    seal:'M3 9v19m26 0V15l-4-2H15v8m-12 3h26M3 20h26M7 16h5v4H7zM18 2v8m-4-4h8',
    open:'«Мы застелили койки, а больных отправляем домой. Ночью украли оба ящика лекарств. Маяк под крышкой ещё работает. Вернёте их?»',
    ask:'Найти ящики по сигналу маяка',
    fork:'На ящиках печать больницы. Фельдшер раздаёт ампулы больным. «Да, это я взяла. Наш посёлок вне закона. Нам бы их не продали».',
    branches:['Забрать оба ящика','Оставить один ящик','Найти новую партию'],
    steps:['Вернуть лекарства','Передать половину','Забрать резерв'],
    lines:['Фельдшер молча защёлкивает замки. Список прячет в карман. «Я сама им скажу».',
      'Ива долго молчит в трубке. «Хорошо. Оставьте ей половину. Я пока освобожу одну палату».',
      '«На станции есть резерв. Скажите, что я беру его под свою подпись. А эти ящики оставьте там, где нашли».'],
    delivery:'На новых ящиках два адреса. «Второй — для будущих поставок. Пора нанести посёлок на карту».',
    ends:['Ива велит занести оба ящика в приёмный покой. Больных вызывают с утра. В посёлке на дверь медпункта повесили цепь.',
      'В больнице открыли одну палату. Из посёлка пришёл ответ на обороте списка. «У нас тоже».',
      'На станции приняли заявку сразу на два адреса. Теперь фельдшер и Ива по утрам сверяют запасы по связи.'],
    rumours:['Больница снова принимает','Открылась одна палата','Больница получила резерв'],
    village:['Медпункт закрыт','Фельдшер открыла палату','Медпункт включили в план поставок']
  }
]
const storySigned=n=>(n>0?'+':'')+String(n).replace('.',',')
const storySeal=id=>'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+storyData[id].seal+'"/></svg>'
function storyPlace(uid){
  if(uid<0)return 'Нет цели'
  const type=uid>>8&255,star=uid>>16
  const name=type===F.SIGNAL?'Зонд «Эхо»':type===F.FLEET?patrol.vessel(uid&255):
    ground.satellite(uid)?ground.portName(uid)+' · '+atlas.localName(star,ground.planetOf(uid)):ground.portName(uid)
  return name+(star!==read(F.SYSTEM_ID)?' · '+atlas.name(star):'')
}
function storyScene(id){
  const get=key=>storyRead(key,id),story=storyData[id],p=get(F.STORY_PHASE),dest=get(F.STORY_GOAL)
  const branch=Number([F.STORY_RIGHT,F.STORY_HOME_B,F.STORY_END_B].includes(p))
  const salt=id===F.STORY_SALT,missing=salt&&get(F.STORY_SALT_LOT)<0,here=get(F.STORY_HERE)===1
  const price=get(F.STORY_PAY),a=get(F.STORY_PAY_A),b=get(F.STORY_PAY_B)
  const fees=id===F.STORY_WARDS?[a,b,get(F.STORY_PAY_C)]:[a,b]
  const low=Math.min(...fees),high=Math.max(...fees)
  const pay=(price||low+'–'+high)+' кр.'
  const scan=(dest>>8&255)===F.SIGNAL,home=p===F.STORY_HOME_A||p===F.STORY_HOME_B
  const intro=p<=F.STORY_FORK,fork=p===F.STORY_FORK&&here&&!missing
  const task=missing?'Купить 1 партию криосоли':scan?'Обследовать зонд':fork?'Выбрать, кому помочь':intro?story.ask:
    home?(branch?'Вернуть фильтры':'Высадить людей'):story.steps[branch]
  const line=fork?story.fork:home&&story.finals?story.finals[branch]:intro?(id===F.STORY_ECHO&&!scan&&p!==F.STORY_NEW?
    '«Нашёл дорожку. Увеличьте громкость. Между двумя ударами сердца кто-то произносит моё имя».':story.open):story.lines[branch]
  const stage=p===F.STORY_NEW?'Предложение':scan?'Поиск':missing?'Снабжение':fork?'Решение':home?'Возвращение':here?'На месте':intro?'На связи':'В пути'
  const scene={get,story,p,dest,branch,low,salt,missing,here,pay,task,line,stage,fork}
  if(id===F.STORY_WARDS){
    if(fork)scene.task='Решить, кому отдать лекарства'
    if(home)scene.branch=2
    if(p===F.STORY_HOME_B){
      scene.task='Передать новую партию'
      scene.line=story.delivery
    }
    if(p===F.STORY_HOME_A){
      scene.task=story.steps[2]
      scene.stage=here?'На станции':'Поиск резерва'
      scene.line=here?'Кладовщица отодвигает решётку. «Врач уже звонила. За доставку вам заплатят в больнице».':story.lines[2]
    }
  }
  if(id===F.STORY_ECHO&&get(F.STORY_STAGE)===F.STORY_STAGE_ECHO){
    scene.task='Скопировать оригинал записи'
    scene.line='Сев ждёт в студии. Займите терминал и удерживайте точку три раунда.'
    scene.fork=false
  }
  if((id===F.STORY_CONVOY||id===F.STORY_SHAFT)&&(p===F.STORY_NEW||get(F.STORY_RESULT)))return convoyScene(id,scene)
  if(id===F.STORY_ECHO)return echoScene(scene)
  if(salt||id===F.STORY_WARDS)return supplyScene(scene)
  if(id===F.STORY_DEBT)return debtScene(scene)
  return scene
}
function storyEnd(id){
  const get=key=>storyRead(key,id),p=get(F.STORY_PHASE),branch=p===F.STORY_END_C?2:Number(p===F.STORY_END_B)
  const s=storyData[id],fee=get(F.STORY_PAY),sale=get(F.STORY_RESALE),delta=get(F.STORY_CHANGE),fame=get(F.STORY_RENOWN)
  const wrong=p===F.STORY_WRONG,failed=p===F.STORY_LOST,closed=p===F.STORY_CANCELLED
  const headline=wrong?'Последний пуск':failed?'Связь потеряна':closed?'Отмена заказа':s.branches[branch]
  const captured=id===F.STORY_ECHO&&failed?get(F.STORY_RESULT):0
  const text=captured<0&&captured>=-3?'В студии удалось скопировать '+Math.floor(100*(-1-captured)/3)+'% записи. Севу не хватило данных, чтобы восстановить дорожку.':
    wrong?'Тормоз застывает на первом обороте. Из шахты доносится один короткий звонок. Больше на вызовы никто не отвечает.':
    failed?'Рейс сорван. На частоте заказчика остался только шум.':closed?'Заказ отменён. Объявление снято навсегда.':s.ends[branch]
  const rumour=wrong?'Подъёмник замер между этажами':closed||failed?'':s.rumours[branch]
  const bill=(fee?'+'+fee+' кр.':'Без выплаты')+(id===F.STORY_SALT&&sale>0?' · Продажа +'+sale+' кр.':'')+
    (delta?' · Отношения '+storySigned(delta):'')+(fame?' · Известность '+storySigned(fame):'')
  if(id===F.STORY_WARDS&&!closed&&!failed){
    const first=storyPlace(get(F.STORY_ISSUER)),second=storyPlace(get(F.STORY_FORK_SITE))
    const result=(name,beds,trust)=>name+' · '+clinicPlaces(beds)+' · доверие '+storySigned(trust)
    const receipt='+'+fee+' кр. · Известность '+storySigned(fame)+'<br>'+
      result(first,get(F.CLINIC_LOCAL_A+branch),delta)+'<br>'+
      result(second,get(F.CLINIC_REMOTE_A+branch),get(F.CLINIC_CHANGE))+
      '<br>В разделе «Отдых» на койке +'+get(F.CLINIC_BONUS)+' здоровья в час.'
    return supplyEnding(id,get,{headline,text,rumour,bill:receipt})
  }
  if(id===F.STORY_SALT||id===F.STORY_WARDS)return supplyEnding(id,get,{headline,text,rumour,bill})
  if(id===F.STORY_CONVOY||id===F.STORY_SHAFT)return convoyEnding(id,get,{headline,text,rumour,bill})
  if(id===F.STORY_ECHO||id===F.STORY_DEBT&&failed)return echoEnding(id,get,{headline,text,rumour,bill})
  if(id===F.STORY_DEBT&&!closed&&!failed)return debtEnd({headline,text,rumour,bill},branch)
  return {headline,text,rumour,bill}
}
function storyReceipts(){
  return storyIds.filter(i=>storyRead(F.STORY_FINISHED,i)>0).map(i=>{
    const end=storyEnd(i),uid=storyRead(F.STORY_GOAL,i)
    return {day:storyRead(F.STORY_FINISHED,i),text:'<b>'+storyData[i].title+'</b> · '+end.headline+
      (uid>=0?' · '+storyPlace(uid):'')+'<br>'+end.text+'<br>'+end.bill}
  })
}
const clinicPlaces=beds=>beds===1?'1 койка':beds?beds+(beds>4?' коек':' койки'):'нет мест'
function clinicNote(){
  const beds=storyRead(F.CLINIC_BEDS,F.STORY_WARDS)
  if(beds<0)return ''
  if(!beds)return 'Медпункт закрыт. Экипаж отдыхает на борту без помощи фельдшера.'
  const names=[]
  for(let i=0;i<read(F.ROSTER_COUNT);i++){
    const id=game.readGame(F.PERSON,i,F.PERSON_ID)
    if(game.readGame(F.WARD,id,F.WARD_CLINIC)>0)names.push(crewName(id))
  }
  return 'В порту для вас '+clinicPlaces(beds)+' · ещё +'+storyRead(F.CLINIC_BONUS,F.STORY_WARDS)+
    ' здоровья в час. Первыми лечат раненых с наибольшим стажем.'+
    (names.length?' Сейчас в палате — '+names.join(', ')+'.':'')
}
function storyPortNews(){
  const beds=storyRead(F.CLINIC_BEDS,F.STORY_WARDS)
  const p=storyRead(F.STORY_PHASE,F.STORY_WARDS)
  if([F.STORY_HOME_A,F.STORY_HOME_B,F.STORY_CANCELLED,F.STORY_LOST].includes(p)&&beds>0&&
     storyRead(F.STORY_HERE,F.STORY_SALT)!==1&&storyRead(F.STORY_SUPPLY_VILLAGE,F.STORY_WARDS)>0)
    return 'Рута принимает больных · '+clinicPlaces(beds)
  const ended=storyIds.filter(i=>storyRead(F.STORY_FINISHED,i)>0&&
    (storyRead(F.STORY_HERE,i)===1||(i===F.STORY_WARDS&&beds>=0&&storyRead(F.STORY_HERE,F.STORY_SALT)!==1)))
  ended.sort((a,b)=>storyRead(F.STORY_FINISHED,b)-storyRead(F.STORY_FINISHED,a))
  if(ended[0]===F.STORY_WARDS){
    const story=storyData[F.STORY_WARDS]
    const lines=storyRead(F.STORY_HERE,F.STORY_WARDS)?story.rumours:story.village
    return lines[p===F.STORY_END_A?0:p===F.STORY_END_B?1:2]+(beds?' · Отдых · '+clinicPlaces(beds):'')
  }
  return ended.length?storyEnd(ended[0]).rumour:''
}
function storyAction(id){
  const scene=storyScene(id)
  if(!scene.here)return 'Мой заказ'
  if(id===F.STORY_SHAFT&&scene.get(F.STORY_RESCUE_LOAD))return 'Сдать заказ'
  if(!scene.missing&&supplyBrief(scene.get(F.STORY_STAGE)))return 'Высадиться'
  if(scene.get(F.STORY_STAGE)===F.STORY_STAGE_ECHO||echoBrief(scene.get(F.STORY_STAGE))||convoyBrief(scene.get(F.STORY_STAGE)))return 'Высадиться'
  if(scene.missing)return 'Купить криосоль'
  if(scene.fork||scene.p===F.STORY_SCAN||id===F.STORY_WARDS&&scene.p===F.STORY_HOME_A||
     id===F.STORY_CONVOY&&scene.p===F.STORY_LEFT||id===F.STORY_SHAFT&&scene.p===F.STORY_LEFT)return 'К заказу'
  return 'Сдать заказ'
}
function storyOffer(id){
  const {get,dest,low,pay,task,missing}=storyScene(id)
  const terms=[
    'пропал конвой',missing?'за свой счёт · выкуп в порту':'соль на борту · выкуп в порту',
    'защита терминала · 3 раунда','вызов из шахты','два ящика лекарств','спор о продаже «'+debtHull()+'»'
  ]
  return {icon:storySeal(id),task,place:storyPlace(dest),terms:terms[id],risk:get(F.STORY_RISK),amount:low,pay}
}
function storyJournal(id){
  const {get,line,task,dest,here,pay,salt}=storyScene(id)
  return '<strong>Заказ · '+task+'</strong><p>'+storyPlace(dest)+' · К выплате '+pay+(salt?' и цена партии':'')+'</p>'+
    '<p>'+line+'</p>'+(here?'':'<p>'+jobRiskLabel(get(F.STORY_RISK))+'</p>')+
    (atlas.flying||journey.pending()?'':'<section><button data-chart="jobGoal">На карте</button>'+
      '<button data-chart="jobRoute">'+(here?'В порт':'Вылететь')+'</button></section>')
}
function storyPanel(id,{root,add,button,commit,route,mode,change,select}){
  const scene=storyScene(id)
  const {get,story,p,dest,branch,salt,missing,here,pay,task,line,stage,fork}=scene
  const intro=p===F.STORY_NEW,ended=p>=F.STORY_END_A
  const panel=add(root,'article','jobSheet')
  $('portBack').textContent=mode?'← К условиям':intro||ended?'← К заказам':'← В порт'
  $('portService').textContent=ended?'Итог':intro?'Условия':'Мой заказ'
  const clinic=id===F.STORY_WARDS
  const voice=clinic&&fork?'Рута · фельдшер посёлка':
    clinic&&p===F.STORY_HOME_A&&here?'Склад резерва':
    id===F.STORY_CONVOY&&p===F.STORY_LEFT?'Радист конвоя':
    salt&&p===F.STORY_RIGHT?'Хранитель семян':story.voice
  if(ended)add(panel,'h3','jobHeading',story.title)
  else jobHeader(panel,add,storySeal(id),voice,get(F.STORY_RISK),task,storyPlace(dest)+' · '+story.title)
  const controls=()=>add(panel,'div','jobControls')
  const help=text=>add(panel,'p','jobHelp',text)
  if(ended){
    const end=storyEnd(id)
    add(panel,'p','jobBody',end.text)
    add(panel,'div','jobReceipt',end.bill)
    button(controls(),'jobMain','К заказам',()=>select(-1))
    return
  }
  reputation.story(add,button,panel,change,id,scene)
  const act=action=>()=>{if(!commit(F.STORY_ORDER,id,p,action))change('error')}
  if(mode==='giveUp'||mode==='decline'){
    help('Объявление снимут навсегда. Выплаты не будет.')
    const row=controls()
    button(row,'jobMain','Назад',()=>change(''))
    button(row,'',intro?'Отклонить':'Отменить заказ',act(F.STORY_GIVE_UP))
    return
  }
  const cancel=row=>button(row,'jobCancel','Отменить заказ',()=>change('giveUp'))
  const accept=()=>{
    const row=controls()
    button(row,'jobMain','Принять заказ',act(F.STORY_START))
    button(row,'','Отказаться',()=>change('decline'))
  }
  const cause=intro&&storyReason(id)
  if(cause)add(panel,'p','jobSituation',cause)
  if(supplyLand(scene,{panel,add,button,act,controls,help,cancel}))return
  if(echoLand(scene,{panel,add,button,act,controls,help,cancel}))return
  if(id===F.STORY_DEBT)return debtPanel({panel,add,button,act,controls,help,mode,route,cancel,accept})
  if(convoyLand(scene,{panel,add,button,act,controls,help,cancel}))return
  if(storyLand(id,{panel,add,button,act,controls,help,cancel,commit}))return
  add(panel,'p','jobBody',line)
  if(mode==='error')help('Действие недоступно. Проверьте груз и текущую цель.')
  if(fork&&clinic){
    const station=storyPlace(get(F.STORY_BRANCH_C))
    const list=add(panel,'div','storyFork clinicFork')
    const choices=[F.STORY_CHOOSE_A,F.STORY_CHOOSE_B,F.STORY_CHOOSE_C]
    for(const [i,action] of choices.entries()){
      if(i===1&&scene.blocked)continue
      const limit=i===2&&scene.supply?'до ':''
      const reward=get([F.STORY_PAY_A,F.STORY_PAY_B,F.STORY_PAY_C][i])
      const trust=get([F.STORY_CHANGE_A,F.STORY_CHANGE_B,F.STORY_CHANGE_C][i])
      const fame=get([F.STORY_RENOWN_A,F.STORY_RENOWN_B,F.STORY_RENOWN_C][i])
      const effect=(name,beds,delta,prefix='')=>'<small>'+name+' · '+(prefix?'до '+beds+' коек':clinicPlaces(beds))+' · доверие '+prefix+storySigned(delta)+'</small>'
      const label='<span>'+story.branches[i]+
        effect('Больница',get(F.CLINIC_LOCAL_A+i),trust,limit)+
        effect('Посёлок',get(F.CLINIC_REMOTE_A+i),get(F.CLINIC_TRUST_A+i))+'</span>'+
        '<b>'+limit+reward+' кр.<small>Известность '+limit+storySigned(fame)+'</small>'+(i===2?'<small>Станция · '+station+'</small>':'')+'</b>'
      button(list,'storyOption',label,act(action))
    }
    if(scene.supply)help((scene.blocked?'Один ящик не разделить. ':'')+'Под огнём на станции · 320 кр. и две койки за ящик.')
    else help('Койка даёт +'+get(F.CLINIC_BONUS)+' здоровья в час на стоянке. Оплата в больнице.')
  }else if(fork){
    const forkList=add(panel,'div','storyFork')
    for(let i=0;i<2;++i){
      if(i&&scene.blocked)continue
      const uid=get(i?F.STORY_BRANCH_B:F.STORY_BRANCH_A)
      const reward=get(i?F.STORY_PAY_B:F.STORY_PAY_A)
      const relation=get(i?F.STORY_CHANGE_B:F.STORY_CHANGE_A),fame=get(i?F.STORY_RENOWN_B:F.STORY_RENOWN_A)
      const convoy=id===F.STORY_CONVOY,band=convoy&&i,port=convoy?get(i?F.STORY_ISSUER:F.STORY_FORK_SITE):uid
      const n=get(F.STORY_BAND_SIZE)
      const risk=band?' · '+n+(n===1?' пират':n<5?' пирата':' пиратов'):i&&id===F.STORY_ECHO?' · Перелёт':ground.satellite(uid)&&!ground.local(uid)?' · Спуск':''
      const hint=uid<0?'Уцелевших пиратов нет. Дождитесь нового патруля.':storyPlace(uid)+risk
      const variable=(convoy||id===F.STORY_SHAFT&&!i)&&get(F.STORY_RESULT)
      const label='<span>'+story.branches[i]+'<small>'+hint+'</small></span><b>'+(variable?'до ':'')+reward+' кр.'+
        (salt?' + продажа':'')+'<small>Известность '+(variable?'до ':'')+storySigned(fame)+'</small></b><small class="portEffect">'+
        'Отношения · '+storyPlace(port)+(variable?' до +':' +')+relation+'</small>'
      button(forkList,'storyOption',label,act(i?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A)).disabled=uid<0
    }
    if(id===F.STORY_CONVOY&&get(F.STORY_RESULT))help('У обломков каждый спасатель может вывести троих. За фильтрами придётся идти на абордаж. Награда зависит от того, сколько вернёте.')
    else if(id===F.STORY_CONVOY)help('Людей ждут у башни, фильтры — в порту '+storyPlace(get(F.STORY_ISSUER))+'. Отступите в бою — потеряете груз.')
    if(id===F.STORY_SHAFT&&get(F.STORY_RESULT))help('После верного сигнала выведите людей по галерее. Ошибиться нельзя. Хозяину нужна запись из охраняемого архива.')
    else if(id===F.STORY_SHAFT)help('У клети одна попытка. Ошибка оставит вас без оплаты.')
    if(salt&&scene.supply)help('В клинике каждая колба даёт одну койку для экипажа. Получатель заплатит за уцелевшую долю партии по местной цене.')
    else if(id===F.STORY_SALT)help('При сдаче через «Заказы» получатель выкупит одну партию по местной цене.')
    if(id===F.STORY_ECHO)help(get(F.STORY_AIR_PERCENT)>=0?
      'В эфире удерживайте передатчик три раунда. Для продажи вынесите кассету под огнём и доставьте её в другую систему.':
      'Для передачи записи управе нужен межзвёздный перелёт. Запаситесь провизией.')
  }else{
    const hunt=(dest>>8&255)===F.FLEET
    add(panel,'div','storyStep','<span>'+(intro?'При сдаче':stage)+'</span><b>'+pay+(salt?' + продажа':'')+'</b>')
    if(intro){
      const price=missing&&!ground.active?tradeQuote(dest&255,F.BUY_PRICE,F.CRYOSALT):-1
      const wages=price>0?game.readGame(F.FORECAST,dest&255,F.PAYROLL):0
      const bill=price>0?' Криосоль стоит '+price+' кр.'+(wages?' Отложите ещё '+wages+' кр. на жалованье до покупки.':''):
        missing?' Покупка за свой счёт.':salt?' В трюме уже есть криосоль.':''
      if(id===F.STORY_ECHO)help('В студии придётся удерживать терминал три раунда. Оплата зависит от выбора после боя.')
      else if(clinic)help('Ящик даёт две койки. Для раздела нужны оба. За резервом придётся высаживаться ещё раз.')
      else if(salt)help('Оплата зависит от выбора и числа целых колб. Резерв холода на шесть раундов.'+bill)
      else help('Оплата при сдаче зависит от выбора.'+bill)
      accept()
      return
    }
    const row=document.createElement('div')
    row.className='jobControls'
    if(!here){
      if(clinic&&ground.active&&!ground.local(dest)&&!forecast(-1,F.CAN_ASCEND))help('Сначала вернитесь в столицу. Там снова нажмите на золотой ромб для взлёта.')
      if(hunt)help('Группа уходит от базы в патруль. При отступлении задание сорвётся.')
      if(ground.satellite(dest)&&!ground.local(dest))help(read(F.DOCKED)===ground.planetOf(dest)&&!ground.active&&read(F.SYSTEM_ID)===dest>>16?
        'Курс пройдёт по поверхности. По пути могут встретиться стаи.':'У планеты снова нажмите на золотой ромб для спуска.')
      if(salt&&!missing)help('Сдайте одну партию через «Заказы». Продажа на рынке не завершит задание.')
      button(row,'jobMain','Вылететь к цели',()=>route(false))
      button(row,'','На карте',()=>route(true))
    }else if(missing){
      const offer=firstCommodity+F.CRYOSALT
      const quote=k=>game.readGame(F.MARKET,offer,k),amount=quote(F.BUY_PRICE),stock=quote(F.STOCK)
      if(!stock)help('Склад пуст. Пополнение через '+quote(F.STOCK_REFRESH)+' сут.')
      else if(amount>read(F.CREDITS))help('Не хватает '+(amount-read(F.CREDITS))+' кр. Можно продать вещи на рынке или вернуться позже.')
      else if(!quote(F.CAN_BUY))help('Проверьте свободное место в трюме.')
      button(row,'jobMain','Купить за '+amount+' кр.',()=>commit(F.BUY_CARGO,offer,amount,stock)).disabled=!quote(F.CAN_BUY)
      button(row,'','На рынок',()=>$('portMarket').onclick())
    }else if(clinic&&p===F.STORY_HOME_A){
      button(row,'jobMain','Забрать резерв по заявке Ивы',act(F.STORY_CONTINUE))
    }else if(id===F.STORY_SHAFT&&!branch&&!get(F.STORY_RESCUE_LOAD)){
      const tones=['Гул · Звон · Свист','Звон · Свист · Гул','Свист · Гул · Звон']
      const tape=tones[get(F.STORY_AUDIO)].split(' · ').reverse().join(' · ')
      add(panel,'div','jobReceipt','Лента · '+tape)
      help('Повторите в обратном порядке. Ошибка лишит награды. Отношения '+storySigned(get(F.STORY_WRONG_CHANGE))+' · Известность '+storySigned(get(F.STORY_WRONG_RENOWN)))
      const radio=add(panel,'div','storyRadio')
      tones.forEach((text,i)=>button(radio,'storyOption',text,act(F.STORY_AUDIO_1+i)))
    }else if(salt){
      const quote=get(F.STORY_RESALE)
      if(quote<=0)help('Порт больше не покупает криосоль. Спрос обновится на рассвете.')
      else button(row,'jobMain','Сдать партию · '+pay+' + '+quote+' кр.',act(F.STORY_CONTINUE))
    }else{
      const pickup=id===F.STORY_CONVOY&&p===F.STORY_LEFT
      button(row,'jobMain',pickup?'Забрать девятерых':'Сдать за '+pay,act(F.STORY_CONTINUE))
    }
    cancel(row)
    panel.append(row)
    return
  }
  cancel(controls())
}
