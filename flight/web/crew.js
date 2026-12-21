// Employee numbers survive reordering. The recruit profile also survives
// hiring in another order and controls both the name and the 3D model.
const crewNames=['Лев','Ида','Ниа','Ян','Сана','Тео','Рей','Лина','Арес','Лея',
  'Каир','Марк','Тая','Финн','Мика','Альт','Ирис','Энна','Рон','Ева','Дан','Лис','Омар','Юна','Сэм','Ада','Тим','Эми']

const crewOrigins=['Докер','Штурман','Связист','Стажёр','Техник каравана','Гидропонист','Спасатель','Беженец']
const crewTraits=['Сдержанность','Проворство','Выносливость','Устойчивость','Живучесть','Стойкость к травмам',
  'Ловкость','Крепкое здоровье','Неуклюжесть','Хрупкость','Робость','Медлительность','Сомнения']
const crewStats=['Здоровье','Запас сил','Решимость','Инициатива','Ближний навык','Дальний навык','Ближняя защита','Дальняя защита']
const crewAliases=['Ветер','Вега','Север','Норд','Искра','Скат','Риф','Эхо','Флюс','Лира','Ромб','Мох','Мята','Кедр',
  'Сойка','Вольт','Волна','Тень','Кварц','Заря','Яр','Блик','Маяк','Комета','Лёд','Нота','Гул','Ива']
