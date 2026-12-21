// Display the C++ slots and prices. No inventory or rewards live in the DOM.
const itemNames=['Контур','Волна','Линза','Дуга','Энергоячейка','Шлем','Корпус','Пусто',
  'Такт','Гребень','Камертон','Ядро','Вихрь','Блик','Рябь','Призма','Прилив','Нова',
  'Пыль','Роса','Туман','Лёд','Капля','Ореол','Кварц','Полюс','Венец','Зенит',
  'Марля','Лоскут','Мох','Слой','Риф','Кора','Гранит','Базальт','Монолит','Титан',
  'Пика','Щит','Дробовик Д-1','Дробовик Д-2','Дробовик Д-3'].map((old,id)=>id===F.EMPTY_GEAR?old:products.ItemKind[id].short)
// Keep historical labels above for atlas searches. New designs use the
// manufacturer's index in small controls and the full name on inspection.
const seriesLabel=card=>card.maker+' · '+card.era+' · '+card.years
const productTip=card=>card?[card.name,seriesLabel(card),card.note].filter(Boolean).join(' · '):'Пусто'
function fieldName(actor,kind){
  const choir=game.readGame(F.UNIT,actor,F.FOE_ROLE)>=F.CHOIR_VOICE
  return (choir&&products.IrtKit[kind]?.name)||itemNames[kind]
}
function equipmentPanel(game,F,read,$,pilot,update,dismiss){
  const button=$('equipment'),dialog=$('loadout')
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const item=(id,s)=>key=>game.itemInfo(id,s,key)
  const moves=mask=>abilityNames.filter((_,type)=>hasAction(mask,type)).join(' · ')
  const names=id=>moves(unit(id,F.AVAILABLE_ACTIONS))||'Нет действий'
  const owner=()=>{
    const active=read(F.ACTIVE),target=game.readGame(F.TILE,read(F.SELECTED),F.OCCUPANT)
    return target>=0&&target<read(F.CREW_COUNT)?target:active
  }
  function hide(){
    if(!dialog.hidden)dialog.close?.()
    dialog.hidden=true
    button.setAttribute('aria-expanded','false')
  }
  function refresh(){
    hide()
    if(read(F.OUTCOME)||read(F.AUTOMATIC))return
    const id=owner(),active=read(F.ACTIVE),cell=item(active,F.BATTERY),module=item(active,F.MODULE)
    const kind=module(F.KIND),max=module(F.MAX_CONDITION)
    outfitPortrait($('turnFace'),active,true)
    const role=unit(active,F.COMBAT_ROLE)
    $('handRole').innerHTML=roleBadge(F,role)
    const wall=unit(active,F.GUARDING)
    const tip=wall?moduleSkill(game,F,F.GUARD_WALL).effect+' до следующего хода.':roleTip(game,F,role,kind)
    $('roleHint').textContent=tip
    $('moduleIcon').innerHTML=typeof itemIcon==='function'?itemIcon(kind):''
    $('moduleName').textContent=max?itemNames[kind]+' '+module(F.CONDITION)+'/'+max:'Нет модуля'
    const detail=max?productTip(products.ItemKind[kind])+' · '+module(F.CONDITION)+'/'+max:'Нет модуля'
    $('inHand').title=pilot(active)+' · В руках · '+detail+' · '+combatRole(F,role).name+' · '+tip+' Сменить снаряжение (I)'
    $('inHand').onclick=()=>show(active)
    const energy=role===F.ROLE_RANGED||role===F.ROLE_HYBRID
    const info=energy?(!cell(F.MAX_CONDITION)?'Нет ячейки':'Заряд '+cell(F.CONDITION)+'/'+cell(F.MAX_CONDITION)):
      role===F.ROLE_GUARD?'Соседям +'+game.readGame(F.ABILITY,wall?F.GUARD_WALL:F.GUARD_TOUCH,F.ALLY_PROTECTION):
      role===F.ROLE_REACH?'Через гекс':role===F.ROLE_CLOSE?'Контроль':max?'Сломан':'Сменить · I'
    $('chargeCount').textContent=info
    $('chargeCount').classList.toggle('empty',energy?!cell(F.CONDITION):role===F.ROLE_NONE)
    button.title=pilot(id)+' · '+names(id)+' · Снаряжение (I)'
  }
  function abilities(mask,id){
    return abilityNames.map((name,type)=>{
      if(!(hasAction(mask,type)))return ''
      const skill=moduleSkill(game,F,type,id)
      const reach=skillRange(skill.self,skill.min,Math.min(skill.reach,unit(id,F.SIGHT_RANGE)))
      const effect=skill.charge?(!unit(id,F.CHARGES)?'<em>Нет заряда</em>':unit(id,F.CONTROL_COUNT)&&!skill.angle?
        '<em>Под контролем</em>':'−'+skill.charge+' заряд'):skill.effect
      return '<span title="'+skill.hint+'"><strong>'+name+' · '+skill.ap+' ОД · +'+skill.fatigue+' уст.</strong>'+
        skillDistance(reach)+(effect?' · '+effect:'')+'</span>'
    }).join('')
  }
  let viewed=-1
  function render(id){
    viewed=id
    outfitPortrait($('kitFace'),id,true)
    const active=read(F.ACTIVE),acting=id===active
    $('kitTitle').textContent=pilot(id)+' · '+unit(id,F.AP)+' ОД'
    $('kitStats').textContent='Нагрузка '+unit(id,F.LOAD)+' · Инициатива '+unit(id,F.INITIATIVE)+
      ' · Усталость '+unit(id,F.FATIGUE)+'/'+unit(id,F.MAX_FATIGUE)
    const powers=$('kitPerks'),effects=$('kitPassives')
    powers.textContent=''
    const passives=[]
    for(let k=0;k<F.PERK_COUNT;k++){
      const get=key=>game.perkInfo(id,k,key)
      if(!get(F.PERK_KNOWN))continue
      const [name,desc]=perkCatalog[k]
      if(get(F.PERK_AP)<0){passives.push(name);continue}
      const why=get(F.PERK_REASON),b=document.createElement('button')
      const target=game.readGame(F.TILE,read(F.SELECTED),F.OCCUPANT)
      const hint=k===F.PERK_TAUNT?(why===F.TOO_FAR?'Дальше 3 гексов':why===F.ALREADY_TAUNTED?'Уже вызван':'Выберите противника'):
        k===F.PERK_EXCHANGE?'Выберите соседа':k===F.PERK_PASSAGE?'Выберите пустой гекс':
        k===F.PERK_REST?'Нет усталости':k===F.PERK_RALLY?'Нет нуждающихся':'Уже действует'
      const detail=why===F.NO_AP?'Мало ОД':why===F.TIRED?'Мало сил':!acting?'Чужой ход':
        why!==F.READY?hint:get(F.PERK_AP)+' ОД'+(get(F.PERK_FATIGUE)?' · +'+get(F.PERK_FATIGUE)+' уст.':'')
      b.disabled=why!==F.READY
      b.textContent=name+' · '+detail
      b.title=desc+((k===F.PERK_EXCHANGE||k===F.PERK_TAUNT)&&target>=0?' · '+pilot(target):'')
      b.onclick=()=>{
        if(dialog.hidden||viewed!==id||!game.act(F.USE_PERK,id,k,0))return
        update()
        note(pilot(id)+' · '+name)
      }
      powers.append(b)
    }
    const statuses=medicalRecord(id).map(row=>row.name+' · '+row.effect)
    if(unit(id,F.EVADE_BONUS))statuses.push('Защита +'+unit(id,F.EVADE_BONUS))
    if(unit(id,F.ADAPTATION))statuses.push('Точность +'+unit(id,F.ADAPTATION))
    if(unit(id,F.DEFLECTING))statuses.push('Реверс действует')
    if(unit(id,F.ACTIVE_AEGIS))statuses.push('Бастион действует')
    if(unit(id,F.ACTIVE_FLARE))statuses.push('Урон +25%')
    if(unit(id,F.TARGET_LOCK))statuses.push('Метка на шлеме')
    powers.hidden=!powers.children.length
    effects.hidden=!passives.length&&!statuses.length
    effects.textContent=passives.concat(statuses).join(' · ')
    $('kitActive').hidden=acting
    $('kitActive').textContent='К ходу №'+(active+1)
    function card(target,s){
      const get=item(id,s),n=get(F.CONDITION),max=get(F.MAX_CONDITION)
      if(!max){$(target).innerHTML='<b>Слот пуст</b>';return}
      let details=''
      if(s===F.MODULE||s===F.BACKUP){
        details=n?'<div class="kitRole">'+roleBadge(F,get(F.COMBAT_ROLE))+'</div>'+abilities(get(F.ACTION_MASK),id):'<em>Модуль сломан</em>'
      }else if(s===F.BATTERY){
        details=n?'Уходит даже при промахе':'<em>Нет заряда</em>'
      }
      const power=get(F.KIND)===F.POWER_CELL
      const icon=typeof itemIcon==='function'?itemIcon(get(F.KIND)):''
      const card=products.ItemKind[get(F.KIND)]
      $(target).innerHTML='<div title="'+productTip(card)+'">'+icon+'<b>'+card.short+'</b> · '+n+'/'+max+
        '<span class="kitGauge"><i style="width:'+(100*n/max)+'%"></i></span>'+
        (power?'':'Нагрузка '+get(F.BURDEN))+details+'</div>'
    }
    card('kitModule',F.MODULE)
    card('kitBackup',F.BACKUP)
    card('kitBattery',F.BATTERY)
    card('kitSpare',F.SPARE)
    card('kitHelmet',F.HELMET)
    card('kitSuit',F.SUIT)
    function swap(target,s){
      const get=item(id,s),reason=get(F.SWAP_REASON)
      const warnings={[F.BAD_ACTOR]:'Сейчас ход другого бойца',[F.NO_AP]:'Не хватает ОД',
        [F.TIRED]:'Слишком тяжело',[F.EMPTY_CELL]:'Ячейка пуста',[F.BROKEN_MODULE]:'Модуль сломан',
        [F.SAME_CHARGE]:'Заряд одинаковый',[F.SLOT_EMPTY]:'Слот пуст'}
      const label=warnings[reason]||'Сменить · '+read(F.EQUIP_AP)+' ОД'
      $(target).textContent=label
      $(target).disabled=reason!==F.READY
      $(target).onclick=()=>{
        const cost=read(F.EQUIP_AP)
        if(dialog.hidden||viewed!==id||!game.act(F.EQUIP,id,s,0))return
        update()
        note(pilot(id)+' · '+(s===F.BACKUP?names(id):'Заряд '+unit(id,F.CHARGES))+
          (cost?' · −'+cost+' ОД':' · Перехват без затрат ОД'))
      }
    }
    swap('equipModule',F.BACKUP)
    swap('equipCell',F.SPARE)
    $('kitHint').textContent=acting&&item(id,F.BACKUP)(F.KIND)!==F.EMPTY_GEAR?'Смена модуля изменит нагрузку с '+unit(id,F.LOAD)+' до '+
      item(id,F.BACKUP)(F.LOAD_AFTER)+'. В сумке предметы весят вдвое меньше. Защиту меняют вне боя.':
      acting?'Нет запасного модуля. Защиту меняют вне боя.':'Вы осматриваете снаряжение. Менять предметы можно только в свой ход.'
  }
  $('kitActive').onclick=()=>render(read(F.ACTIVE))
  function show(id=owner()){
    if(read(F.OUTCOME)||read(F.AUTOMATIC))return
    dismiss()
    render(id)
    dialog.hidden=false
    dialog.showModal?.()
    button.setAttribute('aria-expanded','true')
    $('closeGear').focus?.()
  }
  function key(e){
    if(e.code==='KeyI'||!dialog.hidden&&e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)dialog.hidden?show():hide()
      return true
    }
    return !dialog.hidden
  }
  function results(){
    const items=[]
    let skipped=0
    for(let id=0;id<read(F.UNITS);id++){
      if(game.readGame(F.UNIT,id,F.SIDE)<0)continue
      const bundle=[]
      for(let s=0;s<F.SLOT_COUNT;s++){
        const get=item(id,s),status=get(F.DISPOSITION)
        if(status===F.CARRIED||get(F.KIND)===F.EMPTY_GEAR)continue
        if(status===F.NO_STORAGE)skipped++
        const returned=status===F.RECOVERED||status===F.TROPHY
        const value=returned?get(F.RECOVERED_CONDITION)+'/'+get(F.MAX_CONDITION):
          status===F.NO_STORAGE?'нет места':status===F.BROKEN_ITEM?'поломка':'утрата'
        if(!returned&&status!==F.NO_STORAGE&&id>=read(F.CREW_COUNT))continue
        bundle.push('<span title="'+productTip(products.ItemKind[get(F.KIND)])+'">'+itemNames[get(F.KIND)]+' <em>'+value+'</em></span>')
      }
      if(bundle.length)items.push('<div><b>'+pilot(id)+'</b>'+bundle.join('')+'</div>')
    }
    const wild=read(F.GROUND_PLANET)>=0&&read(F.URBAN_KIND)<0,samples=read(F.SAMPLE_YIELD)
    const scrap=salvageRead(F.SALVAGE_PAD)>=0&&read(F.OUTCOME)===F.VICTORY?salvageRead(F.SALVAGE_HOLD):0
    const fittings=salvageParts.filter((_,i)=>scrap&(1<<i))
    if(scrap)items.unshift('<div><b>В челноке</b><span>'+fittings.join(', ')+' · продать или установить в порту</span></div>')
    $('lootSummary').textContent=(wild?'Медзапас +'+samples:'Трофеи '+(read(F.TROPHIES)+fittings.length))+
      ' · Возвращено '+read(F.RETURNED)+' · Потеряно '+read(F.LOST_ITEMS)
    const harvest=wild&&read(F.OUTCOME)===F.VICTORY?(samples?
      '<p>Из собранных образцов получим медикаменты · +'+samples+'</p>':
      '<p>Для пополнения медзапаса нужны образцы и свободное место.</p>'):''
    if(skipped)$('reportNotice').textContent='Нет места на складе. Оставлено вещей · '+skipped
    const warning=skipped?'<p>У вещей экипажа приоритет. Освободите место в порту. Осталось на поле · '+skipped+'</p>':''
    $('lootRows').innerHTML=warning+harvest+'<p>Потрачено зарядов · '+read(F.USED_CHARGES)+
      (read(F.ROSTER_ORIGIN)===F.VOYAGE?' · На склад поступит '+(read(F.TROPHIES)+read(F.RETURNED)):' · Учебные вещи не попадают на склад.')+'</p>'+
      (items.length?items.join(''):wild?'<p>Снаряжение отряда сохранено.</p>':'<p>Трофеев и потерь нет.</p>')
  }
  button.onclick=()=>show()
  $('closeGear').onclick=hide
  dialog.onclick=e=>{if(e.target===dialog)hide()}
  dialog.oncancel=hide
  return {key,refresh,hide,names,results}
}
