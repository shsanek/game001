// Port roster. Only C++ can reveal traits or spend credits. The selected
// offer survives closing the desk, without reusing it on tomorrow's board.
const hireStories=[
  ['В доках учат смотреть под ноги. В невесомости это тоже полезно.'],
  ['Хранит старые карты с пометками о каждом тихом причале.'],
  ['Различает позывные станций по одному щелчку в эфире.'],
  ['За плечами полгода в учебном шлюзе. Теперь нужен первый настоящий рейс.',
   'Чинит датчики в ночную смену и мечтает увидеть, что там за кольцами.',
   'На экзамене первым делом проверяет запас воздуха у соседей.'],
  ['Знает по звуку, какой буксир отстанет от каравана. И как его вернуть.',
   'Три зимы в ремонтной бригаде на внешнем кольце. Ищет команду для дальних рейсов.',
   'Вместо рекомендаций носит журнал поломок с пометками на полях.'],
  ['На старой ферме вода шла по трубам ещё до рассвета. К ранним вахтам привычка осталась.',
   'В багаже пакет семян из оранжереи, которую разобрали на новый док.',
   'Считает, что на каждом корабле должно быть место для маленького сада.'],
  ['На память о первой смене бережёт потёртый жетон спасательной службы.',
   'На аварийных частотах знает по голосу половину диспетчеров пояса.',
   'Когда маяк умолк, поисковая смена длилась двое суток. Нашли всех.'],
  ['От дома остался ключ от шлюза. Теперь нужен корабль, где можно начать сначала.',
   'Последний транспорт ушёл почти пустым. С тех пор всегда проверяет списки пассажиров.',
   'После закрытия станции живёт у причала. За место в команде можно взяться за любую работу.']
]
const hireSlots=['В руках','В сумке','Ячейка','Запас','Голова','Корпус']
const candidateRead=(i,key)=>game.readGame(F.APPLICANT,i,key)
function hireDesk({content,notice,commit,crew}){
  let selected=0,board='',photos=[],buttons=[]
  const face=(parent,i)=>{
    const el=portElement(parent,'span','candidateFace')
    el.setAttribute('aria-hidden','true')
    const slot=candidateRead(i,F.HIRED_SLOT)
    if(slot>=0){outfitPortrait(el,slot);return el}
    if(!photos[i]&&gpu.portrait)photos[i]=gpu.portrait(i,F.APPLICANT)
    if(photos[i])el.style.backgroundImage='url("'+photos[i]+'")'
    return el
  }
  function render(){
    const count=read(F.APPLICANTS)
    if(!count)return
    const key=[read(F.WORLD_SEED),read(F.CAMPAIGN_ORIGIN),read(F.INITIAL_FUNDS),candidateRead(0,F.PROFILE_ID)].join('/')
    if(board!==key){
      board=key
      photos=[]
      selected=0
      for(let i=0;i<count;i++)if(candidateRead(i,F.STOCK)){selected=i;break}
    }
    const space=game.readGame(F.HULL,-1,F.HULL_FREE),cash=read(F.CREDITS)
    const expanded=game.readGame(F.HULL,F.QUARTERS,F.MODULE_INSTALLED)
    const reserve=read(F.ROSTER_COUNT)>=read(F.BATTLE_LIMIT)
    const heading='День '+read(F.WORLD_DAY)+'  ·  Заявки до рассвета  ·  Свободных мест '+space+'  ·  В строю '+read(F.CREW_COUNT)+'/'+read(F.BATTLE_LIMIT)
    $('portMeta').textContent=heading
    if(!space)notice.textContent=expanded?'Достигнут предел корпуса.':'Мест нет. Расширение штата — «Корабль» → «Жилой блок».'
    const panel=portElement(content,'section','candidatePanel')
    const list=portElement(panel,'div','candidateList')
    list.setAttribute('role','group')
    list.setAttribute('aria-label','Кандидаты на сегодня')
    const article=portElement(panel,'article','candidateFile')
    article.setAttribute('aria-live','polite')
    buttons=[]
    function choose(i){
      if(selected!==i){
        selected=i
        content.textContent=notice.textContent=''
        render()
      }
      buttons[i].focus()
    }
    for(let i=0;i<count;i++){
      const get=k=>candidateRead(i,k),profile=get(F.PROFILE_ID),name=crewNameByProfile(profile)
      const hired=!get(F.STOCK),status=hired?(get(F.HIRED_SLOT)>=0?'В команде':'Договор закрыт'):get(F.TRIED)?'Осмотрен':''
      const rank='Ур. '+get(F.RANK),price=get(F.BUY_PRICE)+' кр.',role=crewOrigins[get(F.BACKGROUND)]
      const row=portButton(list,'candidateRow','',()=>choose(i))
      row.setAttribute('aria-pressed',String(i===selected))
      const combat=get(F.HIRED_SLOT)>=0?portPerson(get(F.HIRED_SLOT),F.COMBAT_ROLE):get(F.COMBAT_ROLE)
      row.setAttribute('aria-label',row.title=[name,role,combatRole(F,combat).name,rank,price,status].filter(Boolean).join(' · '))
      row.tabIndex=selected===i?0:-1
      face(row,i).innerHTML=roleIcon(F,combat)
      const label=portElement(row,'span','candidateLabel')
      portElement(label,'b','',name)
      portElement(label,'span','',hired?status:rank+' · '+price)
      if(!hired&&status)portElement(row,'i','candidateCheck','✓')
      if(hired)row.classList.add('signed')
      const next={ArrowDown:(i+1)%count,ArrowUp:(i+count-1)%count,Home:0,End:count-1}
      row.onkeydown=e=>{
        if(next[e.code]===undefined)return
        e.preventDefault()
        choose(next[e.code])
      }
      buttons.push(row)
    }
    buttons[selected].focus({preventScroll:true})
    const i=selected,get=k=>candidateRead(i,k),profile=get(F.PROFILE_ID)
    const hired=!get(F.STOCK),tried=get(F.TRIED),slot=get(F.HIRED_SLOT),role=get(F.BACKGROUND)
    const cost=get(F.BUY_PRICE),exam=get(F.TRYOUT_PRICE),rate=slot>=0?portPerson(slot,F.WAGE):get(F.WAGE)
    const head=portElement(article,'div','candidateHead')
    face(head,i)
    const bio=portElement(head,'div','candidateBio')
    portElement(bio,'span','candidateRank','Уровень '+(slot>=0?portPerson(slot,F.RANK):get(F.RANK)))
    portElement(bio,'h4','candidateName',crewNameByProfile(profile))
    portElement(bio,'b','',crewOrigins[role])
    const variations=hireStories[role]
    portElement(bio,'p','candidateStory',variations[profile%variations.length])
    portElement(bio,'div','candidateRate','Жалованье '+rate+' кр./сут.')
    const gearAt=(s,k)=>slot>=0?game.personItem(slot,s,k):game.applicantItem(i,s,k)
    const combat=slot>=0?portPerson(slot,F.COMBAT_ROLE):get(F.COMBAT_ROLE)
    const roleInfo=portElement(article,'div','candidateRole')
    const module=gearAt(F.MODULE,F.KIND)
    const range=combat===F.ROLE_NONE?'':moduleRange(game,F,game.readGame(F.CATALOG,module,F.ACTION_MASK))
    const charge=combat===F.ROLE_RANGED||combat===F.ROLE_HYBRID?' · Заряд '+gearAt(F.BATTERY,F.CONDITION):''
    roleInfo.innerHTML=roleBadge(F,combat)+' · '+itemNames[module]+(range?' · '+range:'')+charge+
      '<div>'+roleTip(game,F,combat)+'</div>'
    const kit=portElement(article,'div','candidateKit')
    for(const s of [F.MODULE,F.BACKUP,F.BATTERY,F.SPARE,F.HELMET,F.SUIT]){
      const kind=gearAt(s,F.KIND),amount=gearAt(s,F.CONDITION)
      const name=itemNames[kind],piece=portElement(kit,'span','')
      piece.setAttribute('aria-label',piece.title=hireSlots[s]+' · '+name+(kind===F.EMPTY_GEAR?'':' · '+amount+' · '+productTip(products.ItemKind[kind])))
      piece.innerHTML=itemIcon(kind)
    }
    const armor=portElement(kit,'b','')
    portElement(armor,'span','','Голова '+gearAt(F.HELMET,F.CONDITION)+' · Корпус '+gearAt(F.SUIT,F.CONDITION))
    portElement(armor,'small','',slot>=0?'Сейчас на бойце':'В цене · '+get(F.OUTFIT_COST)+' кр.')
    const traits=portElement(article,'section','candidateTraits')
    const mask=get(F.TRAIT_MASK)
    if(mask<0){
      portElement(traits,'b','','Черты скрыты')
      portElement(traits,'span','','Осмотр покажет плюсы и минусы. Можно нанять сразу.')
    }else{
      const revealed=knownTraits(mask)
      if(!revealed.length)portElement(traits,'b','','Без особых черт')
      for(const {name,effect,negative} of revealed){
        const line=portElement(traits,'div',negative?'traitDown':'traitUp')
        portElement(line,'b','',name)
        portElement(line,'span','',effect)
      }
    }
    const foot=portElement(article,'div','candidateFoot')
    if(hired){
      if(slot<0){
        portElement(foot,'p','','Этот договор уже заключён. Новые заявки появятся на рассвете.')
        return
      }
      const stars=[]
      for(let a=0;a<F.ATTRIBUTE_COUNT;a++){
        const n=game.attributeInfo(slot,a,F.STARS)
        if(n)stars.push(crewStats[a]+' '+'★'.repeat(n))
      }
      portElement(foot,'div','candidateStars',stars.join(' · '))
      portElement(foot,'div','candidateTotal',(slot>=read(F.CREW_COUNT)?'В резерве':'В строю')+' · Договор на '+cost+' кр.'+(tried?' · Осмотр '+exam+' кр.':''))
      portButton(foot,'portGold hiredOpen','Открыть личное дело →',()=>crew(-1,slot))
      return
    }
    portElement(foot,'div','candidateSecret','★ Таланты и точные характеристики откроются после найма.')
    const total=portElement(foot,'div','candidateTotal')
    portElement(total,'b','',space?(reserve?'В резерв':'В строй'):'Нет мест')
    portElement(total,'span','','На всех в сутки · '+(read(F.DAILY_PAY)+rate)+' кр. и '+get(F.AFTER_FOOD)+' пров.')
    const fees=portElement(foot,'div','candidateFees')
    portElement(fees,'span','','Найм '+cost+' кр. · Договор '+get(F.PROFESSION_COST)+' + вещи '+get(F.OUTFIT_COST)+(get(F.LEVEL_COST)?' + уровень '+get(F.LEVEL_COST):''))
    const actions=portElement(foot,'div','candidateActions')
    function decide(cmd){
      if(commit(cmd,i,profile))buttons[i].focus({preventScroll:true})
    }
    const remaining=n=>cash>=n?'Останется '+(cash-n)+' кр.':'Не хватает '+(n-cash)+' кр.'
    const check=portElement(actions,'div','')
    portButton(check,'tryHire',tried?'✓ Осмотр пройден':'Осмотр · '+exam+' кр.',()=>decide(F.TRYOUT),!get(F.CAN_TRY))
    portElement(check,'span',!tried&&cash<exam?'traitDown':'',tried?'Уплачено '+exam+' кр.':remaining(exam))
    const sign=portElement(actions,'div','')
    portButton(sign,'portGold signHire','Нанять · '+cost+' кр.',()=>decide(F.HIRE),!get(F.CAN_BUY))
    if(!space&&!expanded)portButton(sign,'extraBerth','Жилой блок →',()=>$('portShip').onclick())
    else portElement(sign,'span',cash<cost?'traitDown':'',!space?'Мест нет':remaining(cost))
    if(space&&cash>=cost&&cash-cost<read(F.DAILY_PAY)+rate)
      notice.textContent='После найма не хватит '+(read(F.DAILY_PAY)+rate-cash+cost)+' кр. на ближайшую выплату.'
    else if(!tried&&space&&cash>=cost)
      notice.textContent=cash<cost+exam?'После осмотра на найм не хватит '+(cost+exam-cash)+' кр.':
        'Осмотр и найм · '+(cost+exam)+' кр. Останется '+(cash-cost-exam)+' кр.'
  }
  return render
}
