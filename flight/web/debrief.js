const injuries=[
  ['Перелом руки','Навыки и урон −50%'],
  ['Перелом ноги','Шаг +2 ОД, инициатива −40%'],
  ['Перелом рёбер','Запас сил −40%'],
  ['Ушиб ноги','Шаг +1 ОД, инициатива −20%'],
  ['Ушиб пальца','Навыки −5%'],
  ['Вывих плеча','−3 ОД'],
  ['Трещина локтя','Ближняя защита −25%'],
  ['Трещина кисти','Навыки −20%'],
  ['Трещина ребра','Запас сил −30%'],
  ['Травма кисти','Навыки −40%'],
  ['Растяжение','Шаг +1 ОД, инициатива −20%'],
  ['Перелом носа','Восстановление сил −5'],
  ['Травма горла','Восстановление сил −10, запас сил −50%'],
  ['Травма головы','Навыки, защита и инициатива −50%, обзор −2'],
  ['Сотрясение','Навыки, защита и инициатива −50%, обзор −2'],
  ['Ожог ноги','Шаг +1 ОД, инициатива −20%'],
  ['Ожог рук','Навыки −25%'],
  ['Ожог лица','Навыки и защита −25%, обзор −2'],
  ['Ожог дыхательных путей','−2 ОД, запас сил −40%'],
  ['Провалы памяти','Опыт и инициатива −25%, решимость +15%'],
  ['Скованность локтя','Навыки −20%, ближняя защита −30%'],
  ['Скованность колена','Защита и инициатива −40%'],
  ['Рубец в лёгком','Запас сил −40%'],
  ['Хромота','Шаг +1 ОД, инициатива −20%'],
  ['Снижение слуха','Инициатива −10%'],
  ['Снижение зрения','Дальний навык −50%, обзор −2'],
  ['Слабый хват','Навыки −5%'],
  ['Одышка','Запас сил −10%'],
  ['Потрясение','Решимость −40%, инициатива −30%'],
  ['Слабое сердце','Здоровье −30%']
]
function medicalRecord(slot){
  const count=game.readGame(F.PERSON,slot,F.INJURY_COUNT)
  return Array.from({length:count},(_,i)=>{
    const get=key=>game.injuryInfo(slot,i,key)
    const [name,effect]=injuries[get(F.INJURY_TYPE)]
    const duration=get(F.PERMANENT)?'навсегда':get(F.DAYS_LEFT)+' дн.'
    return {name,effect,duration,fresh:!!get(F.NEW_INJURY)}
  })
}
function medicalText(row){
  return '<strong>'+row.name+' · '+row.duration+'</strong><br>'+row.effect
}

