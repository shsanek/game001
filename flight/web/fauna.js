// Display names only. The pack roster, movement, natural actions, reserves
// and actual yield are read from the campaign, including on a resumed turn.
function faunaSpecial(species){
  return ['','сигнальщик','купол','пыльник','двойник'][species]
}
function faunaName(species,form=F.WILD_COMMON){
  const name=['','Искролап','Панцирник','Иглоцвет','Светоч'][species]||''
  if(!name)return ''
  if(form===F.WILD_SPECIAL)return name+'-'+faunaSpecial(species)
  return (form===F.WILD_YOUNG?'Юный ':form===F.WILD_ELDER?'Матёрый ':'')+name
}
function faunaAction(species,type){
  if(species===F.SUNCROWN)return type===F.FOCUSED?'Солнечная искра':type===F.PULSE?'Парная искра':'Хлёст корней'
  if(species===F.NEEDLEBLOOM)return type===F.PULSE?'Залп игл':'Хлёст корней'
  if(species===F.SHELLBACK)return 'Натиск'
  if(species===F.SPARKPAW)return 'Рывок'
  return abilityNames[type]
}
function faunaHabit(species){
  if(species===F.SUNCROWN)return 'Ищет высоту и открытые цели. После пяти вспышек сближается.'
  if(species===F.SPARKPAW)return 'Быстро сближается, выбирает ослабленных и окружённых.'
  if(species===F.SHELLBACK)return 'Защищён панцирем. Удерживает позицию рядом с целью.'
  if(species===F.NEEDLEBLOOM)return 'Атакует издалека, вблизи бьёт корнями.'
  return ''
}
function faunaZone(species,critical){
  if(species===F.NEEDLEBLOOM||species===F.SUNCROWN)return critical?'Венчик':'Стебель'
  if(species===F.SHELLBACK)return critical?'Гребень':'Панцирь'
  if(species===F.SPARKPAW)return critical?'Лоб':'Шкура'
  return critical?'Шлем':'Корпус'
}
function faunaWound(type){
  return ['Повреждение придатка','Травма опоры','Глубокая рана','Ушиб опоры','Ушиб придатка',
    'Смещение сочленения','Трещина покрова','Надрыв придатка','Трещина пластины','Разрыв придатка',
    'Растяжение','Травма рецепторов','Спазм','Тяжёлая контузия','Оглушение',
    'Ожог опоры','Ожог придатка','Ожог рецепторов','Глубокий ожог'][type]||'Ранение'
}
function faunaIcon(id){
  const form=game.readGame(F.UNIT,id,F.WILD_FORM)
  if(form<=0)return ''
  const phase=game.readGame(F.UNIT,id,F.WILD_PHASE)
  const color=phase===F.WILD_WARNING?'#ffcb71':phase===F.WILD_RELEASE?'#80ffb4':
    form===F.WILD_YOUNG?'#ffc9a9':form===F.WILD_ELDER?'#ff955e':'#8de4f8'
  const path=phase===F.WILD_WARNING?'M12 3 2 21h20ZM12 10v4m0 3v.2':phase===F.WILD_RELEASE?
    'M12 2v20M3 7l18 10M3 17 21 7':form===F.WILD_YOUNG?'M5 8l7 8 7-8':
    form===F.WILD_ELDER?'M3 19l9-8 9 8M3 11l9-8 9 8':'M4 4l8 8 8-8M12 12v9'
  return '<svg class="role-icon" style="color:'+color+'" aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
}
function faunaSignal(id){
  const get=key=>game.readGame(F.UNIT,id,key)
  const species=get(F.SPECIES),form=get(F.WILD_FORM),phase=get(F.WILD_PHASE)
  if(form===F.WILD_YOUNG||form===F.WILD_ELDER){
    const who=get(F.WILD_FOLLOW)
    return who<0?'':(form===F.WILD_YOUNG?'Бежит к №':'Опекает №')+String(who-read(F.BATTLE_LIMIT)+1).padStart(2,'0')
  }
  if(form!==F.WILD_SPECIAL||phase<0)return ''
  const move=['','Зов молодняка','Защитный свод','Пыльца · '+get(F.WILD_RADIUS)+' гекса','Парные искры'][species]
  return phase===F.WILD_WARNING?move+' в следующем раунде':phase===F.WILD_RELEASE?move+' · сейчас':''
}
function faunaDetails(id){
  const get=key=>game.readGame(F.UNIT,id,key)
  const species=get(F.SPECIES),form=get(F.WILD_FORM)
  if(form===F.WILD_YOUNG)return 'При сомнении, панике или потере половины здоровья ищет старших.'+
    (species===F.SPARKPAW?' На зов бежит к сигнальщику.':species===F.SHELLBACK?' Прячется под раскрытым сводом.':'')
  if(form===F.WILD_ELDER)return 'Держится у молодых. Сначала старается отбить того, кто подошёл к ним вплотную.'
  if(form!==F.WILD_SPECIAL)return ''
  const guard=key=>game.readGame(F.ABILITY,F.GUARD_WALL,key)
  if(species===F.SPARKPAW)return 'Раскрывает раздвоенный гребень и замирает. Через раунд молодые Искролапы сбегутся к нему.'
  if(species===F.SHELLBACK)return 'Поднял пластины — через раунд раскроет свод. Защита +'+guard(F.PROTECTION)+', соседям +'+guard(F.ALLY_PROTECTION)+'.'
  if(species===F.NEEDLEBLOOM)return 'Зелёные бутоны набухают за раунд до выброса пыльцы. В радиусе '+get(F.WILD_RADIUS)+' гексов бойцы получают +'+get(F.WILD_POLLEN)+' усталости в начале хода.'
  return 'Разводит две искры. Через раунд сможет выпустить обе за ход. Вплотную бьёт только корнями.'
}
function faunaRoster(id,detail=false){
  const kinds=new Map()
  for(let slot=0;slot<12;++slot){
    const species=game.readGame(F.FLEET,id,slot<6?F.FLEET_KIND0+slot:F.FLEET_KIND6+slot-6)
    if(species<=0)continue
    const form=detail?game.readGame(F.FLEET,id,F.FLEET_FORM0+slot):0
    if(!kinds.has(species))kinds.set(species,[0,0,0,0])
    kinds.get(species)[form]++
  }
  return Array.from(kinds,([species,counts])=>{
    const [regular,young,elder,special]=counts,n=regular+young+elder+special
    const names=[regular&&(regular===1?'обычный':regular+' обычных'),young&&(young===1?'юный':young+' молодых'),
      elder&&'матёрый',special&&faunaSpecial(species)].filter(Boolean)
    return faunaName(species)+(n>1?' ×'+n:'')+(detail&&regular<n?' ('+names.join(', ')+')':'')
  }).join(' · ')
}
function faunaEncounter(id){
  const roster=faunaRoster(id,true)
  const kind=game.readGame(F.FLEET,id,F.FLEET_SPECIES)
  for(let slot=0;slot<12;++slot){
    if(game.readGame(F.FLEET,id,F.FLEET_FORM0+slot)!==F.WILD_SPECIAL)continue
    const species=game.readGame(F.FLEET,id,slot<6?F.FLEET_KIND0+slot:F.FLEET_KIND6+slot-6)
    return roster+'. '+['','Следите за раздвоенным гребнем сигнальщика.','Перед защитой купол поднимает пластины.',
      'Перед выбросом пыльцы набухают зелёные бутоны.','Перед двойной вспышкой искры расходятся в стороны.'][species]
  }
  return roster+'. '+(roster.includes(' · ')?faunaName(kind)+' ведёт стаю. ':'')+faunaHabit(kind)
}
function faunaLabel(id){
  const roster=faunaRoster(id)
  return roster.includes(' · ')?'Стая ×'+game.readGame(F.FLEET,id,F.FLEET_SIZE):roster
}