function crewNameByProfile(profile){
  const n=crewNames.length,index=profile%n
  if(profile<n)return crewNames[index]
  return crewNames[index]+' «'+crewAliases[(index+Math.floor(profile/n))%crewAliases.length]+'»'
}
function crewProfile(id){
  const count=read(F.ROSTER_COUNT)
  for(let i=0;i<count;i++)if(game.readGame(F.PERSON,i,F.PERSON_ID)===id)return game.readGame(F.PERSON,i,F.PROFILE_ID)
  return id
}
function shiftMaster(id){return id>=0&&game.readGame(F.JOB,-1,F.SHIFT_MASTER)===id}
function crewName(id){return shiftMaster(id)?'Янка':crewNameByProfile(crewProfile(id))}
function portraitPosition(id){
  const index=crewProfile(id)%crewNames.length
  return (index%7)*100/6+'% '+(Math.floor(index/7)*100/3)+'%'
}
function knownTraits(mask){
  if(mask<=0)return []
  const result=[]
  crewTraits.forEach((name,id)=>{
    if(!(mask&(1<<id)))return
    const amount=game.traitInfo(id,F.TRAIT_BONUS),attr=game.traitInfo(id,F.KIND)
    const effect=id===F.SURVIVOR?'Шанс спасения 90%':id===F.RESISTANT?'Порог травмы ×1,25':
      crewStats[attr]+' '+(amount<0?'−':'+')+Math.abs(amount)
    result.push({name,effect,negative:amount<0})
  })
  return result
}
function crewScreen(){
  const dialog=$('crewScreen')
  const origins=crewOrigins,traits=crewTraits,labels=crewStats
  const etchings=[
    'M12 21 3 12C-2 4 7 0 12 7c5-7 14-3 9 5ZM3 12h5l2-3 3 7 2-4h6',
    stockPaths.stamina,
    'M12 2 3 6l1 10 8 6 8-6 1-10ZM8 12l3 3 5-6',
    stockPaths.initiative,
    'M3 6l6 6-6 6M21 6l-6 6 6 6M12 2v3m0 14v3',
    'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 1v6m0 10v6M1 12h6m10 0h6M11 12h2',
    'M12 2 3 6l1 10 8 6 8-6 1-10ZM8 8l4 4-4 4m8-8-4 4 4 4',
    'M12 2 3 6l1 10 8 6 8-6 1-10ZM8 11a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM11 11h2'
  ]
  const symbol=attr=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+etchings[attr]+'"/></svg>'
  const stats=(slot,attribute,k)=>game.attributeInfo(slot,attribute,k)
  const person=(slot,k)=>game.readGame(F.PERSON,slot,k)
  const name=slot=>crewName(person(slot,F.PERSON_ID))
  const wounded=slot=>person(slot,F.HP)<person(slot,F.MAX_HP)||person(slot,F.INJURY_COUNT)>0
  const num=n=>String(n+1).padStart(2,'0')
  const seat=i=>person(i,F.LANDING_SLOT)
  const seatName=p=>(p<6?'Перед ':'Тыл ')+num(p%6)
  const area=p=>(p<6?1:2)+'/'+(1+p%6)
  const place=i=>i<read(F.CREW_COUNT)?seatName(seat(i)):'Резерв '+num(i-read(F.CREW_COUNT))
  const hp=slot=>person(slot,F.HP)+'/'+person(slot,F.MAX_HP)
  const keyName=()=>founders?'astera.founders':'astera.crew'
  const drafts=new Map()
  const cards=[]
  const tabs={crewEquipment:'crewKit',crewAttributes:'crewStats',crewStudyTab:'crewStudies',crewPerkTab:'crewPerks'}
  const school=studyPanel({save:remember,refresh:render})
  const perkInfo=(slot,id,key)=>game.perkInfo(slot,id,key)
  const perks=createPerkPanel({person,stats,labels,perkInfo,learn})
  const outcomes=['','Победа','Поражение','Отступление']
  const choices=[]
  const pending=i=>person(i,F.UNSPENT_RANKS)
  let orbit,slot=0,founders=false,voyage=false,choosing='',page='crewAttributes',storage,selected=0
  const inventory=shipInventory({person,name,remember,render,prepare})
  const holes=[]
  let planning=false
  const stores=()=>campaign&&!legacy&&voyage
  const reserveColumns=()=>planning?8:Math.max(4,Math.ceil((cards.length-read(F.CREW_COUNT))/2))
  let hintTimer
  function notifyCrew(text=''){
    clearTimeout(hintTimer)
    $('crewHint').textContent=text
    if(text&&!choosing)hintTimer=setTimeout(()=>$('crewHint').textContent='',2000)
  }
  let source={},dragged=-1,lastPage='crewEquipment',lastMember
  try{storage=localStorage}catch{}
  const capture=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  function restore(data){
    if(data.length>game.saveCapacity())return false
    new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(data)
    return game.restore(data.length)===1
  }
  // Drafts and the ongoing exercise have independent snapshots. Looking at
  // a roster or going back to the chart must never reset a battle in progress.
  function remember(key=keyName()){
    if(read(F.ROSTER_ORIGIN)===F.VOYAGE){
      if(campaign)orbit=capture()
      return journey.save(orbit)
    }
    const data=capture()
    drafts.set(key,data)
    if(storage){
      try{storage.setItem(key,btoa(String.fromCharCode(...data)))}
      catch{storage=null}
    }
    if(!storage)$('crewNotice').textContent='Состав сохранён только до закрытия страницы.'
  }
  // A resumed older fight must never overwrite a newly prepared crew.
  // Match on the snapshot checksum captured at launch, even across reloads.
  function version(){
    const key='astera.crew'
    try{
      const data=storage?.getItem(key)
      if(data)return data.slice(-8)
    }catch{}
    const draft=drafts.get(key)
    return draft?btoa(String.fromCharCode(...draft)).slice(-8):'initial'
  }
  function finish(versionAtLaunch){
    if(!read(F.OUTCOME)||versionAtLaunch!==version())return false
    const battle=capture(),seed=read(F.SEED)
    if(!game.act(F.RETURN_CREW,0,0,0))return false
    if(campaign&&!legacy)game.restartBattle(seed,F.SURFACE,0)
    else game.restartEncounter(seed,F.REEF,0)
    remember('astera.crew')
    if(!restore(battle))throw Error('Не удалось вернуть итог тренировки')
    return true
  }
  function load(mode){
    if(mode===F.VOYAGE&&!journey.prepare(orbit))return false
    founders=mode===F.FOUNDERS
    voyage=mode===F.VOYAGE
    if(voyage)return true
    const fresh=()=>!founders&&campaign&&!legacy&&!historicalExercises?
      game.startFormation(42,F.SURFACE,0):game.startCrew(42,mode)
    try{
      const data=drafts.get(keyName()),saved=!data&&storage?.getItem(keyName())
      if(!data&&!saved)return fresh()
      const bytes=data||Uint8Array.from(atob(saved),c=>c.charCodeAt(0))
      if(restore(bytes)&&read(F.ROSTER_ORIGIN)===mode&&read(F.CAN_REORDER)&&
         read(F.SCENARIO)===(founders?F.COMPANY:F.TACTICAL))return true
    }catch{}
    $('crewNotice').textContent='Сохранение состава недоступно. Открыт исходный набор.'
    return fresh()
  }
  function selectMode(mode,entry={}){
    $('crewModes').open=false
    $('crewNotice').textContent=mode===F.VOYAGE?(campaign?'Пауза · Смена вещей до боя бесплатна.':'Пробный рейс · Потери сохраняются.'):mode===F.FOUNDERS?'Предпросмотр начала кампании. Бой доступен для полного состава.':
      campaign&&!legacy?'Новый бой на Альте заменит текущую тренировку.':'Новый бой на «Рифе» заменит текущую тренировку.'
    if(!load(mode))return false
    if(mode===F.TRAINING){
      // A roster saved before the larger exercises may still carry a
      // compact training layout. Upgrade only the map and its formation.
      if(campaign&&!legacy&&read(F.COLUMNS)===13)game.restartBattle(read(F.SEED),F.SURFACE,0)
      if((!campaign||legacy)&&read(F.COLUMNS)>13)game.restartEncounter(read(F.SEED),F.REEF,0)
    }
    choosing=''
    planning=!!entry.contact
    dragged=-1
    slot=0
    const total=read(F.ROSTER_COUNT),line=read(F.CREW_COUNT)
    for(let i=0;i<total;i++)if(wounded(i)){slot=i;break}
    for(let i=0;i<total;i++)if(pending(i)){slot=i;break}
    if(mode===F.VOYAGE&&campaign&&!legacy){
      const remembered=lastMember?.world===read(F.WORLD_SEED)?lastMember.id:undefined
      for(let i=0;i<total;i++)if(person(i,F.PERSON_ID)===remembered)slot=i
    }
    if(entry.member>=0&&entry.member<total)slot=entry.member
    if(entry.dossier)page='crewAttributes'
    else if(entry.equipment||entry.serial>=0)page='crewEquipment'
    else if((total&&pending(slot))||(page==='crewStudyTab'&&!stores()))page='crewAttributes'
    $('crewStudyTab').hidden=!stores()
    if(!stores()&&lastPage==='crewStudyTab')lastPage='crewAttributes'
    inventory.reset(entry.serial,entry.gearSlot)
    $('crewTraining').setAttribute('aria-pressed',String(!founders&&!voyage))
    $('crewVoyage').setAttribute('aria-pressed',String(voyage))
    $('crewFounders').setAttribute('aria-pressed',String(founders))
    $('headCount').textContent=total+' / '+read(F.ROSTER_LIMIT)
    $('lineCount').textContent=line+' / '+read(F.BATTLE_LIMIT)
    const reserveLimit=read(F.ROSTER_LIMIT)-read(F.BATTLE_LIMIT)
    $('reserveCount').textContent=(total-line)+' / '+reserveLimit
    $('crewBoard').classList.toggle('extended',total-line>8)
    $('crewBoard').classList.toggle('compact',total===line)
    $('crewBoard').classList.toggle('vacant',!total)
    $('crewTabs').hidden=!total
    $('crewLaunch').hidden=founders||!total||campaign&&voyage
    $('crewLaunchLabel').textContent=voyage?'Место боя':'В тактику'
    $('crewOperations').hidden=!voyage||stores()&&!!total
    $('reserveBay').hidden=!!total&&total===line
    $('crewCargo').setAttribute('aria-controls',stores()?'crewKit':'cargoView')
    $('crewDossier').hidden=!total
    $('crewExchange').hidden=total===line
    $('emptyReserve').hidden=total!==line
    $('emptyReserve').textContent='В рейсе не осталось бойцов.'
    $('crewMove').hidden=!total
    $('crewReserve').hidden=total===line
    $('crewLine').textContent=$('crewReserve').textContent=''
    if(!holes.length)$('crewHoles').innerHTML=''
    cards.length=0
    for(let p=holes.length;p<read(F.BATTLE_LIMIT);p++){
      const hole=document.createElement('button')
      hole.style.gridArea=area(p)
      hole.setAttribute('data-seat',p)
      hole.innerHTML='<span aria-hidden="true">+</span>'
      hole.onclick=()=>moveTo(slot,-1,p)
      dropTarget(hole,-1,p)
      holes.push(hole)
      $('crewHoles').append(hole)
    }
    for(let i=0;i<total;i++){
      const card=document.createElement('button')
      card.onclick=()=>select(i)
      card.draggable=true
      card.ondragstart=e=>{
        if(choosing==='swap')return e.preventDefault()
        dragged=i
        e.dataTransfer.effectAllowed='move'
        e.dataTransfer.setData('text/plain',name(i))
      }
      card.ondragend=clearDrag
      dropTarget(card,i)
      cards.push(card)
      $(i<line?'crewLine':'crewReserve').append(card)
    }
    render()
    return true
  }
  function clearDrag(){
    dragged=-1
    for(const card of [...cards,...holes])card.classList.remove('landing')
  }
  function dropTarget(card,i,p=-1){
    card.ondragover=e=>{
      if(dragged<0||dragged===i)return
      e.preventDefault()
      card.classList.add('landing')
    }
    card.ondragleave=()=>card.classList.remove('landing')
    card.ondrop=e=>{
      e.preventDefault()
      const from=dragged
      clearDrag()
      if(from<0||from===i||choosing==='swap')return
      moveTo(from,i,p,true)
    }
  }
  function portraits(panel){
    for(const element of panel.querySelectorAll?.('.crewPortrait[data-member]')||[])
      outfitPortrait(element,Number(element.dataset.member))
  }
  const returnLabel=()=>source.shipBack?'К кораблю':source.port?'В порт':source.contact?'К перехвату':'К карте'
  function show(mode,entry={}){
    if(tactical||dialog.open)return
    if(campaign&&journey.pending())return journey.resume()
    if(campaign)journey.save()
    drag=null;hover=-1;spin=0
    chart.show(false)
    journal(false)
    orbit=capture()
    source=entry
    const back=returnLabel()
    $('crewReturn').textContent=back
    $('crewClose').setAttribute('aria-label',back)
    $('crewClose').title=back+' (Esc)'
    $('crewModes').hidden=$('crewTraining').hidden=!!(source.port||source.contact||source.shipBack)
    page=campaign&&!legacy?'crewEquipment':'crewAttributes'
    lastPage=page
    if(!selectMode(Number.isInteger(mode)?mode:journey.exists()&&!journey.pending()?F.VOYAGE:F.TRAINING,entry)){
      restore(orbit)
      chart.show(true)
      return note('Не удалось открыть команду')
    }
    dialog.showModal()
    if(planning)cards[slot]?.focus()
    else if(page==='crewAttributes'&&cards.length&&pending(slot))choices[0].focus()
    else if(entry.equipment&&cards.length)inventory.focus()
    else cards[slot]?.focus()
  }
  function depart(seed,site,location){
    if(!dialog.open||!voyage||choosing||!game.restartEncounter(seed,site,location))return false
    close(true)
    return true
  }
  function close(launch=false){
    if(!dialog.open||launch&&(choosing||founders))return
    const ready=launch?capture():null
    if(stores()&&cards.length)lastMember={id:person(slot,F.PERSON_ID),world:read(F.WORLD_SEED)}
    if(!restore(orbit)){
      $('crewNotice').textContent='Не удалось восстановить рейс.'
      return
    }
    $('crewModes').open=false
    closeStockTip()
    dialog.close()
    orbit=null
    last=undefined
    if(ready)return switchScene(ready)
    chart.show(true)
    if(source.port)journey.dock(source.port,{...source,member:slot})
    else if(source.contact)patrol.update()
    source.shipBack?.()
    paint()
  }
  function setChoice(mode){
    choosing=mode
    render()
    if(choosing)cards.find((c,i)=>!c.disabled&&i!==slot)?.focus()
    else cards[slot].focus()
  }
  function select(target){
    if(cards[target].disabled)return
    if(choosing&&target!==slot)return moveTo(slot,target)
    slot=target
    choosing=planning&&!choosing?'plan':''
    render()
  }
  function moveTo(from,target,p=-1,dropped=false){
    if(target<0&&planning&&!choosing&&!dropped){
      $('planPrompt').textContent='Сначала выберите бойца.'
      return
    }
    const line=read(F.CREW_COUNT)
    let moved
    if(target<0)moved=game.act(F.PLACE_MEMBER,from,p,0)
    else if(target<line)moved=game.act(F.PLACE_MEMBER,from,seat(target),0)
    else if(from<line)moved=game.act(F.PLACE_MEMBER,target,seat(from),0)
    else moved=game.act(F.REORDER,from,target,0)
    if(!moved){
      $(planning?'planPrompt':'crewHint').textContent='Выберите другое место.'
      return
    }
    slot=target<0?from:choosing==='swap'?Math.min(from,target):target
    choosing=''
    remember()
    const other=slot===from?target:from
    render(name(slot)+' · '+place(slot)+(other<0?'':'  /  '+name(other)+' · '+place(other)))
    cards[slot].focus()
  }
  function endPlan(id){
    planning=false
    choosing=''
    render()
    if(id&&id!==page)showPage(id)
    cards[slot].focus()
  }
  function planSummary(message){
    const moving=choosing==='plan'
    const role=person(slot,F.COMBAT_ROLE)
    const range=moduleRange(game,F,person(slot,F.AVAILABLE_ACTIONS))
    $('planCount').textContent=read(F.CREW_COUNT)+' / '+read(F.BATTLE_LIMIT)
    $('planPrompt').textContent=message||(moving?name(slot)+' · Выберите место или бойца для обмена.':
      'Выберите бойца и место или перетащите портрет.')
    $('planDetail').innerHTML=moving?
      '<div><strong>'+name(slot)+'</strong>'+roleBadge(F,role)+'<b>'+
        itemNames[game.personItem(slot,F.MODULE,F.KIND)]+(range?' · '+range:'')+
        '</b></div><p>'+roleTip(game,F,role,game.personItem(slot,F.MODULE,F.KIND))+'</p>':
      '<div>'+roleBadge(F,F.ROLE_GUARD)+'<span>Прикрывает соседей.</span></div>'+
      '<div>'+roleBadge(F,F.ROLE_REACH)+'<span>Действует через союзника.</span></div>'+
      '<div>'+roleBadge(F,F.ROLE_RANGED)+'<span>Дробовик бьёт и вплотную.</span></div>'
    $('planDetail').classList.toggle('picked',moving)
  }
  function prepare(item){
    if(choosing||!game.act(F.PREPARE,slot,item,0))return
    remember()
    const active=item===F.BACKUP?F.MODULE:F.BATTERY
    inventory.prepared(active)
    render(name(slot)+' · '+itemNames[game.personItem(slot,active,F.KIND)]+' на бойце.')
  }
  function render(message){
    const line=read(F.CREW_COUNT),reserve=slot>=line,swap=choosing==='swap'
    selected=0
    $('crewBoard').hidden=false
    dialog.classList.toggle('planning',planning)
    $('crewDossier').hidden=planning||!cards.length
    $('crewPlanBar').hidden=$('planAxis').hidden=$('planDetail').hidden=$('planReserve').hidden=!planning
    $('crewReserve').style.gridTemplateColumns='repeat('+reserveColumns()+',minmax(0,1fr))'
    $('crewReserve').style.gridTemplateRows=planning?'repeat('+Math.max(1,Math.ceil((cards.length-line)/8))+',var(--card))':''
    if(voyage){
      $('crewRest').disabled=!!choosing||!read(F.CAN_REST)
      $('crewCargo').textContent='Склад · '+read(F.CARGO_COUNT)
      $('crewCargo').hidden=stores()&&!!cards.length
      $('medStock').textContent='Аптечки · '+read(F.MEDICINE)
      if(!cards.length){
        $('injuries').textContent=''
        $('crewHint').textContent='Склад рейса остаётся доступен.'
        return
      }
    }
    let hurt=0
    dialog.classList.toggle('choosing',!!choosing)
    for(const [p,hole] of holes.entries()){
      hole.hidden=false
      hole.title=seatName(p)+' · '+(planning&&!choosing?'Свободно':'Поставить сюда · '+name(slot))
      hole.setAttribute('aria-label',hole.title)
    }
    for(const [i,card] of cards.entries()){
      const injured=wounded(i),id=person(i,F.PERSON_ID),next=i>=line
      const ready=pending(i),points=person(i,F.PERK_POINTS)
      const unarmed=!person(i,F.AVAILABLE_ACTIONS)
      const role=person(i,F.COMBAT_ROLE),badge=combatRole(F,role)
      const range=moduleRange(game,F,person(i,F.AVAILABLE_ACTIONS))
      const study=stores()&&!planning?school.badge(id):null
      if(!next){
        const p=seat(i)
        holes[p].hidden=true
        card.style.gridArea=area(p)
        card.setAttribute('data-seat',p)
      }
      const title=place(i)+' · '+name(i)+' · '+badge.name+(range?' · '+range:'')+' · '+origins[person(i,F.BACKGROUND)]+' · '+
        (injured?'Ранение':'Здоровье')+' '+hp(i)+' · Ур. '+person(i,F.RANK)+
        (ready?' · Доступно повышений '+ready:'')+(points?' · Очки перков '+points:'')+
        (unarmed?' · Нет действий': ' · '+itemNames[game.personItem(i,F.MODULE,F.KIND)])+(study?' · '+study.title:'')
      if(!next&&injured)hurt++
      card.disabled=swap&&i!==slot&&reserve===next
      card.setAttribute('aria-pressed',String(i===slot&&(!planning||!!choosing)))
      card.setAttribute('aria-label',title)
      card.title=title
      card.innerHTML='<span class="crewPortrait" data-member="'+i+'" style="background-position:'+portraitPosition(id)+'"></span>'+
        '<span class="seat">'+roleIcon(F,role)+'</span>'+
        (planning?'<span class="planRole" style="color:'+badge.color+'">'+badge.short+'</span><span class="planRange">'+(range||'Нет действий')+'</span>':'')+
        (injured||unarmed?'<i>'+(unarmed?'!':'+')+'</i>':'')+(ready||points?'<span class="ready">'+(ready?'↑':'◆')+'</span>':'')+'<b>'+crewName(id)+'</b>'+
        (study?'<span class="studyBadge">'+study.label+'</span>':'')+
        '<span class="rankHealth'+(injured?' injured':'')+'" style="width:'+100*person(i,F.HP)/person(i,F.MAX_HP)+'%"></span>'
    }
    $('injuries').textContent=hurt?'Ранено · '+hurt:''
    $('memberPlace').textContent=place(slot)
    $('memberName').textContent=name(slot)
    $('crewFace').style.backgroundPosition=portraitPosition(person(slot,F.PERSON_ID))
    $('crewFace').setAttribute('data-member',String(slot))
    portraits(dialog)
    $('memberHealth').style.backgroundSize=100*person(slot,F.HP)/person(slot,F.MAX_HP)+'% 100%'
    $('memberHealth').classList.toggle('injured',wounded(slot))
    $('memberHealth').textContent=(wounded(slot)?'✚ ':'♥ ')+hp(slot)
    $('memberHealth').title=['Здоровье '+hp(slot),...medicalRecord(slot).map(x=>x.name+' · '+x.effect+' · '+x.duration)].join('\n')
    $('memberBio').textContent=shiftMaster(person(slot,F.PERSON_ID))?'Мастер цеха':origins[person(slot,F.BACKGROUND)]
    $('memberLoad').textContent='Нагрузка '+person(slot,F.LOAD)+' · Силы '+person(slot,F.MAX_FATIGUE)+' · Иниц. '+person(slot,F.INITIATIVE)
    $('memberLoad').title='Силы и инициатива после надевания вещей. В сумке нагрузка вдвое меньше.'
    const moves=abilityNames.filter((_,k)=>hasAction(person(slot,F.AVAILABLE_ACTIONS),k))
    $('crewSkills').textContent=moves.join(' · ')||'Нет действий'
    $('crewSkills').classList.toggle('inactive',!moves.length)
    $('crewSkills').title=moves.length?'Доступные действия модуля':'Проверьте модуль в руках и заряд ячейки.'
    const level=person(slot,F.RANK),xp=person(slot,F.XP),next=person(slot,F.NEXT_XP),base=person(slot,F.RANK_XP)
    $('memberLevel').textContent='Ур. '+level+' · '+xp+(next<0?' · Предел':' / '+next)
    $('memberLevel').title='Опыт '+xp+(next<0?' · Предел роста':' · До повышения '+(next-xp))
    $('xpBar').style.width=(next<0?100:100*(xp-base)/(next-base))+'%'
    const budget=person(slot,F.PERK_POINTS)
    $('growthPerk').hidden=!budget
    $('growthPerk').textContent='Выбрать перк · '+budget
    $('crewAttributes').textContent='Личное дело'+(pending(slot)?' '+pending(slot):'')
    $('crewPerkTab').textContent='Перки'+(budget?' '+budget:'')
    $('crewAttributes').classList.toggle('available',!!pending(slot))
    $('crewPerkTab').classList.toggle('available',!!budget)
    $('crewExchange').textContent=swap?'Отмена':reserve?'В строй':'В резерв'
    $('crewMove').disabled=swap
    $('crewLaunch').disabled=swap||voyage&&!read(F.CAN_DEPART)
    if(planning){
      closeStockTip()
      for(const button of Object.keys(tabs))$(button).setAttribute('aria-pressed','false')
      $('crewReturn').textContent=source.contact?returnLabel():'К команде'
      return planSummary(message)
    }
    notifyCrew(message||(swap?(reserve?'Кого заменить в строю?':'Выберите бойца из резерва'):''))
    showPage(page)
  }
  function showPage(id){
    if(planning)return endPlan(id)
    if(choosing&&page!==id)setChoice('')
    if(id==='crewAttributes')$('crewStats').scrollTop=0
    closeStockTip()
    if(id==='crewPerkTab'&&page!==id)lastPage=page
    if(id!=='crewPerkTab')perks.reset()
    page=id
    const tree=page==='crewPerkTab'
    $('crewReturn').textContent=tree?'К бойцу':returnLabel()
    $('crewBoard').hidden=tree
    $('crewDossier').setAttribute('data-page',id)
    for(const [button,panel] of Object.entries(tabs)){
      $(button).setAttribute('aria-pressed',String(button===id))
      $(panel).hidden=button!==id
    }
    $('kitCompare').hidden=true
    if(!$('kitPreview').hidden){
      $('kitPreview').hidden=true
      outfitPortrait($('crewFace'),slot)
    }
    if(!tree)refreshRecord()
    const raise=page==='crewAttributes'&&!!pending(slot)
    $('memberAttributes').hidden=raise
    $('profileHeading').hidden=$('attributeNote').hidden=page!=='crewAttributes'||!!raise
    $('crewAdvance').hidden=!raise
    $('memberCondition').hidden=page!=='crewEquipment'
    if(id==='crewStudyTab')return school.render(person(slot,F.PERSON_ID),!!choosing)
    if(id==='crewEquipment')return inventory.show(slot,stores(),!!choosing)
    if(id==='crewAttributes')return showGrowth()
    if(tree){
      $('perkOwner').textContent=name(slot)
      return perks.render(slot,!!choosing)
    }
  }
  function refreshRecord(){
    const wounds=medicalRecord(slot)
    $('memberPowers').innerHTML=perkCatalog.map(([label,desc],k)=>perkInfo(slot,k,F.PERK_KNOWN)?
      '<div><strong>'+label+'</strong> · '+desc+'</div>':'').join('')
    $('memberInjuries').hidden=!wounds.length
    $('memberInjuries').innerHTML=wounds.map(w=>'<div>'+medicalText(w)+'</div>').join('')
    const mask=person(slot,F.TRAIT_MASK)
    $('memberTraits').innerHTML=knownTraits(mask).map(({name,effect,negative})=>
      '<div class="'+(negative?'traitDown':'traitUp')+'">'+name+' · '+effect+'</div>').join('')||'Без особых черт'
    const condition=$('memberCondition')
    condition.classList.toggle('injured',wounded(slot))
    condition.textContent=wounds.length?wounds[0].name+' · '+wounds[0].duration:
      wounded(slot)?'Ранение · '+hp(slot):traits.filter((_,i)=>mask&(1<<i)).join(' · ')||'Без особых черт'
    condition.title=$('memberHealth').title
    $('memberAttributes').innerHTML=labels.map((label,attr)=>{
      const get=k=>stats(slot,attr,k)
      const min=get(F.GAIN_MIN),max=get(F.GAIN_MAX)
      const weighted=attr===F.STAMINA||attr===F.SPEED
      const value=weighted?person(slot,attr===F.STAMINA?F.MAX_FATIGUE:F.INITIATIVE):get(F.VALUE)
      const before=page==='crewAttributes'&&weighted&&get(F.VALUE)!==value?'<small>'+get(F.VALUE)+' → </small>':''
      const title=weighted?'Без снаряжения '+get(F.VALUE)+' · С нагрузкой '+value:
        'Базовое значение '+get(F.BASE_VALUE)+(max?' · При повышении до '+get(F.RAISED_VALUE):' · Предел')
      return '<div title="'+title+'">'+symbol(attr)+'<span>'+label+'</span><b>'+before+value+'</b><i>'+
        '★'.repeat(get(F.STARS))+'</i><span>'+(max?'+'+min+(min===max?'':'–'+max):'—')+'</span></div>'
    }).join('')
  }
  function learn(id,mask=0){
    if(choosing||!game.act(F.LEARN_PERK,slot,id,mask))return false
    remember()
    render(name(slot)+' · Перк получен.')
    return true
  }
  function showGrowth(){
    const get=key=>person(slot,key)
    const ready=pending(slot)
    if(ready){
      const current=get(F.RANK)-ready+1
      $('raiseRank').textContent=(current>11?'Ветеран · ':'Уровень ')+current
      const count=choices.filter((_,i)=>selected&(1<<i)).length
      $('raiseCount').textContent='Выбрано '+count+' из 3'
      choices.forEach((button,i)=>{
        const marked=!!(selected&(1<<i))
        const get=key=>stats(slot,i,key)
        const value=get(F.VALUE),delta=get(F.RAISED_VALUE)-value
        const title=labels[i]+' · '+value+' → '+(value+delta)
        button.disabled=!!choosing||(!marked&&count===3)
        button.setAttribute('aria-pressed',String(marked))
        button.setAttribute('aria-label',title)
        button.title=title
        button.innerHTML='<span>'+labels[i]+'</span><i>'+'★'.repeat(get(F.STARS))+
          '</i><b>'+value+'</b><em>+'+delta+'</em><strong>→ '+(value+delta)+'</strong>'
      })
      $('raiseConfirm').disabled=!!choosing||count!==3
      $('raiseConfirm').textContent=count===3?'Подтвердить выбор':'Выберите три показателя'
    }
    const reserve=slot>=read(F.CREW_COUNT),next=get(F.NEXT_XP)
    $('xpGoal').textContent=next<0?'Достигнут предел роста':
      'До уровня '+(get(F.RANK)+1)+' осталось '+(next-get(F.XP))+' опыта'
    $('battlesPlayed').textContent=get(F.BATTLES)
    $('battlesWon').textContent=get(F.VICTORIES)
    $('personalWins').textContent=get(F.FINISHES)
    $('lastBattle').textContent=get(F.LAST_OUTCOME)?
      outcomes[get(F.LAST_OUTCOME)]+' · +'+get(F.LAST_XP)+' опыта · Побеждено '+get(F.LAST_FINISHES):
      'Пока нет завершённых боёв.'
    $('experienceRules').textContent=founders?'Трое основателей начнут набираться опыта в кампании.':
      voyage?'За последний удар боец получает 20% опыта. Остальные 80% делят все на поле, включая его. Резерв опыта не получает.':
      reserve?'Резерв не получает боевой опыт. Чтобы участвовать в учениях, займите место в строю.':
      'За пирата на учениях дают '+read(F.TRAINING_XP)+' опыта до поправок. За последний удар боец получает 20% опыта. Остальные 80% делят все на поле, включая его. Резерв опыта не получает.'
    $('experienceRules').title=founders?'':'Общая поправка −15%. Стажёр получает ещё +10%. Бонус «Летописи» до уровня 11 составляет +20%.'
    const history=stores()?trainingHistory(get(F.PERSON_ID)):''
    $('trainingHistory').hidden=!history
    $('trainingHistory').textContent=history
    $('autoTraining').hidden=founders||voyage||!!ready
    $('autoTraining').disabled=!!choosing||reserve
  }
  labels.forEach((_,i)=>{
    const button=document.createElement('button')
    button.onclick=()=>{
      if(button.disabled)return
      selected^=1<<i
      showGrowth()
    }
    button.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown'].includes(e.code))return
      e.preventDefault()
      const delta=e.code==='ArrowUp'?-1:1
      for(let j=i+delta;choices[j];j+=delta){
        if(!choices[j].disabled){choices[j].focus();break}
      }
    }
    choices.push(button)
    $('raiseChoices').append(button)
  })
  $('raiseConfirm').onclick=()=>{
    if(choosing||!game.act(F.RAISE,slot,selected,0))return
    remember()
    render(name(slot)+' · Улучшены три характеристики.')
    if(pending(slot))choices[0].focus()
    else if(person(slot,F.PERK_POINTS))$('growthPerk').focus()
    else cards[slot].focus()
  }
  $('autoTraining').onclick=()=>{
    if(choosing||founders||voyage||slot>=read(F.CREW_COUNT))return
    const prior=cards.map((_,i)=>pending(i))
    if(!game.exercise()){
      $('crewHint').textContent='Автобой не завершён. Состав остался прежним.'
      return
    }
    remember()
    const earned=cards.findIndex((_,i)=>pending(i)>prior[i])
    if(earned>=0)slot=earned
    const result=outcomes[person(slot,F.LAST_OUTCOME)]
    render(result+' · '+name(slot)+' +'+person(slot,F.LAST_XP)+' опыта.'+
      (earned>=0?' Выберите три характеристики.':''))
    if(earned>=0)choices[0].focus()
  }
  $('crewCargo').onclick=()=>{
    if(!voyage||!dialog.open)return
    if(stores()&&cards.length)return showPage('crewEquipment')
    const n=read(F.CARGO_COUNT)
    const groups=['','']
    let trophies=0
    for(let i=0;i<n;i++){
      const get=key=>game.readGame(F.CARGO,i,key)
      if(get(F.TRADE_KIND)>=0){
        groups[0]+='<div>'+commodityNames[get(F.TRADE_KIND)]+'<b>Уплачено '+get(F.PAID_PRICE)+' кр.</b></div>'
        continue
      }
      const trophy=get(F.DISPOSITION)===F.TROPHY
      if(trophy)trophies++
      groups[+trophy]+='<div>'+itemNames[get(F.KIND)]+
        '<b>'+get(F.CONDITION)+' / '+get(F.MAX_CONDITION)+'</b></div>'
    }
    $('cargoCount').textContent=n?'Всего вещей · '+n:'Склад пока пуст. Здесь останутся трофеи и вещи погибших.'
    $('cargoItems').innerHTML=groups.map((items,i)=>items?'<section><h3>'+
      (i?'Трофеи · '+trophies:'Личные вещи · '+(n-trophies))+'</h3>'+items+'</section>':'').join('')
    $('cargoView').showModal()
  }
  $('closeCargo').onclick=()=>$('cargoView').close()
  $('crewRest').onclick=()=>{
    const before=read(F.MEDICINE)
    if(choosing||!voyage||!game.act(F.REST_DAY,0,0,0))return
    remember()
    render('Прошли сутки отдыха. Потрачено аптечек · '+(before-read(F.MEDICINE))+'.')
  }
  function back(){
    if($('crewModes').open){$('crewModes').open=false;return}
    if(choosing)return setChoice('')
    if(planning)return source.contact?close():endPlan()
    if(page==='crewPerkTab'){
      if(perks.cancel())return
      showPage(lastPage)
      cards[slot]?.focus()
      return
    }
    if(page==='crewEquipment'&&inventory.cancel())return
    close()
  }
  function key(e){
    if($('cargoView').open)return
    if(!cards.length&&e.code!=='Escape'&&e.code!=='KeyC')return
    if(e.code==='Escape'||e.code==='KeyC'){
      e.preventDefault()
      if(!e.repeat)back()
    }else if(/^Digit[1-4]$/.test(e.code)&&!e.altKey&&!e.ctrlKey&&!e.metaKey){
      const tab=$(Object.keys(tabs)[Number(e.code.at(-1))-1])
      if(!tab.hidden&&!e.repeat){
        e.preventDefault()
        if(tab.getAttribute('aria-pressed')!=='true')tab.onclick()
      }
    }else if(e.code==='KeyI'){
      e.preventDefault()
      if(!e.repeat)showPage(page==='crewEquipment'?'crewAttributes':'crewEquipment')
    }else if(e.code.startsWith('Arrow')){
      const all=[...cards,...holes],i=all.indexOf(e.target)
      if(i<0)return
      e.preventDefault()
      const line=read(F.CREW_COUNT)
      const cols=reserveColumns()
      const location=k=>{
        if(k>=line&&k<cards.length)return [(planning?0:6)+(k-line)%cols,(planning?2:0)+Math.floor((k-line)/cols)]
        const p=k<line?seat(k):k-cards.length
        return [p%6,Math.floor(p/6)]
      }
      const [x,y]=location(i)
      const dx={ArrowLeft:-1,ArrowRight:1}[e.code]||0
      const dy={ArrowUp:-1,ArrowDown:1}[e.code]||0
      let nearest,score=Infinity
      all.forEach((card,j)=>{
        if(card.disabled||card.hidden)return
        const [u,v]=location(j),distance=(u-x)*dx+(v-y)*dy
        const cost=distance+Math.abs(dx*(v-y)+dy*(u-x))*10
        if(distance>0&&cost<score){nearest=card;score=cost}
      })
      nearest?.focus()
    }
  }
  $('crew').onclick=()=>show()
  $('memberHealth').onclick=$('memberCondition').onclick=()=>showPage('crewAttributes')
  $('growthPerk').onclick=()=>{showPage('crewPerkTab');perks.focus()}
  dialog.addEventListener('pointerdown',event=>{
    if($('crewModes').open&&!$('crewModes').contains(event.target))$('crewModes').open=false
  })
  $('crewTraining').onclick=()=>{if(founders||voyage)selectMode(F.TRAINING);$('crewModes').open=false}
  $('crewVoyage').onclick=()=>{
    $('crewModes').open=false
    if(journey.pending()){close();journey.resume()}
    else if(!voyage)selectMode(F.VOYAGE)
  }
  $('crewFounders').onclick=()=>{if(!founders)selectMode(F.FOUNDERS);$('crewModes').open=false}
  $('crewClose').onclick=()=>close()
  $('crewBack').onclick=()=>planning?(source.contact?close():endPlan()):page==='crewPerkTab'||choosing?back():close()
  $('crewLaunch').onclick=()=>{
    if(!dialog.open||choosing==='swap'||founders||$('crewLaunch').disabled)return
    if(planning)endPlan()
    if(voyage&&campaign)return
    if(voyage)maps.show(true)
    else close(true)
  }
  $('crewExchange').onclick=()=>setChoice(choosing?'':'swap')
  $('crewMove').onclick=()=>{
    planning=true
    choosing=campaign&&!legacy?'':'plan'
    render()
    cards[slot].focus()
  }
  $('crewAuto').onclick=()=>{
    if(!planning||!game.act(F.ARRANGE_ROLES,0,0,0))return
    choosing=''
    remember()
    render('Строй по ролям готов. Любое место можно изменить.')
  }
  $('crewDone').onclick=()=>source.contact?close():endPlan()
  Object.keys(tabs).forEach((id,index)=>{
    const tab=$(id)
    tab.setAttribute('aria-keyshortcuts',String(index+1))
    tab.onclick=()=>{
      if(tab.hidden)return
      showPage(page===id&&id==='crewPerkTab'?lastPage:id)
      if(page==='crewPerkTab')perks.focus()
      else if(page==='crewStudyTab')school.focus()
      else if(page==='crewAttributes'&&pending(slot))choices[0].focus()
    }
    tab.onkeydown=e=>{
      const delta={ArrowLeft:-1,ArrowRight:1}[e.code]
      if(!delta)return
      e.preventDefault()
      const keys=Object.keys(tabs).filter(key=>!$(key).hidden)
      const next=keys[(keys.indexOf(id)+delta+keys.length)%keys.length]
      showPage(next)
      $(next).focus()
    }
  })
  $('prepareModule').onclick=()=>prepare(F.BACKUP)
  $('prepareBattery').onclick=()=>prepare(F.SPARE)
  dialog.oncancel=e=>{e.preventDefault();back()}
  return {open:()=>dialog.open,show,key,version,finish,portraits,depart}
}