// This view only reads the settled projection. The C++ RETURN_CREW
// command, invoked when leaving the report, owns the actual transfer.
function battleReport(outcome,teams,stale,gear,pilot,roster){
  const voyage=read(F.ROSTER_ORIGIN)===F.VOYAGE
  const screen=$('battleResult'),crew=read(F.CREW_COUNT)
  const labels=['','Победа','Поражение','Отступление']
  const reasons=['',teams[1][1]?'Противник покинул поле.':'Противник разбит.',
    teams[0][1]?'Отряд покинул поле.':'Весь отряд выбыл из боя.',
    teams[0][2]?'Часть отряда добралась до края поля.':'Весь отряд покинул поле.']
  const wildlife=read(F.GROUND_PLANET)>=0&&read(F.URBAN_KIND)<0&&!convoyStage()&&!echoField()&&!supplyField()
  if(wildlife)reasons[F.VICTORY]=teams[1][1]?'Стая рассеялась.':'Стая побеждена.'
  if(read(F.URBAN_KIND)>=0&&game.readGame(F.JOB,-1,F.DATA_CELL)<0&&game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)<0){
    labels[F.VICTORY]='Район под контролем'
    reasons[F.VICTORY]=urbanAreas[read(F.URBAN_KIND)][3]+(voyage?' В порту сдайте заказ за '+game.readGame(F.JOB,-1,F.JOB_DUE)+' кр.':'')
    if(outcome!==F.VICTORY)reasons[outcome]+=' Пульт остался у пиратов.'
  }
  if(game.readGame(F.JOB,-1,F.DATA_CELL)>=0){
    const raid=game.readGame(F.JOB,-1,F.JOB_KIND)===F.JOB_RAID
    labels[F.VICTORY]=raid?'Узел связи отключён':'Данные получены'
    reasons[F.VICTORY]=(raid?'База больше не выпускает патрули.':'Копия готова · 100%.')+' В порту сдайте заказ за '+game.readGame(F.JOB,-1,F.JOB_DUE)+' кр.'
    if(outcome!==F.VICTORY)reasons[outcome]+=raid?' Узел связи уцелел. Заказ сорван.':' Выгрузка сорвана.'
  }
  if(game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)>=0){
    labels[F.VICTORY]='Груз вывезен'
    reasons[F.VICTORY]='Челнок взлетел. На борту '+teams[0][0]+' чел. и контейнер с фильтрами. Сдайте заказ в порту за '+
      game.readGame(F.JOB,-1,F.JOB_DUE)+' кр.'
    if(outcome!==F.VICTORY)reasons[outcome]=(game.readGame(F.JOB,-1,F.SHUTTLE_EXPIRED)?
      'Время вышло. Отряд отошёл без груза.':reasons[outcome])+' Вывоз сорван.'
  }
  if(read(F.URBAN_KIND)>=0&&read(F.GROUND_PLANET)>=0){
    const client=game.readGame(F.JOB,-1,F.JOB_CLIENT)
    reasons[F.VICTORY]+=' Вернитесь в столицу '+ground.portName(client)+' и поднимитесь на орбиту.'
  }
  const shift=game.readGame(F.JOB,-1,F.SHIFT_STAGE)>=0
  if(shift){
    labels[F.VICTORY]='Смена спасена'
    reasons[F.VICTORY]='Рабочие вышли через ремонтную галерею. Мастер просит слова. Сдайте заказ в порту за '+
      game.readGame(F.JOB,-1,F.JOB_DUE)+' кр.'
    if(outcome!==F.VICTORY)reasons[outcome]+=' Смену вывести не удалось.'
  }
  if(salvageRead(F.SALVAGE_PAD)>=0)salvageDebrief(outcome,labels,reasons)
  storyAftermath(outcome,labels,reasons)
  if(oreRead(F.ORE_ACTIVE)===1){
    const amount=oreRead(F.ORE_AMOUNT)
    if(outcome===F.VICTORY){
      labels[outcome]='Иридий вывезен · '+amount+' ед.'
      reasons[outcome]='Штольни обрушились. В столице партия стоит '+amount*oreRead(F.ORE_QUOTE)+
        ' кр. Откройте «Рынок» → «Руда» для продажи или переработки.'
    }else reasons[outcome]+=' Иридий остался в шахте. Координаты сохранились.'
  }
  hullReport()
  const wreck=defendingDeck()&&!hullStatus(F.HULL_AFTER)
  if(wreck)labels[outcome]='Корабль потерян'
  if(voyage){
    $('toCrew').hidden=wreck
    $('backToMap').textContent=wreck?'В меню':'К карте'
    $('backToMap').title=wreck?'В главное меню (Esc)':'К карте (Esc)'
  }
  $('outcomeRound').textContent=(voyage?'Рейс':'Тренировка')+' · '+$('mapName').textContent+' · Раунд '+read(F.ROUND)
  $('outcomeName').textContent=labels[outcome]
  screen.classList.toggle('defeat',wreck||outcome===F.DEFEAT)
  $('outcomeForces').open=false
  $('outcomeRows').innerHTML=teams.map((row,i)=>'<tr><th>'+(i?(wildlife?'Стая':'Противник'):'Отряд')+
    '</th>'+row.map(n=>'<td>'+n+'</td>').join('')+'</tr>').join('')

  const people=[]
  let experience=0,lost=0,rescued=0,injured=0
  for(let slot=0;slot<crew;slot++){
    const get=key=>game.readGame(F.PERSON,slot,key)
    const unit=key=>game.readGame(F.UNIT,slot,key)
    const id=get(F.PERSON_ID),name=crewName(id),gain=get(F.BATTLE_XP)
    const departed=unit(F.EVACUATED),by=unit(F.ELIMINATED_BY)
    const fallen=!unit(F.HP),saved=get(F.FATE)===F.RESCUED,dead=get(F.FATE)===F.LOST
    const wounds=medicalRecord(slot),fresh=wounds.filter(w=>w.fresh)
    const hp=voyage?get(F.RETURN_HP):get(F.HP),max=voyage?get(F.RETURN_MAX_HP):get(F.MAX_HP)
    const status=fallen?(voyage?(saved?'Спасение':'Гибель'):'Выбытие'):
      departed?(read(F.WITHDRAWING)?'Отход':'Бегство'):hp<max?'Ранение':'В строю'
    const source=by>=0?pilot(by):''
    if(!voyage||!dead)experience+=gain
    if(dead)lost++
    if(saved)rescued++
    if(fresh.length)injured++
    const progress='Ур. '+get(F.RANK)+' · '+get(F.XP)+(get(F.NEXT_XP)<0?'':' / '+get(F.NEXT_XP))+' опыта'
    const detail=['Побеждено '+get(F.BATTLE_FINISHES),progress]
    const training=voyage&&!dead?trainingHistory(id,true):''
    if(training)detail.push(training)
    if(dead)detail.push('Опыт погибшего не переходит к отряду.')
    if(!dead&&get(F.UNSPENT_RANKS))detail.push('Повышения '+get(F.UNSPENT_RANKS)+' · Очки перков '+get(F.PERK_POINTS))
    if(fallen){
      if(source)detail.push('Вывел из боя · '+source)
      if(voyage)detail.push(get(F.SURVIVE_CHANCE)>0?'Шанс спасения '+get(F.SURVIVE_CHANCE)+
        '% · бросок '+get(F.SURVIVE_ROLL):'Спасение невозможно')
    }
    for(const row of wounds)detail.push((row.fresh?'Новая травма · ':'')+medicalText(row))
    const subline=fallen&&!saved?source:fresh.length?fresh[0].name+(fresh.length>1?' +'+(fresh.length-1):''):
      get(F.UNSPENT_RANKS)?'Доступно повышение':'Побеждено '+get(F.BATTLE_FINISHES)
    const state=fallen&&!saved?'fallen':fresh.length||saved||hp<max?'hurt':''
    people.push('<details class="reportPerson '+state+'"><summary>'+
      '<span class="crewPortrait" data-member="'+slot+'" style="background-position:'+portraitPosition(id)+'"></span>'+
      '<span class="reportIdentity"><b>'+name+(!dead&&get(F.UNSPENT_RANKS)?' ↑':'')+'</b>'+
      '<em>'+status+(hp>0?' · '+hp+'/'+max:'')+'</em><span>'+subline+'</span></span>'+
      '<span class="reportXP">+'+gain+'<small>опыта</small></span></summary>'+
      '<div>'+detail.join('<br>')+'</div></details>')
  }
  $('participants').innerHTML=people.join('')
  roster?.portraits(screen)
  $('outcomeSummary').textContent=reasons[outcome]+' Опыт отряда +'+experience+'.'+
    (read(F.SAMPLE_YIELD)>0?' Медикаменты +'+read(F.SAMPLE_YIELD)+'.':'')+
    (stale?' Состав изменён. Опыт остался в этой тренировке.':'')
  $('outcomeTotals').textContent=(shift?'Отряд · ':'')+(voyage?'Погибли '+lost+' · Спасены '+rescued+' · ':'')+
    'Новые травмы · '+injured+' из '+crew
  $('showParticipants').textContent='Отряд · '+crew
  $('reportNotice').textContent=wreck?'Вернуться в этот рейс нельзя.':voyage?'Потери и добыча сохранятся при выходе.':
    stale?'Итог остался в тренировке.':'Сохранён только учебный опыт.'
  $('playAgain').hidden=voyage
  $('toCrew').onclick=()=>{if(wreck||screen.hidden)return;switchScene();if(!tactical)roster.show(voyage?F.VOYAGE:F.TRAINING)}
  $('reportJournal').onclick=()=>$('results').onclick()
  gear.results()
  function showLoot(on){
    $('showParticipants').setAttribute('aria-pressed',String(!on))
    $('lootSummary').setAttribute('aria-pressed',String(on))
    $('participants').hidden=on
    $('lootRows').hidden=!on
    $('participants').scrollTop=$('lootRows').scrollTop=0
  }
  $('showParticipants').onclick=()=>showLoot(false)
  $('lootSummary').onclick=()=>showLoot(true)
  showLoot(false)
  screen.hidden=false
  $('showParticipants').focus?.()
}
