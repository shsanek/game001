const abilityNames=[
  'Контакт','Импульс','Фокус',
  'Вектор','Сдвиг','Искра','Фаза','Звон','Пик',
  'Напор','Ступор','Виток','Надлом','Реверс',
  ...Array.from({length:5},()=>['Импульс','Фокус']).flat(),
  'Выпад','Касание','Заслон','Скол','Стяжка','Размыкание','Созвучие','Петля','Таран',
  'Россыпь','Срез','Размах','Коридор'
]
// readGame returns the exact integer, including specialist bit 32.
function hasAction(mask,id){return mask>0&&Math.floor(mask/2**id)%2===1}
// A role belongs to the ready module, never to the pilot's background,
// raider speciality, reserve slot or the current number of charges.
function combatRole(F,role){
  switch(role){
    case F.ROLE_CLOSE:return {name:'Ближний бой',short:'Ближний',color:'#ffad79',path:'M3 5l7 7-7 7M21 5l-7 7 7 7'}
    case F.ROLE_REACH:return {name:'Вторая линия',short:'2-я линия',color:'#cfb3ff',path:'M3 4l8 8-8 8M12 4l8 8-8 8'}
    case F.ROLE_GUARD:return {name:'Защитник',short:'Защита',color:'#68ddce',path:'M12 2l9 4v5q0 7-9 11Q3 18 3 11V6Z M12 7v9M8 11h8'}
    case F.ROLE_RANGED:return {name:'Стрелок',short:'Стрелок',color:'#82caff',path:'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.1'}
    case F.ROLE_HYBRID:return {name:'Гибрид',short:'Гибрид',color:'#ffdc81',path:'M2 5l7 7-7 7M15 5a7 7 0 1 1 0 14M13 12h6'}
    default:return {name:'Без модуля',short:'Нет роли',color:'#abb9c7',path:'M3 7l9-5 9 5v10l-9 5-9-5zM8 12h8'}
  }
}
function roleIcon(F,role){
  const {color,path}=combatRole(F,role)
  return '<svg class="role-icon" style="color:'+color+'" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
}
function roleBadge(F,role,compact=false){
  const {color,name,short}=combatRole(F,role)
  return '<span class="role-badge" style="color:'+color+'">'+roleIcon(F,role)+(compact?short:name)+'</span>'
}
function skillRange(self,min,max){
  return self?'На себя':min===max?String(min):min+'–'+max
}
function skillDistance(range){
  return range==='На себя'?range:range+(range==='1'?' гекс':/[234]$/.test(range)?' гекса':' гексов')
}
function moduleRange(game,F,mask){
  if(mask<=0)return ''
  let min=Infinity,max=0
  for(const id of abilityNames.keys()){
    if(!hasAction(mask,id)||game.readGame(F.ABILITY,id,F.SELF_TARGET))continue
    min=Math.min(min,game.readGame(F.ABILITY,id,F.MIN_RANGE))
    max=Math.max(max,game.readGame(F.ABILITY,id,F.MAX_RANGE))
  }
  return max?skillDistance(skillRange(false,min,max)):''
}
function roleTip(game,F,role,kind=-1){
  if(role===F.ROLE_RANGED&&kind>=F.MOD_FAN&&kind<=F.MOD_BEAM)
    return 'Дробовик бьёт вплотную даже под контролем. В сектор попадают и свои.'
  const get=(id,k)=>game.readGame(F.ABILITY,id,k)
  switch(role){
    case F.ROLE_CLOSE:return 'Контролирует соседние гексы. Уход врага может вызвать ответ.'
    case F.ROLE_REACH:return 'Выпад через союзника на 2 гекса. Вплотную '+String(get(F.PIKE_REACH,F.CONTACT_PENALTY)).replace('-','−')+' к точности.'
    case F.ROLE_GUARD:return 'Защита +'+get(F.GUARD_TOUCH,F.PROTECTION)+', соседям +'+get(F.GUARD_TOUCH,F.ALLY_PROTECTION)+'. Заслон усиливает поле до следующего хода.'
    case F.ROLE_RANGED:return 'Нужен заряд. Вплотную и под контролем стреляет только дробовик.'
    case F.ROLE_HYBRID:return 'Вблизи контролирует соседей. От 2 гексов тратит заряд.'
    default:return 'Для действий нужен исправный модуль в руках.'
  }
}
// Keep effects short enough for comparison cards. All item-specific
// numerical profiles and costs come from the same API as combat.
function moduleSkill(game,F,id,actor=-1){
  const get=key=>game.readGame(F.ABILITY,id,key)
  const ap=get(F.VALUE),reach=get(F.MAX_RANGE),charge=get(F.CHARGE_COST)
  const adjusted=actor<0?-1:game.perkInfo(actor,id,F.SKILL_FATIGUE)
  const fatigue=adjusted>=0?adjusted:get(F.EXTRA)
  const accuracy=get(F.ACTION_BONUS),perCell=get(F.DISTANCE_BONUS)
  const self=!!get(F.SELF_TARGET),min=get(F.MIN_RANGE)
  const range=skillRange(self,min,reach)
  const guard='Себе +'+get(F.PROTECTION)+' к защите, соседям +'+get(F.ALLY_PROTECTION)
  const bonus=accuracy?'Точность '+(accuracy>0?'+':'−')+Math.abs(accuracy):''
  const wear=get(F.WEAR_COST),power=get(F.EFFECT_POWER)
  const angle=get(F.SECTOR_ANGLE)
  const effect=angle>0?'Сектор '+angle+'° · −'+get(F.SECTOR_LOSS)+' п. мощности за гекс после первого':{
    [F.CONTACT]:'Контроль соседей',
    [F.TICK_TOUCH]:bonus,
    [F.TICK_PUSH]:'Оттолкнуть на 1 гекс без урона',
    [F.COMB_TOUCH]:'Малый расход сил',
    [F.COMB_PHASE]:'Мимо защиты, только корпус',
    [F.FORK_TOUCH]:'Шанс верхней зоны '+get(F.ZONE_CHANCE)+'%',
    [F.FORK_CROWN]:'Только верхняя зона',
    [F.CORE_TOUCH]:bonus,
    [F.CORE_LOCK]:'Оглушение на ход при попадании · '+get(F.STUN_CHANCE)+'%',
    [F.WHIP_TOUCH]:bonus,
    [F.WHIP_FAULT]:'Порог травмы ниже на '+(100-get(F.TRAUMA_THRESHOLD))+'%',
    [F.WHIP_RETURN]:'Ответ на промах вблизи',
    [F.PIKE_REACH]:'Через союзника · вплотную '+String(get(F.CONTACT_PENALTY)).replace('-','−')+' к точности',
    [F.GUARD_TOUCH]:'Пассивно · '+guard,
    [F.GUARD_WALL]:guard,
    [F.MINE_CHIP]:'Только корпус · износ брони '+get(F.EFFECT_ARMOR)+'%',
    [F.PORT_HAUL]:'Подтягивает на 1 гекс без урона и снимает стойку',
    [F.DECK_TRIP]:'Снимает «Заслон» или «Реверс» · ещё +'+get(F.TARGET_FATIGUE_BONUS)+' усталости при попадании',
    [F.IRT_CHORD]:'При попадании соседям цели до +9 усталости. «Бастион» гасит волну.',
    [F.IRT_SNARE]:'Притягивает на гекс, снимает стойку и добавляет до '+(5+get(F.TARGET_FATIGUE_BONUS))+' усталости',
    [F.IRT_BASH]:'Оглушение щитом на ход · '+get(F.STUN_CHANCE)+'% при попадании'
  }[id]||(charge?(power===100?'Быстрый импульс':'Мощность '+power+'%'):'')
  const note=angle>0?'Бьёт вплотную и под контролем. Проверка для каждого бойца, включая своих. За весь сектор −1 заряд и −'+wear+' прочности.':
    id===F.GUARD_WALL?'До следующего хода. Действует сильнейшее поле. При смене, поломке или сдвиге заслон исчезает.':
    id===F.GUARD_TOUCH?'Поле действует без затрат ОД рядом с владельцем. Обе защиты усиливаются при перепаде до одного уровня.':
    id===F.PIKE_REACH?'Нужен открытый гекс между бойцом и целью. Он может быть пустым или с союзником. Перепад до одного уровня. Используется ближний навык.':
    self?'На себя до следующего хода. Бесплатный ответ на каждый промах соседа. Смена или поломка снимает эффект.':
    id===F.PORT_HAUL?'Между целью и стивидором нужен свободный гекс. «Бастион» защищает от перемещения.':
    id===F.TICK_PUSH?'Нужен свободный гекс за целью или сбоку с перепадом до одного уровня.':
    id===F.CORE_LOCK?'Мощность '+power+'%. При попадании цель получает ещё +'+get(F.TARGET_FATIGUE_BONUS)+' усталости. При оглушении пропускает ход и теряет контроль.':
    id===F.COMB_PHASE?'Вся мощность проходит напрямую. Без критического эффекта.':
    charge?'Обзор ограничивает дальность, высота увеличивает её. Под контролем и вплотную недоступно. −'+charge+' заряд'+(wear?', −'+wear+' прочности.':'.'):
    'Соседний гекс, перепад до одного уровня.'
  const stats=get(F.EFFECT_MAX)?'База '+get(F.EFFECT_MIN)+'–'+get(F.EFFECT_MAX)+' · напрямую '+get(F.EFFECT_DIRECT)+'% · износ '+get(F.EFFECT_ARMOR)+'%':''
  const penalty=perCell?'−'+Math.abs(perCell)+' за гекс после первого':''
  const hint=[effect,note,stats,bonus===effect?'':bonus,penalty].filter(Boolean).join(' · ')
  return {id,angle,name:abilityNames[id],ap,fatigue,min,reach,range,charge,wear,self,effect,hint,note,bonus,penalty}
}
function moduleGlyph(F,id){
  const paths={
    [F.FAN_SWEEP]:'M3 4 12 21 21 4M12 21V3M5 10 2 8M19 10l3-2',
    [F.SHEAR_CUT]:'M6 4 12 21 18 4M4 7h16M8 12h8',
    [F.BEAM_ARC]:'M2 7Q12-2 22 7M2 7 12 21 22 7M8 5l4 16 4-16',
    [F.BEAM_LANE]:'M8 3l4 18 4-18M4 10l3 3-3 3M20 10l-3 3 3 3',
    [F.TICK_TOUCH]:'M2 12h20m-7-7 7 7-7 7M7 6l6 6-6 6',
    [F.TICK_PUSH]:'M2 4q6 8 0 16M5 12h11m-5-5 5 5-5 5m8-11 3 6-3 6',
    [F.COMB_TOUCH]:'M15 2 5 13h6l-2 9 10-12h-6zM2 17l3-1M19 6l3-1',
    [F.COMB_PHASE]:'M4 3v18M9 3v18M14 3v5m0 8v5M1 12h21m-5-5 5 5-5 5',
    [F.FORK_TOUCH]:'M1 12h4l3-7 5 14 3-7h7M1 7h3m16 10h3',
    [F.FORK_CROWN]:'M3 17q0-12 9-12t9 12H3zm9-16v11m-4-4 4 4 4-4M7 21h10',
    [F.CORE_TOUCH]:'M12 2 22 12 12 22 2 12zM12 7l5 5-5 5-5-5z',
    [F.CORE_LOCK]:'M2 12a10 10 0 1 1 20 0 10 10 0 0 1-20 0M9 7v10M15 7v10',
    [F.WHIP_TOUCH]:'M18 5a9 9 0 1 0 3 7l-4 4m4-4 2 5M8 12a4 4 0 1 0 8 0',
    [F.WHIP_FAULT]:'M10 3A9 9 0 0 0 7 20m7 1A9 9 0 0 0 17 4M15 1 9 13h6L9 23',
    [F.WHIP_RETURN]:'M4 4v9q0 5 8 9 8-4 8-9V4l-8-2zM17 16q0-6-9-6m4-4-4 4 4 4',
    [F.PIKE_REACH]:'M2 17l5-3 5 3v4H2ZM3 12Q8 1 21 7m-5-5 5 5-6 4m-1 6h7m-3-3 3 3-3 3',
    [F.GUARD_TOUCH]:'M3 3q8 9 0 18M8 5q6 7 0 14M11 12h10m-5-5 5 5-5 5',
    [F.GUARD_WALL]:combatRole(F,F.ROLE_GUARD).path+'M1 7v8M23 7v8'
  }
  return paths[id]
}
