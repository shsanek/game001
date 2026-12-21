function battleIntent(F,intent){
  switch(intent){
    case F.INTENT_CARRY:return 'Уносит маяк в укрытие'
    case F.INTENT_ESCORT:return 'Прикрывает отход с маяком'
    case F.INTENT_RECOVER:return 'Спешит к обронённому маяку'
    case F.INTENT_RETAKE:return 'Отбивает маяк у отряда'
    case F.INTENT_REGROUP:return 'Отходит к своим'
    case F.INTENT_RESCUE:return 'Идёт на выручку'
    case F.INTENT_DEN:return 'Охраняет логово'
    case F.INTENT_DRIVE_OFF:return 'Гонит от логова'
    case F.INTENT_TAKEN:return 'Подбирает маяк'
    default:return ''
  }
}

// Display the same inputs as the simulation. Hovering and opening the log
// never issue a command, roll dice or persist a temporary preview.
function combatPanel(game,F,read,$,pilot){
  const journal=$('battleLog'),latest=$('latest'),status=$('statusPanel')
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const tile=(id,key)=>game.readGame(F.TILE,id,key)
  const action=id=>key=>game.readGame(F.ACTION,id,key)
  const damage=id=>key=>game.readGame(F.DAMAGE,id,key)
  const num=n=>String(n).replace('.',',').replace('-','−')
  const signed=n=>n>0?'+'+n:num(n)
  const species=id=>unit(id,F.SPECIES)
  const type=get=>known(get(F.ACTOR))?faunaAction(species(get(F.ACTOR)),get(F.ACTION_TYPE)):'Атака'
  const stance=get=>get(F.SELF_TARGET)===1
  const cost=get=>get(F.VALUE)+' ОД · +'+get(F.EXTRA)+' уст.'
  const spirit=['Стойкость','Уверенность','Сомнение','Паника','Бегство']
  const reasons=['Потеря здоровья','Потеря союзника','Бегство союзника','Потеря у противника',
    'Возвращение в строй','Окружение','Край поля','Маяк']
  const condition=id=>'Мораль · '+spirit[unit(id,F.MORALE)]+' · Навыки и защита '+unit(id,F.MORALE_PERCENT)+
    '% · Решимость '+unit(id,F.RESOLVE)
  const shields=[
    ['Здоровье','M7 2h6v5h5v6h-5v5H7v-5H2V7h5z'],
    ['Шлем','M2 10V8c0-8 16-8 16 0v7l-4 3v-6H6v6l-4-3ZM2 9h16'],
    ['Корпус','M3 3h4l3 3 3-3h4l2 5-3 2v8H4v-8L1 8zM7 10h6']
  ]
  // Forehead and coat, crest and shell, then corolla and stem.
  const anatomy={
    [F.SPARKPAW]:['M4 10 2 2l6 4h4l6-4-2 8-6 8ZM6 10l2 1m6-1-2 1','M10 3 2 8l3 2-1 5 6-2 6 2-1-5 3-2ZM6 8l4 2 4-2'],
    [F.SHELLBACK]:['M2 16V4l5 5 3-7 3 7 5-5v12ZM2 12h16','M2 16V9l4-6h8l4 6v7ZM2 9l8-2 8 2M6 3l4 4 4-4M10 7v9'],
    [F.NEEDLEBLOOM]:['M10 1l2 5 6-1-4 5 4 5-6-1-2 5-2-5-6 1 4-5-4-5 6 1Z','M9 18c5-6-3-10 2-16M10 13Q2 12 3 6q6 0 7 7m0-3q7 0 7-6-6 0-7 6']
  }
  function shield(index,value,label=shields[index][0],wild=0){
    const d=anatomy[wild]?.[index-1]||shields[index][1]
    return '<span class="shield" title="'+label+'"><svg viewBox="0 0 20 20" aria-label="'+label+'"><path d="'+d+'"/></svg>'+value+'</span>'
  }
  function protection(id){
    return shield(0,unit(id,F.HP)+'/'+unit(id,F.MAX_HP))+
      shield(1,unit(id,F.HEAD_ARMOR),faunaZone(species(id),true),species(id))+
      shield(2,unit(id,F.BODY_ARMOR),faunaZone(species(id),false),species(id))
  }
  // Read the strongest actual field after movement, ties and changes
  // of stance. A hidden guard's bonus is public, their identity isn't.
  function cover(id){
    const n=unit(id,F.PROTECTION)
    if(n<=0)return ''
    const source=unit(id,F.GUARD_SOURCE)
    const title=source>=0&&species(source)===F.SHELLBACK?'Свод':source>=0&&unit(source,F.GUARDING)?'Заслон':'Щит'
    return title+' +'+n+(source===id?'':source<0?' · вне обзора':' · '+pilot(source))
  }
  function role(id,compact=false){
    if(species(id)<=0)return roleBadge(F,unit(id,F.COMBAT_ROLE),compact)
    const signal=faunaSignal(id)
    return signal?'<span class="role-badge">'+faunaIcon(id)+signal+'</span>':''
  }
  function stats(id){
    const field=cover(id)
    return '<span class="protection">'+protection(id)+'<span class="morale'+unit(id,F.MORALE)+'">'+spirit[unit(id,F.MORALE)]+'</span></span>'+
      '<span class="combatRole">'+role(id)+(field?'<span>'+field+'</span>':'')+'</span>'
  }
  function vitals(id){
    const get=key=>unit(id,key)
    $('vitals').innerHTML=protection(id)
    const effects=statusEffects(id)
    const active=effects.length>1&&get(F.MORALE)===F.STEADY?effects.slice(1):effects
    const source=get(F.GUARD_SOURCE)
    const number=source>=0&&source!==id&&active.length===1?' · №'+String(source+1).padStart(2,'0'):''
    $('conditions').textContent=active[0][0]+(active.length>1?' +'+(active.length-1):number)
    $('conditions').className='morale'+get(F.MORALE)
    $('intel').title='Состояния (S) · '+effects.map(([name])=>name).join(' · ')+(cover(id)?' · '+cover(id):'')+
      ' · Здоровье '+get(F.HP)+'/'+get(F.MAX_HP)+' · Шлем '+get(F.HEAD_ARMOR)+'/'+get(F.MAX_HEAD_ARMOR)+
      ' · Корпус '+get(F.BODY_ARMOR)+'/'+get(F.MAX_BODY_ARMOR)
    $('fatigue').style?.setProperty?.('--used',100*get(F.FATIGUE)/Math.max(1,get(F.MAX_FATIGUE))+'%')
  }
  const known=id=>id<read(F.BATTLE_LIMIT)||read(F.COLUMNS)<=13||unit(id,F.CELL)>=0||!unit(id,F.HP)
  const cell=id=>read(F.COLUMNS)<=13||tile(id,F.VISIBLE)?id+1:'вне обзора'
  const who=id=>known(id)?pilot(id):'Вне обзора'
  const line=get=>{
    const modifiers=['Навык '+get(F.SKILL),'защита '+num(get(F.DEFENSE))]
    if(get(F.PROTECTION)>0){
      const source=get(F.GUARD_SOURCE)
      modifiers.push('в том числе щит +'+get(F.PROTECTION)+(source>=0?' ('+who(source)+')':''))
    }
    if(get(F.ACTION_BONUS))modifiers.push('действие '+signed(get(F.ACTION_BONUS)))
    if(get(F.CONTACT_PENALTY)<0)modifiers.push('вплотную '+signed(get(F.CONTACT_PENALTY)))
    if(get(F.REACH_CELL)>=0)modifiers.push('через гекс '+cell(get(F.REACH_CELL)))
    if(get(F.SURROUND))modifiers.push('окружение +'+get(F.SURROUND)+' ('+get(F.ADJACENT)+')')
    if(get(F.DEFENSE)-get(F.SURROUND)!==get(F.EFFECTIVE_DEFENSE))
      modifiers.push('итог защиты '+num(get(F.EFFECTIVE_DEFENSE)))
    if(get(F.DISTANCE_BONUS))modifiers.push('дальность '+signed(get(F.DISTANCE_BONUS)))
    if(get(F.HEIGHT_BONUS))modifiers.push('высота '+signed(get(F.HEIGHT_BONUS)))
    if(get(F.DIVERSION_PENALTY))modifiers.push('смена цели '+signed(get(F.DIVERSION_PENALTY)))
    return modifiers.join(' · ')
  }
  function result(i){
    const a=action(i),d=damage(i)
    if(stance(a))return a(F.ACTION_TYPE)===F.GUARD_WALL?moduleSkill(game,F,F.GUARD_WALL).effect:
      'Ответ на промах до следующего хода'
    if(a(F.PUSH_CELL)>=0)return ([F.PORT_HAUL,F.IRT_SNARE].includes(a(F.ACTION_TYPE))?'Притянут на гекс ':'Сдвиг на гекс ')+cell(a(F.PUSH_CELL))
    if(a(F.DRUM_HIT))return 'Взрыв бочки · гекс '+cell(a(F.TARGET))
    if(a(F.VICTIM)<0)return 'Помеха · гекс '+cell(a(F.TARGET))
    if(!a(F.HIT))return a(F.COVER_ROLL)>a(F.PASS_CHANCE)?'Укрытие':'Промах'
    const zone=faunaZone(species(a(F.VICTIM)),d(F.CRITICAL))
    if(d(F.REBIRTH_HP))return zone+' −'+d(F.ARMOR_LOST)+' · Пульсар · Здоровье '+d(F.REBIRTH_HP)
    return zone+' −'+d(F.ARMOR_LOST)+' · Здоровье −'+d(F.HP_LOST)+
      (d(F.HP_AFTER)===0?' · Выбыл':a(F.STUN_APPLIED)?' · Оглушение':
        a(F.STANCE_BROKEN)>0?' · Снят «'+abilityNames[a(F.STANCE_BROKEN)]+'»':'')
  }
  function summary(i){
    const a=action(i)
    const name=a(F.EVENT)===F.REACTED?'Реакция'+(species(a(F.ACTOR))>0||a(F.ACTION_TYPE)>F.FOCUSED?' · '+type(a):''):
      a(F.EVENT)===F.SCATTERED?'Отклонение':a(F.EVENT)===F.SECTOR_IMPACT?'Сектор · '+type(a):type(a)
    return name+' · '+who(a(F.ACTOR))+(a(F.VICTIM)>=0&&!stance(a)?' → '+who(a(F.VICTIM)):'')
  }
  function brief(i){
    const a=action(i)
    if(stance(a)||a(F.DRUM_HIT))return summary(i)+' · '+result(i)
    const odds=a(F.HIT_ROLL)?num(a(F.CHANCE))+'% · Бросок '+a(F.HIT_ROLL):
      num(a(F.PROBABILITY))+'% · Бросок '+a(F.COVER_ROLL)+' на проход '+a(F.PASS_CHANCE)+'%'
    return summary(i)+' · '+odds+' · '+result(i)
  }
  function journalEntry(i,intent){
    const a=action(i),d=damage(i)
    const parts=['Раунд '+a(F.ACTION_ROUND)+' · Гексы '+cell(a(F.FROM_CELL))+' → '+cell(a(F.AIM_CELL))+
      (a(F.VALUE)?' · '+cost(a):'')]
    if(a(F.CHARGE_COST)&&known(a(F.ACTOR)))parts.push((species(a(F.ACTOR))>0?'Запас игл −':'Расход заряда −')+a(F.CHARGE_COST))
    if(a(F.WEAR_COST))parts.push('Прочность модуля −'+a(F.WEAR_COST))
    if(a(F.OBSTRUCTIONS)){
      parts.push('Первичная цель '+num(a(F.AIM_CHANCE))+'% × '+a(F.PASS_CHANCE)+'% → '+num(a(F.PROBABILITY))+'%')
      parts.push('Помехи ×'+a(F.OBSTRUCTIONS)+' · Бросок '+a(F.COVER_ROLL)+
        ' при '+a(F.PASS_CHANCE)+'%'+(a(F.AIM_CELL)!==a(F.TARGET)?' · Гекс '+cell(a(F.TARGET)):''))
    }
    if(a(F.HIT_ROLL)){
      parts.push(line(a))
      parts.push('Бросок '+a(F.HIT_ROLL)+' при '+num(a(F.CHANCE))+'% · Дистанция '+a(F.DISTANCE))
    }
    if(stance(a))parts.push(moduleSkill(game,F,a(F.ACTION_TYPE)).note)
    if(a(F.PUSH_CELL)>=0)parts.push('Один гекс, без урона. Контроль пересчитан.')
    const skill=key=>game.readGame(F.ABILITY,a(F.ACTION_TYPE),key)
    if(a(F.ACTION_TYPE)===F.DECK_TRIP&&a(F.HIT))parts.push('Усталость цели +'+a(F.DEFENDER_FATIGUE))
    if(a(F.CHORD_AFFECTED)>0){
      const list=[]
      for(let j=0;j<read(F.CREW_COUNT);++j)if(a(F.CHORD_AFFECTED)&1<<j)list.push(pilot(j))
      parts.push('Эхо · до +9 усталости · '+list.join(', '))
    }
    if(a(F.STUN_ROLL))parts.push('Оглушение · Бросок '+a(F.STUN_ROLL)+' при '+skill(F.STUN_CHANCE)+'% · '+
      (a(F.STUN_APPLIED)?'Пропуск хода и потеря контроля':'Цель сохранила ход'))
    if(a(F.DRUM_HIT)){
      const known=[]
      for(let u=0;u<read(F.UNITS);u++)if(a(F.DRUM_STUNNED)&1<<u)known.push(who(u))
      parts.push('Завалы на месте бочки и рядом'+(known.length?'<br>Оглушение на ход · '+known.join(', '):''))
    }else if(a(F.HIT)&&a(F.PUSH_CELL)<0){
      const target=species(a(F.VICTIM)),critical=d(F.CRITICAL)
      parts.push('Зона '+d(F.ZONE_ROLL)+' · '+faunaZone(target,critical)+' ×'+(critical?num(d(F.ZONE_PERCENT)/100):1))
      if(d(F.FAULT_ACTIVE))parts.push('Изъян · По временной травме +20%')
      if(d(F.POWER_PERCENT)!==100)parts.push('Мощность '+d(F.POWER_PERCENT)+'% для обоих бросков')
      parts.push('Износ '+d(F.ARMOR_ROLL)+' × '+d(F.ARMOR_PERCENT)+'% → '+d(F.ARMOR_DAMAGE)+
        ' · Броня '+d(F.ARMOR_BEFORE)+' → '+d(F.ARMOR_AFTER))
      parts.push('Урон '+d(F.REGULAR_ROLL)+' · Доля '+d(F.DIRECT_PERCENT)+'% · Напрямую '+
        num(d(F.DIRECT_DAMAGE))+' · Сверх брони '+d(F.OVERFLOW_DAMAGE))
      if(d(F.RECEIVED_PERCENT)!==100)parts.push('Принятый урон · '+d(F.RECEIVED_PERCENT)+'%')
      if(d(F.PLATING_PERCENT)!==100)parts.push('Износ после защиты · '+num(d(F.PLATING_PERCENT))+'%')
      parts.push('Здоровье '+d(F.HP_BEFORE)+' → '+d(F.HP_AFTER))
      const wound=d(F.INFLICTED_INJURY)
      if(wound>=0)parts.push('Травма · '+(target>0?faunaWound(wound):injuries[wound][0]))
      if(a(F.ACTION_TYPE)===F.WHIP_FAULT)parts.push('Надлом · Порог травмы ниже на '+(100-skill(F.TRAUMA_THRESHOLD))+'%')
      if(d(F.INJURY_FACTOR)!==100)parts.push('Разлом · порог ×0,66 · '+
        (d(F.INJURY_LIMIT)?'пройдено до '+d(F.INJURY_LIMIT)+'%':'урон ниже 10'))
    }
    if(a(F.DEFENDER_FATIGUE))parts.push('Усталость цели +'+a(F.DEFENDER_FATIGUE))
    const title=(intent&&a(F.EVENT)===F.ATTACKED?intent+' · ':'')+brief(i)
    return '<article><details><summary>'+title+'</summary>'+parts.join('<br>')+'</details></article>'
  }
  const check=id=>key=>game.readGame(F.CHECK,id,key)
  function checkEntry(i){
    const c=check(i),before=c(F.BEFORE),after=c(F.AFTER)
    if(!known(c(F.ACTOR)))return ''
    const source=c(F.SOURCE)===c(F.ACTOR)?'':' · '+who(c(F.SOURCE))
    const result=before===after?'Без изменений · '+spirit[after]:spirit[before]+' → '+spirit[after]
    const verb=[F.RECOVER,F.ENEMY_LOST,F.RALLIED].includes(c(F.CAUSE))?'Подъём':'Стойкость'
    return '<article><details><summary>Мораль · '+who(c(F.ACTOR))+' · '+result+'</summary>Раунд '+c(F.ACTION_ROUND)+
      ' · '+reasons[c(F.CAUSE)]+source+'<br>Решимость '+c(F.RESOLVE)+' · Рядом своих '+c(F.ALLIES)+
      ' · Чужих '+c(F.ENEMIES)+'<br>'+verb+' '+c(F.CHANCE)+'% · Бросок '+c(F.CHECK_ROLL)+'</details></article>'
  }
  function renderJournal(){
    let html='<div class="logHeading"><strong>Журнал боя</strong><button data-dismiss type="button" aria-label="Свернуть журнал">×</button></div>'
    const count=read(F.ATTEMPTS),checks=read(F.CHECKS)
    const beacon=read(F.BEACON_CELL),den=read(F.DEN_CELL)
    if(beacon>=0&&!read(F.OUTCOME)){
      const owner=read(F.BEACON_HOLDER)
      const label=owner>=0?pilot(owner):tile(beacon,F.OCCUPANT)>=0?'На земле под охраной':'Завершите здесь движение, чтобы подобрать маяк'
      html+='<p>Похищенный маяк · Гекс '+cell(beacon)+' · '+label+'</p>'
    }
    if(den>=0&&!read(F.OUTCOME))html+='<p>Логово · Гекс '+cell(den)+' · Взрослые особи отгоняют чужаков в радиусе трёх гексов.</p>'
    const events=[],orders=new Map()
    for(let i=0;i<read(F.RECORDS);i++){
      const log=key=>game.readGame(F.LOG,i,key)
      if(!known(log(F.ACTOR)))continue
      const intent=battleIntent(F,log(F.AI_INTENT))
      if(intent&&log(F.EVENT)===F.ATTACKED)orders.set(log(F.SEQUENCE),intent)
      if([F.MOVED,F.USED_PIPE,F.INTERRUPTED].includes(log(F.EVENT))&&log(F.TARGET)>=0)events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:log(F.VALUE),fatigue:log(F.EXTRA),
        item:(intent?intent+' · ':'')+(log(F.EVENT)===F.USED_PIPE?'Техническая труба':log(F.EVENT)===F.MOVED?'Переход':'Остановка')+' · Гекс '+cell(log(F.TARGET))
      })
      if([F.DOOR_OPENED,F.DOOR_CLOSED].includes(log(F.EVENT)))events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:log(F.VALUE),
        item:'Дверь '+(log(F.TARGET)+1)+(log(F.EVENT)===F.DOOR_OPENED?' открыта':' закрыта')
      })
      if(log(F.EVENT)>=F.SALVAGE_AGREED&&log(F.EVENT)<=F.SALVAGE_LEFT)events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:0,fatigue:0,
        item:['Раздел согласован','Снято','Погружено','Челнок отчалил'][log(F.EVENT)-F.SALVAGE_AGREED]+
          (log(F.ITEM_SLOT)<0?'':' · '+salvageParts[log(F.ITEM_SLOT)])
      })
      if([F.CRATE_TAKEN,F.SHUTTLE_CALLED_IN,F.SHUTTLE_LAUNCHED].includes(log(F.EVENT)))events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:0,fatigue:0,
        item:[supplyField()===F.STORY_STAGE_COLD?'Кассета с узла I':supplyField()?'Лекарства у нас':convoyStage()===F.STORY_STAGE_CRASH?'Маяк у проводника':convoyStage()===F.STORY_STAGE_FILTERS?'Фильтры у нас':convoyStage()===F.STORY_STAGE_PROOF?'Самописец у нас':
          echoField()===F.STORY_STAGE_PAPERS?'Дело изъято':echoField()===F.STORY_STAGE_TAPE?'Кассета у нас':'Контейнер в руках','Челнок вызван','Челнок взлетел'][log(F.EVENT)-F.CRATE_TAKEN]
      })
      if([F.SHIFT_POWERED,F.SHIFT_LIFTED,F.SHIFT_SAVED].includes(log(F.EVENT)))events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:0,fatigue:0,
        item:['Подано питание из шахты','Смена поднялась на галерею',convoyStage()===F.STORY_STAGE_MINE?'Смена выведена из шахты':'Смена выведена из цеха'][log(F.EVENT)-F.SHIFT_POWERED]
      })
      if([F.DRILL_STARTED,F.MINE_LIFTED].includes(log(F.EVENT)))events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:0,fatigue:0,
        item:log(F.EVENT)===F.DRILL_STARTED?'Бур запущен · первая волна':'Челнок взлетел с рудой'
      })
      if(log(F.EVENT)===F.LINKED_TERMINAL)events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:0,item:supplyField()===F.STORY_STAGE_COLD?'Узел II работает':supplyField()?'Второй ящик у нас':echoField()===F.STORY_STAGE_AIR?'Начало эфира':
          echoField()===F.STORY_STAGE_PAPERS?'Номер сверен':'Копирование запущено',fatigue:0
      })
      if(log(F.EVENT)===F.ACTIVATED_PERK)events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:log(F.VALUE),
        item:perkCatalog[log(F.ITEM_SLOT)][0]+(log(F.ITEM_SLOT)===F.PERK_TAUNT?' → '+who(log(F.VICTIM)):''),fatigue:log(F.EXTRA)
      })
      if(log(F.EVENT)===F.EQUIPPED)events.push({
        sequence:log(F.SEQUENCE),name:pilot(log(F.ACTOR)),ap:log(F.VALUE),
        item:log(F.ITEM_SLOT)===F.BACKUP?'Смена модуля':'Смена энергоячейки'
      })
    }
    if(!count&&!checks&&!events.length)html+='<p>Пока нет записей.</p>'
    let a=0,c=0,s=0
    while(a<count||c<checks||s<events.length){
      const step=a<count?action(a)(F.SEQUENCE):-1
      const nextCheck=c<checks?check(c)(F.SEQUENCE):-1
      if(s<events.length&&events[s].sequence>=Math.max(step,nextCheck)){
        const event=events[s++]
        html+='<article><strong>'+event.item+' · '+event.name+'</strong>Расход '+event.ap+' ОД'+(event.fatigue?' · +'+event.fatigue+' уст.':'')+'</article>'
        continue
      }
      if(nextCheck>step){
        html+=checkEntry(c++)
        continue
      }
      while(a<count&&action(a)(F.SEQUENCE)===step)html+=journalEntry(a++,orders.get(step))
      if(c<checks&&check(c)(F.SEQUENCE)===step){
        let rows='',changed=0,total=0
        while(c<checks&&check(c)(F.SEQUENCE)===step){
          if(check(c)(F.BEFORE)!==check(c)(F.AFTER))changed++
          rows+=checkEntry(c++)
          total++
        }
        if(rows)html+=total===1?rows:'<details><summary>Мораль · Проверок '+total+' · Изменений '+changed+'</summary>'+rows+'</details>'
      }
    }
    journal.innerHTML=html
  }
  journal.onclick=e=>{if(e.target.closest?.('[data-dismiss]'))showJournal(false)}
  function showJournal(show=journal.hidden){
    journal.hidden=!show
    $('reportJournal').setAttribute?.('aria-expanded',String(show))
    $('results').setAttribute?.('aria-expanded',String(show))
    if(show){latest.hidden=true;hideStatus();renderJournal();journal.scrollTop=0;journal.focus?.()}
  }
  function hideStatus(){
    const visible=!status.hidden
    status.hidden=true
    $('intel').setAttribute('aria-expanded','false')
    return visible
  }
  function statusEffects(id){
    const get=key=>unit(id,key)
    const effects=[]
    const add=(name,detail)=>effects.push([name,detail])
    add(spirit[get(F.MORALE)],'Навыки и защита '+get(F.MORALE_PERCENT)+'% · Решимость '+get(F.RESOLVE))
    if(get(F.STUN_TURNS))add('Оглушение','Пропустит ближайший ход. Соседние гексы вне контроля.')
    if(get(F.DEFLECTING))add('Реверс','Отвечает на промах соседа до следующего хода. Смена или поломка модуля снимает эффект.')
    if(get(F.PROTECTION)>0){
      const source=get(F.GUARD_SOURCE),wall=source>=0&&unit(source,F.GUARDING)
      const dome=source>=0&&species(source)===F.SHELLBACK
      const detail=source===id?(dome?'Свой панцирь':'Свой модуль'):source<0?'Источник вне обзора':pilot(source)+' · Гекс '+cell(unit(source,F.CELL))
      add((dome?'Свод':wall?'Заслон':'Щит')+' +'+get(F.PROTECTION),detail+'. Бонус к обеим защитам. Учитывается сильнейшее поле.')
    }
    if(id<read(F.CREW_COUNT)&&get(F.WILD_POLLEN)>0)add('Пыльца','При начале хода в облаке +'+get(F.WILD_POLLEN)+' усталости.')
    if(get(F.CONTROL_COUNT))add('Под контролем','При выходе возможна реакция. Стрелять можно только из дробовика.')
    if(get(F.TAUNT_SOURCE)>=0)add('Вызов','Цель на ближайший ход — '+pilot(get(F.TAUNT_SOURCE))+'. Если пути нет, противник выберет другую цель.')
    if(get(F.RALLIED_THIS_ROUND))add('Маяк','Проверка уже была в этом раунде.')
    if(get(F.SUPPRESSION))add('Помеха','Оба навыка −'+Math.min(100,get(F.SUPPRESSION)*10)+'% до конца хода.')
    if(get(F.REBIRTH_USED))add('Пульсар',get(F.REBIRTH_ACTIVE)?'Обе защиты, решимость и инициатива +15.':'Спасение в этом бою израсходовано.')
    if(get(F.FIRST_NEXT))add('Зажигание','Ранний ход в следующем раунде.')
    if(get(F.ISOLATED))add('Отшельник','Навыки, защита и решимость +15%.')
    if(get(F.ACTIVE_AEGIS))add('Бастион','Урон и износ брони вдвое ниже до следующего хода.')
    if(get(F.ACTIVE_FLARE))add('Корона','Урон +25%.')
    if(get(F.EVADE_BONUS))add('Мерцание','Защита +'+get(F.EVADE_BONUS))
    if(get(F.ADAPTATION))add('Настройка','Точность +'+get(F.ADAPTATION))
    if(get(F.TARGET_LOCK))add('Метка',species(id)>0?'Следующее попадание · '+faunaZone(species(id),true):'Следующее попадание придётся в шлем.')
    const mask=get(F.INJURY_MASK)
    injuries.forEach(([name,detail],i)=>{if(mask&(1<<i))add(species(id)>0?faunaWound(i):name,detail)})
    return effects
  }
  function profile(id){
    const get=key=>unit(id,key)
    const effects=statusEffects(id),wild=species(id)
    const actions=abilityNames.map((name,key)=>{
      if(!hasAction(get(F.AVAILABLE_ACTIONS),key))return ''
      const skill=moduleSkill(game,F,key)
      return faunaAction(wild,key)+' · '+skillRange(skill.self,skill.min,Math.min(skill.reach,get(F.SIGHT_RANGE))).toLowerCase()
    }).filter(Boolean)
    const speciality=get(F.FOE_ROLE)
    const foe=get(F.SIDE)===F.PIRATES
    if(wild>0){
      const signal=faunaSignal(id),detail=faunaDetails(id)
      if(detail)effects.unshift([signal||'Повадка',detail+(get(F.WILD_PHASE)===F.WILD_WARNING?' Оглушение сорвёт подготовку.':'')])
      effects.push(['Поведение',faunaHabit(wild)])
      effects.push(['Действия',(actions.join(', ')||'Нет действий')+
        (wild===F.NEEDLEBLOOM||wild===F.SUNCROWN?' · Залпов осталось '+get(F.CHARGES):'')])
    }else{
      const gear=slot=>fieldName(id,game.itemInfo(id,slot,F.KIND))
      const active=get(F.COMBAT_ROLE)
      const charge=active===F.ROLE_RANGED||active===F.ROLE_HYBRID?' · Заряд '+get(F.CHARGES):''
      const module=gear(F.MODULE)
      const condition=active===F.ROLE_NONE&&game.itemInfo(id,F.MODULE,F.KIND)!==F.EMPTY_GEAR?'Модуль сломан':'Нет действий'
      if(speciality>=F.RAIDER_MINER){
        const skill=moduleSkill(game,F,raiderTitles[speciality][2])
        const available=hasAction(get(F.AVAILABLE_ACTIONS),skill.id)
        effects.unshift([skill.name,available?skill.ap+' ОД · +'+skill.fatigue+' уст. · '+skill.effect:'Сейчас недоступно'])
      }
      if(foe)effects.push(['Поведение',raiderHabit(speciality,game.itemInfo(id,F.MODULE,F.KIND))],
        ['В сумке',gear(F.BACKUP)],['Шлем и костюм',gear(F.HELMET)+' · '+gear(F.SUIT)])
      const tip=get(F.GUARDING)?moduleSkill(game,F,F.GUARD_WALL).effect+' до следующего хода.':roleTip(game,F,active,game.itemInfo(id,F.MODULE,F.KIND))
      effects.unshift([module,(actions.join(', ')||condition)+charge],[role(id),tip])
    }
    if(foe)effects.push(['Опыт до дележа',get(F.FOE_XP)])
    const rows=effects.map(([name,detail])=>'<p><b>'+name+'</b> · '+detail+'</p>')
    if(id<read(F.CREW_COUNT)){
      const learned=perkCatalog.filter((_,i)=>game.perkInfo(id,i,F.PERK_KNOWN))
      if(learned.length)rows.push('<details><summary>Перки · '+learned.length+'</summary>'+
        learned.map(([name,detail])=>'<p><b>'+name+'</b> · '+detail+'</p>').join('')+'</details>')
    }
    const title=speciality>=F.CHOIR_VOICE?'Хор Ирт':speciality>=F.RAIDER_MINER?raiderNames[id-read(F.BATTLE_LIMIT)]:speciality>0?raiderTitles[speciality][0]:''
    return '<section><span class="statusFace" data-actor="'+id+'" aria-hidden="true"></span><strong>'+pilot(id)+(title?' · '+title:'')+'</strong><p>Здоровье '+get(F.HP)+'/'+get(F.MAX_HP)+
      ' · '+faunaZone(wild,true)+' '+get(F.HEAD_ARMOR)+' · '+faunaZone(wild,false)+' '+get(F.BODY_ARMOR)+'</p><p>'+get(F.AP)+
      ' ОД · Усталость '+get(F.FATIGUE)+'/'+get(F.MAX_FATIGUE)+' · Инициатива '+get(F.INITIATIVE)+'</p>'+rows.join('')+'</section>'
  }
  function showStatus(){
    if(!status.hidden)return hideStatus()
    if(read(F.AUTOMATIC)||read(F.OUTCOME))return
    showJournal(false)
    const actor=read(F.ACTIVE),dest=read(F.SELECTED),target=tile(dest,F.OCCUPANT)
    const other=target>=0&&target!==actor&&tile(dest,F.VISIBLE)
    const get=game.actionInfo
    const attack=other&&get(F.AIM_CELL)===dest&&get(F.REASON)===F.READY
    const odds=attack?'<div class="odds"><strong>'+type(get)+' · '+num(get(F.PROBABILITY))+'%</strong><p>'+
      line(get)+'</p><p>'+moduleSkill(game,F,get(F.ACTION_TYPE),actor).hint+'</p>Порог '+num(get(F.CHANCE))+'% · Проход помех '+get(F.PASS_CHANCE)+'%</div>':''
    status.innerHTML='<button data-dismiss aria-label="Закрыть состояния">×</button>'+odds+'<div class="profiles">'+
      profile(actor)+(other?profile(target):'')+'</div>'
    for(const element of status.querySelectorAll?.('.statusFace')||[])
      outfitPortrait(element,Number(element.dataset.actor),true)
    status.hidden=false
    status.scrollTop=0
    status.focus?.()
    $('intel').setAttribute('aria-expanded','true')
  }
  $('intel').onclick=$('targetFace').onclick=showStatus
  status.onclick=e=>{if(e.target.closest?.('[data-dismiss]'))hideStatus()}
  latest.onclick=()=>showJournal()
  let lastAttack=-1
  function refresh(){
    hideStatus()
    if(read(F.OUTCOME)||!read(F.ATTEMPTS)){
      lastAttack=-1
      latest.hidden=true
    }else if(lastAttack!==action(0)(F.SEQUENCE)){
      lastAttack=action(0)(F.SEQUENCE)
      latest.hidden=!journal.hidden
      const i=action(0)(F.EVENT)===F.SCATTERED&&action(1)(F.SEQUENCE)===action(0)(F.SEQUENCE)?1:0
      const title=brief(i)+(i?' · Отклонение':'')
      const a=action(i)
      latest.textContent=stance(a)||a(F.DRUM_HIT)?title:
        (a(F.EVENT)===F.REACTED&&a(F.ACTION_TYPE)!==F.WHIP_RETURN?'Реакция':type(a))+' · Бросок '+(a(F.HIT_ROLL)||a(F.COVER_ROLL))+' · '+result(i)
      latest.title=title+' · Подробнее (J)'
      if(a(F.EVENT)===F.SECTOR_IMPACT){
        const reports=[]
        let hits=0,allies=0
        for(let j=0;j<read(F.ATTEMPTS)&&action(j)(F.SEQUENCE)===lastAttack;j++){
          const ray=action(j)
          if(ray(F.HIT)){
            hits++
            if((ray(F.VICTIM)<read(F.BATTLE_LIMIT))===(ray(F.ACTOR)<read(F.BATTLE_LIMIT)))allies++
          }
          reports.push(brief(j))
        }
        latest.textContent=type(a)+' · Попадания '+hits+' из '+reports.length+(allies?' · По своим '+allies:'')
        latest.title=reports.reverse().join('\n')+' · Подробнее (J)'
      }
    }
    if(!journal.hidden)renderJournal()
  }
  function report(){
    return action(0)(F.SEQUENCE)===read(F.REVISION)?brief(0):''
  }
  showJournal(false)
  return {stats,cover,vitals,line,refresh,report,showJournal,condition,hideStatus,showStatus}
}
