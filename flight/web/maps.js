// The same site and world id go to the simulation in training and on encounter.
// Only the demonstration hulls and the names of the grounds are fixtures.
function trainingMaps(){
  const dialog=$('mapPicker')
  const terrain=['Сухое русло','Мшистый лес','','Красный уступ','Ледяное плато','Затопленный риф','','Пепельная роща']
  const ships=['Стриж','Волна','Веспер','Иней','Игла','Мантия']
  const descriptions=['Курьер · вал привода','Транспорт · два трюма','Корвет · батареи','Разбитый сухогруз','Ирт · камертон','Ирт · колыбель']
  // The atlas updates names on arrival. Practice scenarios keep their names.
  const exercises=names.slice()
  const entries=[]
  let pending,campaign=false
  const seed=$('fieldSeed')
  const approach=$('approachLayout')
  const bypass=()=>!approach.disabled&&approach.checked
  const valid=()=>/^\d+$/.test(seed.value)&&Number(seed.value)<=4294967295
  function layout(){
    if(!pending)return
    approach.disabled=$('approachOption').hidden||pending.site===F.REEF||pending.city
    if(approach.disabled)approach.checked=false
    const same=!campaign&&pending===current()&&(!tactical.wide||Number(seed.value)===read(F.SEED)&&bypass()===(read(F.INFILTRATION)>0))
    $('beginMap').textContent=same?'Начать заново':'Начать бой'
    $('beginMap').disabled=!$('mapOptions').hidden&&!valid()
    if(pending.city){
      $('mapNotice').textContent=urbanAreas[pending.id][2]+' Удержите пульт до конца раунда.'
    }else if(!campaign&&pending.site===F.ASTEROID&&[5,6].includes(pending.id)&&tactical.wide){
      $('mapNotice').textContent='Лестницы отмечены жёлтым. Кнопка «Шахта» откроет проход под галереей.'+
        (bypass()?' Шаг в красную зону поднимет тревогу.':'')
    }else if(!campaign&&tactical.wide&&pending.site===F.DECK&&pending.id>=4){
      $('mapNotice').textContent='Учебная группа на борту Ирт. Держитесь за рёбрами резонатора.'+(bypass()?' Дозор заметит движение.':'')
    }else if(!campaign&&tactical.wide&&[F.DECK,F.SURFACE].includes(pending.site)){
      $('mapNotice').textContent='Бирюзовый пульт управляет дверью. Взрыв бочки оглушает и своих.'+
        (bypass()?' Выстрел поднимет тревогу.':' Рейс сохранится.')
    }else if(!campaign)$('mapNotice').textContent=bypass()?'Патруль на поле. Шаг в красную зону или атака поднимут тревогу. Полёт сохранится.':
      'Новый бой заменит текущую тренировку. Полёт сохранится.'
  }
  approach.onchange=layout
  seed.oninput=layout
  $('shuffleField').onclick=()=>{
    seed.value=String((Number(seed.value) + 1)>>>0)
    layout()
  }
  function select(entry){
    pending=entry
    const city=entry.city
    $('urbanSites').hidden=!city
    $('usualMaps').classList.toggle('chosen',!city)
    $('urbanMaps').classList.toggle('chosen',city)
    $('approachOption').hidden=$('mapOptions').hidden||historicalExercises||city
    for(const option of entries)option.button.setAttribute('aria-pressed',String(option===entry))
    layout()
  }
  function entry(host,site,id,label,detail,icon){
    const button=document.createElement('button')
    button.innerHTML=icon+'<span><b>'+label+'</b><small>'+detail+'</small></span>'
    const option={site,id,button,city:host==='urbanSites'}
    button.onclick=()=>select(option)
    entries.push(option)
    $(host).append(button)
  }
  for(const port of ports)if(!port.station){
    entry('landSites',F.SURFACE,port.id,names[port.id],terrain[port.id],
      '<i aria-hidden="true" class="world world'+port.id+'"></i>')
  }
  const glyph=path=>'<svg aria-hidden="true" viewBox="0 0 32 32"><path d="'+path+'"/></svg>'
  const belts=['Расколотый кратер','Серебряная жила · 2 этажа','Железная гряда · 2 этажа','Базальтовый вал']
  belts.forEach((detail,index)=>entry('beltSites',F.ASTEROID,index+4,'«'+chart.regions[index+4]+'»',detail,
    glyph('M4 13 10 5 21 3 28 11 26 22 17 29 8 26 3 19ZM10 14 14 9 19 11 17 16 12 17ZM26 22 21 18 18 23 19 27')))
  ships.slice(0,historicalExercises?2:6).forEach((name,id)=>entry('shipSites',F.DECK,id,'«'+name+'»',descriptions[id],
    glyph(id?'M4 10h17l7 6-7 6H4l3-6zM12 10v12m5-12v12m-5-6h5':'M5 5l15 5 9 6-9 6-15 5 5-11zM10 16h10m-5-5 5 5-5 5')))
  for(const id of urbanChoices())entry('urbanSites',F.SURFACE,id,urbanAreas[id][0],urbanAreas[id][1],glyph('M2 28h28M5 28V12h9m0 16V4h11v24M8 16h3m-3 5h3m6-12h5m-5 5h5m-5 5h5'))
  $('urbanMaps').onclick=()=>select(entries.find(o=>o.city))
  $('usualMaps').onclick=()=>select(entries[0])
  entry('dockSite',F.REEF,0,'«Риф»','Учебный причал',glyph('M16 3 28 10v12L16 29 4 22V10ZM4 10l12 7 12-7M16 17v12'))

  const current=()=>entries.find(o=>read(F.URBAN_KIND)>=0?o.city&&o.id===read(F.URBAN_KIND):!o.city&&o.site===read(F.SITE)&&o.id===read(F.LOCATION))
  function refresh(){
    const id=read(F.LOCATION),site=read(F.SITE)
    const worlds=read(F.ROSTER_ORIGIN)===F.TRAINING?exercises:names
    const moon=read(F.GROUND_PLANET)>=0&&[1,4].includes(read(F.GROUND_KIND))
    const brief=supplyBrief(supplyField())||echoBrief(echoField())||convoyBrief(convoyStage())
    const title=brief?brief.place:read(F.URBAN_KIND)>=0?urbanAreas[read(F.URBAN_KIND)][0]:game.readGame(F.JOB,-1,F.SALVAGE_PAD)>=0?'Сухогруз «Иней»':game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)>=0?'Склад · '+worlds[id]:game.readGame(F.JOB,-1,F.DATA_CELL)>=0?(game.readGame(F.JOB,-1,F.JOB_KIND)===F.JOB_RAID?'База '+patrol.den(game.readGame(F.JOB,-1,F.JOB_TARGET)&255):worlds[id]):site===F.REEF?'Причал «Риф»':site===F.SURFACE?(moon?'Луна · ':'Планета ')+worlds[id]:
      site===F.ASTEROID?'Пояс «'+chart.regions[id]+'»':
      defendingDeck()?shipNames[hullStatus(F.HULL_ID)]:
      irtAboard()>=0?'Ирт '+patrol.irt.vessel(irtAboard()):
      id>=100&&read(F.DECK_MODEL)?(['Борт','Курьер','Транспорт','Корвет'][read(F.DECK_MODEL)]||'Борт')+' №'+id:
      'Борт '+(ships[id]?'«'+ships[id]+'»':'№'+id)
    $('mapName').textContent=title
    canvas.setAttribute('aria-label',title+'. Выберите бойца или клетку на поле.')
  }
  function show(voyage=false){
    if(dialog.open)return
    campaign=voyage
    $('mapTabs').hidden=historicalExercises||campaign||!tactical.wide
    $('mapOptions').hidden=campaign||!tactical.wide
    $('approachOption').hidden=$('mapOptions').hidden||historicalExercises
    approach.checked=read(F.INFILTRATION)>0
    if(!$('mapOptions').hidden)seed.value=String(read(F.SEED))
    $('mapNotice').textContent=voyage?'Рейс · Потери и травмы сохранятся. Учения не затронуты.':
      'Новый бой заменит текущую тренировку. Полёт сохранится.'
    drag=null;hover=-1
    select(voyage?entries[entries.length-1]:current()||entries[0])
    dialog.showModal()
    pending.button.focus()
  }
  $('chooseMap').onclick=()=>{
    if(tactical&&!$('chooseMap').disabled)show()
  }
  $('cancelMap').onclick=()=>dialog.close()
  $('beginMap').onclick=()=>{
    if(!dialog.open)return
    if(campaign){
      dialog.close()
      if(!journey.encounter(47,pending.site,pending.id))$('crewNotice').textContent='Встреча недоступна.'
      return
    }
    if(!tactical||tactical.wide&&!valid())return
    const reset=bypass()?game.restartApproach:tactical.wide?game.restartBattle:game.restartEncounter
    if(!(pending.city?game.startUrban(Number(seed.value),pending.id,1):reset(tactical.wide?Number(seed.value):42,pending.site,pending.id))){
      dialog.close()
      return note('Не удалось создать поле')
    }
    dialog.close()
    tacticalTime=0
    tactical.dismissRetreat()
    tactical.showJournal(false)
    tactical.update()
    camera=tactical.camera
    automatic=automaticTurns(tactical)
    refresh()
    home()
    tactical.beginEntry()
    note('')
    paint()
  }
  return {open:()=>dialog.open,refresh,show}
}
