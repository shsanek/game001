// Treat a dispatch as a field operation only inside its own shuttle
// encounter. A random interception on the approach has no supply markers.
function supplyField(){
  const kind=storyRead(F.STORY_STAGE)
  return [F.STORY_STAGE_COLD,F.STORY_STAGE_BEDS,F.STORY_STAGE_RESERVE].includes(kind)&&
    game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)>=0?kind:0
}
function supplyBrief(kind){
  if(kind===F.STORY_STAGE_COLD)return {
    place:'Ледники · холодильная станция',task:'Запустить холодильные узлы',launch:'К холодильникам',
    target:'Узел I',extra:'Узел II',pick:'Взять кассету',second:'Дать холод',
    line:'Лея поднимает с пола мокрую перчатку. «Утечка. Если не перезапустим узлы, до палаты доедет одна колба».',
    rule:'Возьмите кассету на узле I, чтобы сохранить две колбы. Любой боец может запитать узел II ещё на две. После 6-го, 8-го и 10-го раундов теряете по колбе. Последняя под защитой.',
    guide:'Вызовите челнок. Верните весь отряд с кассетой в зону посадки. При срыве останется четверть партии.',
    lost:'Станцию затопило. В трюме уцелела одна колба из четырёх.'
  }
  const reserve=kind===F.STORY_STAGE_RESERVE
  if(reserve||kind===F.STORY_STAGE_BEDS)return {
    place:reserve?'Станция · аварийный запас':'Посёлок · полевой медпункт',
    task:reserve?'Вывезти резерв Ивы':'Найти лекарства у маяка',
    launch:reserve?'На склад резерва':'К маяку',target:'Ящик I',extra:'Ящик II',pick:'Взять ящик',second:'Взять второй',
    line:reserve?'«В доке двое мародёров. Я разблокировала шлюз на девять раундов. Не успеваете за вторым ящиком — уходите с первым».':
      '«На причале стреляют. Один ящик у маяка. Второй мы спрятали в стороне. Выведите нас отсюда, тогда всё расскажу».',
    rule:'Заберите ящик I и вызовите челнок. Носитель может взять и ящик II. Если он выбывает, подберите груз другим бойцом. На взлёте весь отряд должен быть в зоне посадки.',
    guide:reserve?'За каждый ящик Ива даст 320 кр. и откроет две койки.':'Два ящика можно разделить между больницей и посёлком.',
    lost:reserve?'Шлюз заперли. Ива снимает заявку. Лекарства у Руты остались в посёлке.':'Маяк под крышкой смолк. Ива так и не узнала, куда пропали лекарства.'
  }
}
function supplyScene(scene){
  const {get,p,salt,story,missing}=scene
  const n=get(F.STORY_SUPPLY_COUNT),kind=get(F.STORY_STAGE),brief=supplyBrief(kind)
  if(p>F.STORY_NEW&&!get(F.STORY_RESULT))return scene
  scene.supply=true
  if(p===F.STORY_NEW||brief){
    scene.low=salt?77:320
    scene.pay=kind===F.STORY_STAGE_RESERVE?'320–640 кр.':salt?'77–520 кр.':'320–820 кр.'
    scene.fork=false
    if(!missing)scene.task=brief?.task||story.ask
    if(brief&&scene.here&&!missing)scene.line=brief.line
    else if(kind===F.STORY_STAGE_RESERVE)scene.line='Рута уносит лекарства в медпункт. Ива даёт координаты резерва. Двое мародёров уже на складе.'
    else scene.line=salt?'«В палате сорвалось охлаждение. Нужна партия из четырёх колб. Купите её на ледниках и запустите оба узла, пока хватает холода».':
      '«Ночью украли оба ящика. Маяк под крышкой ещё работает. На причале стреляют. Вывезете хотя бы один?»'
    return scene
  }
  if(!n)return scene
  if(p===F.STORY_FORK){
    scene.blocked=n===1
    scene.line=salt?'Целых колб '+n+'/4. '+(n===1?'Для сада нужны хотя бы две. Лее хватит и одной.':
      'Лея протягивает список больных. Из архива семян пришла встречная заявка. «Без холода вымрет последний сад».'):
      'Вывезено ящиков '+n+'/2. «Я взяла их для наших больных, — признаётся Рута. — Здесь нам лекарств не продают».'
    if(!scene.here)scene.task=salt?'Вернуться к Лее':'Поговорить с Рутой'
    if(salt&&n===1)scene.pay=get(F.STORY_PAY_A)+' кр.'
    else if(!salt)scene.pay='320–'+Math.max(640,get(F.STORY_PAY_A))+' кр.'
  }else if(salt){
    scene.task+=' · '+n+'/4'
    scene.line=story.lines[scene.branch]+' Получатель выкупит '+n+'/4 партии.'
  }else if(p===F.STORY_HOME_B){
    scene.task='Передать резерв · '+n+'/2'
    scene.line='Рута уже сверяет список больных. Ива ждёт груз со станции. Мест для экипажа в больнице — '+2*n+'.'
  }else if(p===F.STORY_LEFT&&n===1)scene.task='Доставить ящик в больницу'
  if(!salt&&n===1)scene.story={...story,branches:['Вернуть один ящик',...story.branches.slice(1)]}
  return scene
}
function supplyLand(scene,{panel,add,button,act,controls,help,cancel}){
  const kind=scene.get(F.STORY_STAGE),brief=supplyBrief(kind)
  if(!brief||scene.missing||!scene.here)return false
  const reserve=kind===F.STORY_STAGE_RESERVE
  add(panel,'p','jobBody',brief.line)
  add(panel,'div','storyStep','<span>'+(reserve?'Двое у шлюза':'Один противник')+'</span><b>Взлёт до конца '+(reserve?9:12)+'-го раунда</b>')
  help(brief.rule+' '+brief.guide)
  const row=controls(),ready=read(F.CAN_DEPART)
  button(row,'jobMain',brief.launch,act(F.STORY_LAND)).disabled=!ready
  cancel(row)
  if(!ready)help('Проверьте состав отряда и место в трюме.')
  return true
}
function supplyEnding(id,get,receipt){
  const p=get(F.STORY_PHASE),r=get(F.STORY_RESULT),n=get(F.STORY_SUPPLY_COUNT)
  if(!r)return receipt
  if(id===F.STORY_WARDS&&get(F.STORY_SUPPLY_VILLAGE)&&(r>=11||r<=-11)&&[F.STORY_LOST,F.STORY_CANCELLED].includes(p)){
    receipt.text='Резерв так и не попал в больницу. В посёлке для экипажа открыты '+clinicPlaces(2*get(F.STORY_SUPPLY_VILLAGE))+'.'
    return receipt
  }
  if(p===F.STORY_CANCELLED)return receipt
  const salt=id===F.STORY_SALT
  if(p===F.STORY_LOST){
    if(salt&&n===1)receipt.text=supplyBrief(F.STORY_STAGE_COLD).lost
    if(!salt&&r===-1)receipt.text=supplyBrief(F.STORY_STAGE_BEDS).lost
    return receipt
  }
  if(salt){
    receipt.text='Уцелело колб '+n+'/4. '+(p===F.STORY_END_A?
      'В палате гаснут красные лампы. Для вашего экипажа в клинике '+clinicPlaces(n)+'.':
      'Хранитель кладёт под стекло семена груши. В эфире клиники читают имена.')
    receipt.rumour=p===F.STORY_END_A?'Клиника Леи · '+clinicPlaces(n):'В саду спасены семена · '+n+'/4'
  }else if(p===F.STORY_END_A&&n===1){
    receipt.headline='Вернуть один ящик'
    receipt.text='Ива открывает одну палату. Второй ящик остался под обстрелом. В посёлке медпункт закрыт.'
  }else if(p===F.STORY_END_C)receipt.text='Ящиков у Руты — '+get(F.STORY_SUPPLY_VILLAGE)+', у Ивы — '+n+'. По утрам два врача сверяют остатки по связи.'
  return receipt
}
function supplyPick(){
  const brief=supplyBrief(supplyField()),extra=storyRead(F.STORY_SUPPLY_EXTRA)
  return extra>=0&&game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)===extra?brief.second:brief.pick
}
function supplyShuttle({action,carrier,name,loaded,here,round}){
  const kind=supplyField(),brief=supplyBrief(kind)
  $('supplyLabel').hidden=!brief||storyRead(F.STORY_SUPPLY_EXTRA)<0
  if(!brief)return
  const salt=kind===F.STORY_STAGE_COLD,free=carrier<0
  const n=storyRead(F.STORY_SUPPLY_COUNT),next=[6,8,10].find(r=>r>=round)
  const value=salt?(free?'Запас ':'Колб ')+n+'/4'+(next&&n>1?' · −1 после '+next+'-го':''):
    free?'Заберите лекарства':'Ящиков '+n+'/2'
  $('supplyLabel').textContent=brief.extra+(salt?' · +2':'')
  $('crateLabel').textContent=free?brief.target:name(carrier)+(salt?' · кассета':' · груз')
  $('crateHint').textContent=value+' · '+(free?brief.target:loaded&&here?'На борту':name(carrier))
  $('shuttleLoad').textContent=value+' · '+(free?'груз на месте':loaded&&here?'на борту':loaded?'у трапа':'вне зоны')
  if(action===F.JOB_PICKUP)$('crateAction').textContent=supplyPick()
  if(!free&&!$('supplyLabel').hidden)$('shuttleReason').textContent+=(salt?' Узел II ещё выключен.':' За вторым ящиком может вернуться тот, кто несёт первый.')
}
function supplyAftermath(outcome,labels,reasons){
  const kind=supplyField(),brief=supplyBrief(kind)
  if(!brief)return false
  if(outcome!==F.VICTORY){
    reasons[outcome]=brief.lost+' Заказ закрыт без оплаты.'
    return true
  }
  const salt=kind===F.STORY_STAGE_COLD,n=storyRead(F.STORY_SUPPLY_COUNT)
  labels[outcome]=(salt?'Сохранено колб ':'Вывезено ящиков ')+n+(salt?'/4':'/2')
  reasons[outcome]=salt?(n===1?'Сад не примет одну колбу. Передайте её Лее.':'Вернитесь в порт и решите, кому достанется холод.'):
    kind===F.STORY_STAGE_RESERVE?'Верните резерв Иве · '+storyPlace(storyRead(F.STORY_ISSUER))+' · '+320*n+' кр.':
      'Вернитесь к Руте. '+(n===1?'Можно вернуть ящик или поискать резерв.':'Лекарства можно разделить между двумя портами.')
  return true
}
