// The manifest is sorted for display only. All placements, lookups and
// bonuses use the permanent PERSON_ID, including in the reserve.
function wardPanel({save,upgrade,member}){
  const info=(id,key)=>game.readGame(F.WARD,id,key)
  const total=key=>info(-1,key)
  const module=key=>game.readGame(F.HULL,F.INFIRMARY,key)
  const get=(slot,key)=>game.readGame(F.PERSON,slot,key)
  const list=$('wardPeople'),places=$('wardPlaces')
  const number=i=>String(i+1).padStart(2,'0')
  const bedName=i=>'Койка '+number(i)
  const rate=n=>'+'+n+'/ч'
  const cross='<svg aria-hidden="true" viewBox="0 0 42 46">'+
    '<path d="M21 1 38 11v22L21 45 4 33V11ZM21 5l13 8v18L21 41 8 31V13Z"/>'+
    '<path d="M18 11h6v8h7v6h-7v9h-6v-9h-7v-6h7Z"/></svg>'
  let people=[],beds=[],world=-1,person=-1,contact=false
  const current=()=>people.find(p=>p.id===person)
  function inspect(slot){
    const id=get(slot,F.PERSON_ID),line=read(F.CREW_COUNT)
    const place=slot<line?'Строй '+number(slot):'Резерв '+number(slot-line)
    const eligible=!!info(id,F.WARD_ELIGIBLE)
    const health=get(slot,F.HP)+'/'+get(slot,F.MAX_HP)
    return {slot,id,place,health,eligible,card:document.createElement('button')}
  }
  function choose(id){
    person=id
    $('wardWounds').scrollTop=0
    update()
    current().card.scrollIntoView?.({block:'nearest'})
  }
  function place(i){
    const patient=info(i,F.WARD_PATIENT)
    if(patient>=0&&patient!==person){
      choose(patient)
      return
    }
    if(contact||beds[i].disabled)return
    if(game.act(F.BERTH,person,patient===person?-1:i,0))save()
    update()
  }
  function paintCard({slot,id,place,health,eligible,card}){
    const bed=info(id,F.WARD_BED)
    const state=bed>=0?bedName(bed):eligible?'Ранение':get(slot,F.INJURY_COUNT)?'Последствия':'В норме'
    card.tabIndex=person===id?0:-1
    card.className=bed>=0?'wardPatient':eligible?'wardHurt':''
    card.setAttribute('aria-pressed',String(id===person))
    card.setAttribute('aria-label',card.title=crewName(id)+' · '+place+' · '+health+' · '+state)
    card.innerHTML='<span class="crewPortrait" data-member="'+slot+'" style="background-position:'+portraitPosition(id)+'"></span>'+
      '<span><b>'+crewName(id)+'</b><em>'+state+'</em></span>'+
      '<span class="wardValue">'+health+'</span>'+
      '<span class="wardFill" style="width:'+100*get(slot,F.HP)/get(slot,F.MAX_HP)+'%"></span>'
  }
  function update(){
    people.forEach(paintCard)
    roster.portraits(list)
    const {slot,id,place,health,eligible}=current()
    const bed=info(id,F.WARD_BED),extra=info(id,F.WARD_EXTRA),clinic=info(id,F.WARD_CLINIC)
    shipPortrait('wardPortrait',slot)
    $('wardName').textContent=crewName(id)
    $('wardPlace').textContent=place
    $('wardHealth').textContent='Здоровье '+health
    $('wardBar').style.width=100*get(slot,F.HP)/get(slot,F.MAX_HP)+'%'
    $('wardRate').textContent='В пути '+rate(total(extra?F.WARD_FIT_TRAVEL:F.WARD_TRAVEL))+
      ' · Стоянка '+rate(total(extra?F.WARD_FIT_CAMP:F.WARD_CAMP)+clinic)
    $('wardRate').classList.toggle('wardGood',!!extra||!!clinic)
    const need=info(id,F.WARD_NEED),covered=info(id,F.WARD_COVERED)
    const wounds=medicalRecord(slot)
    $('wardWounds').innerHTML=wounds.length?wounds.map(({name,effect,duration},i)=>{
      const supply=i>=need?'':i<covered?'<span class="wardGood">Есть аптечка</span>':'<span class="wardLow">Нет аптечки</span>'
      return '<div class="wardWound"><div class="shipLine"><b>'+name+' · '+duration+'</b>'+supply+
        '</div><div>'+effect+'</div></div>'
    }).join(''):'<div class="wardClear">'+(eligible?'Травм нет. Здоровье восстановится без аптечек.':'Здоровье восстановлено')+'</div>'
    let taken=0
    beds.forEach((button,i)=>{
      const occupant=info(i,F.WARD_PATIENT),free=occupant<0,own=occupant===id
      if(!free)taken++
      const action=contact?free?'Свободна':crewName(occupant):
        own?'Выписать':!free?crewName(occupant):!eligible?'Свободна':bed>=0?'Перевести':'Разместить'
      button.disabled=(free&&(!eligible||contact))||(own&&contact)
      button.className=own?'wardMine':free?'wardFree':'wardTaken'
      const label=!contact&&(own||free&&eligible)?crewName(id)+' · ':''
      button.setAttribute('aria-label',button.title=bedName(i)+' · '+label+action)
      const icon=free?cross:'<span class="crewPortrait" data-member="'+people.find(p=>p.id===occupant).slot+
        '" style="background-position:'+portraitPosition(occupant)+'"></span>'
      button.innerHTML=icon+'<span><em>'+bedName(i)+'</em><b>'+action+'</b></span>'
    })
    roster.portraits(places)
    $('wardCapacity').textContent='Койки · '+taken+' / '+beds.length
    $('wardStatus').textContent=bed>=0?bedName(bed)+' · '+crewName(id):eligible?'Без койки':'Лечение не требуется'
    $('wardHint').textContent=contact?'До конца встречи доступен только осмотр.':
      !eligible?'':
      clinic?'В порту вас примут на стоянке. Ещё +'+clinic+' здоровья в час.':
      bed<0&&taken===beds.length?'Койки заняты. Выберите пациента и выпишите его.':
      !module(F.MODULE_INSTALLED)?'Без модуля корабельная койка не ускоряет лечение.':
      'Строй не меняется. После лечения койка освободится.'
  }
  function comparison(){
    const fitted=module(F.MODULE_INSTALLED)
    $('wardBenefit').textContent=module(F.MODULE_BROKEN)?'Повреждён · ремонт на верфи '+module(F.HULL_REPAIR)+' кр.':(fitted?'Модуль установлен · ':'С модулем · ')+'на койке +'+total(F.WARD_BONUS)+' здоровья/ч'
    $('wardUpgrade').hidden=!!fitted||contact
    $('wardUpgrade').textContent='Улучшить · '+module(F.MODULE_PRICE)+' кр. →'
    $('wardUpgrade').title='Сравнить в разделе «Корпус». Установка в порту.'
    $('wardUpgrade').onclick=()=>upgrade()
  }
  function render(keepSelection=false){
    people=Array.from({length:read(F.ROSTER_COUNT)},(_,i)=>inspect(i))
    $('wardGrid').hidden=!people.length
    if(!people.length)return
    contact=game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
    people.sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.slot-b.slot)
    const hurt=people.filter(p=>p.eligible).length
    $('wardCount').textContent='Ранены · '+hurt
    $('wardMember').hidden=contact
    $('wardMember').title='Открыть команду, изменить строй или выбрать замену из резерва'
    $('wardMember').onclick=()=>{if(!contact)member(current().slot)}
    const stock=read(F.MEDICINE),due=read(F.CARE_DUE)
    $('wardStock').textContent='Аптечки · '+stock+' на борту'+(due?' · '+due+' в сутки':'')
    $('wardStock').classList.toggle('wardLow',stock<due)
    $('wardStock').title='За весь рейс израсходовано аптечек · '+read(F.MEDICINE_USED)
    $('wardRule').textContent=!due?'':stock<due?
      'Первыми лечатся нанятые раньше. Без аптечки срок не идёт.':
      'Каждая временная травма требует аптечку в сутки.'
    const prior=world===read(F.WORLD_SEED)&&current()
    if(!prior||!keepSelection&&hurt&&!prior.eligible)person=people[0].id
    world=read(F.WORLD_SEED)
    list.textContent=''
    people.forEach(({id,card},i)=>{
      card.onclick=()=>choose(id)
      card.onkeydown=e=>{
        if(e.code!=='ArrowUp'&&e.code!=='ArrowDown')return
        e.preventDefault()
        const next=people[i+(e.code==='ArrowUp'?-1:1)]
        if(next){choose(next.id);next.card.focus()}
      }
      list.append(card)
    })
    places.textContent=''
    beds=Array.from({length:total(F.WARD_BEDS)},(_,i)=>{
      const button=document.createElement('button')
      button.onclick=()=>place(i)
      places.append(button)
      return button
    })
    comparison()
    choose(person)
  }
  return {render}
}
