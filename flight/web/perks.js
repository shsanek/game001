// Display strings only. Purchases, readiness, costs and per-person effects
// come from the same C++ record used at the beginning of each encounter.
const perkCatalog=[
  ['Летопись','Боевой опыт +20% до уровня 11. На уровне 11 бонус исчезнет, а очко вернётся.'],
  ['Каркас','Максимум здоровья +25%. Сохранится и при дальнейшем росте здоровья.'],
  ['Тропа','Шаг дешевле на 1 ОД, минимум 2. Усталость от местности вдвое ниже. За высоту только усталость.'],
  ['Разлом','Порог травм у цели ×0,66. Минимум 10 урона здоровью. В тренировке виден расчёт в журнале.'],
  ['Настройка','Каждый промах добавляет 10 п. п. к шансу попадания. Попадание сбрасывает бонус.'],
  ['Передышка','Уменьшает накопленную усталость вдвое.'],
  ['Зажигание','В следующем раунде боец ходит раньше остальных.'],
  ['Просвет','За частичной помехой шанс сохранить цель растёт с 25% до 50%. Сквозь стену не действует.'],
  ['Мерцание','К обеим защитам прибавляется 15% текущей инициативы. Усталость ослабляет эффект.'],
  ['Завет','Решимость +25%. Учитывает черту и дальнейшие повышения.'],
  ['Венец','Удары по шлему больше не умножают урон здоровью на 1,5. Износ остаётся.'],
  ['Перехват','За первую смену модуля или ячейки в свой ход боец не тратит ОД. Ожидание не обновляет льготу.'],
  ['Потенциал','Сразу усильте три характеристики на их максимум без звёзд. Уровень и опыт останутся прежними.'],
  ['Охват','В контакте каждый союзник рядом с целью даёт +10 вместо +5 к попаданию.'],
  ['Эхо','Дальняя защита растёт на 1 плюс 10% её базы за гекс дистанции. Суммарно не меньше +10.'],
  ['Ритм','Усталость вдвое слабее снижает инициативу. Ожидание не сдвигает ход в следующем раунде.'],
  ['Ротация','Обмен с выбранным соседом по команде без реакций. Бегущий не участвует.'],
  ['Сцепление','Ближние действия модулей расходуют на 25% меньше сил.'],
  ['Резонанс','«Импульс» расходует на 25% меньше сил.'],
  ['Рефракция','«Фокус» расходует на 25% меньше сил.'],
  ['Круг','Окружение не снижает защиту. Против «Охвата» остаётся обычный штраф в 5 за союзника.'],
  ['Отшельник','Если в радиусе 3 гексов нет своих, обе защиты, оба навыка и решимость растут на 15%.'],
  ['Скольжение','Переход на выбранный свободный соседний гекс без ответных реакций.'],
  ['Прилив','Раз за свой ход при устранении противника верните 4 ОД. Потолок — 9 ОД.'],
  ['Метка','После попадания в шлем следующее попадание тоже придётся в шлем. Промах сохраняет метку.'],
  ['Вуаль','Шлем и корпус с общей нагрузкой до 15 снижают входящий урон здоровью на 60%. Чем тяжелее защита, тем меньше эффект. От 43 он исчезает.'],
  ['Обшивка','Каждые 20 единиц оставшейся брони на шлеме и корпусе снижают износ на 1%.'],
  ['Трепет','Проверка морали с 1 урона здоровью. Шанс устоять ниже на 15% вашей решимости, максимум на 20 п. п.'],
  ['Корона','Устранение врага даёт +25% урона до конца следующего хода. Повтор обновляет срок.'],
  ['Бастион','До начала следующего хода урон здоровью и износ брони уменьшаются вдвое.'],
  ['Маяк','Сплочение в 4 гексах раз за раунд. Мораль +1 до стойкости. Шанс +40% решимости, −10 за гекс. Бегущим +2 без штрафа.'],
  ['Вызов','Провокация до 3 гексов. Противник на своём ходу выберет вас, если сможет атаковать без опасного прорыва.'],
  ['Привод','Нагрузка шлема и корпуса на 30% ниже. Сил и инициативы станет больше. Не меняет защиту «Вуали».'],
  ['Изъян','По цели с временной травмой урон и износ брони +20%. Травмы появляются в рейсе.'],
  ['Помеха','Каждая атака до хода противника снижает оба его навыка на 10% до конца хода. Считаются и промахи.'],
  ['Пульсар','Раз за бой вместо гибели остаётся 11–15 здоровья. До своего хода +15 к обеим защитам, решимости и инициативе.']
]
// Each device has its own engraving on a circular or faceted mount. Active
// commands use the same path here, on the action strip and in the detail.
const perkArt=[
  'M12 6Q8 2 2 4v14q6-2 10 2 4-4 10-2V4q-6-2-10 2Zm0 0v14M5 8l4 1m-4 3 4 1m6-4 4-1m-4 5 4-1',
  'M12 2 3 6l1 10 8 6 8-6 1-10ZM7 12h10M12 7v10M5 6l2 2m12-2-2 2',
  'M2 19h8l4-9h8L12 2l-5 5M3 11l4 4m-5-2 3 3m11-2 6 6h-9',
  'M10 2 5 5 2 11l3 7 4 3 1-6-4-3 5-2Zm5 1-1 6 4 3-5 2-1 8 7-4 3-6-2-5Z',
  'M12 2v5m0 10v5M2 12h5m10 0h5M8 4a9 9 0 0 0-4 4m16 0a9 9 0 0 0-4-4M4 16a9 9 0 0 0 4 4m8 0a9 9 0 0 0 4-4m-8-7 3 3-3 3-3-3Z',
  'M3 9h12a3 3 0 1 0-3-3M2 13h17a3 3 0 1 1-3 3M5 17h4a2 2 0 1 1-2 2',
  'M14 2 5 14h6l-1 8 9-12h-6zM3 10l5-6m8 16 5-6',
  'M2 12q10-14 20 0-10 14-20 0Zm6 0a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 2v2m0 16v2',
  'M13 2l2 7 7 2-7 2-2 8-2-8-7-2 7-2zM3 4h4M5 2v4m13 13h4m-2-2v4',
  'M3 5h5l4 4 4-4h5l-4 7 3 6-8 4-8-4 3-6Zm9 4v13M3 5l4 7 5 4 5-4 4-7',
  'M3 10q0-6 9-8 9 2 9 8v7l-6 4-1-8 5-3H5l5 3-1 8-6-4ZM12 3v4',
  'M4 8h13l-3-3m6 11H7l3 3M3 12l5 4m13-4-5-4m-5 4h2',
  'M12 2 7 11h10ZM6 12 1 21h10Zm12 0-5 9h10ZM12 15v2',
  'M8 4H4v5m12-5h4v5M4 15v5h5m11-5v5h-5M2 12h5l-2-2m2 2-2 2m17-2h-5l2-2m-2 2 2 2M12 8l2 4-2 4-2-4Z',
  'M7 3a11 11 0 0 0 0 18M10 6a7 7 0 0 0 0 12m3-9a4 4 0 0 0 0 6m4-8 5 5-5 5Z',
  'M4 5h16M8 2h8M2 13h5l2-5 4 10 3-5h6M4 17l5 5h6l5-5',
  'M3 8h17l-5-5m6 13H4l5 5M20 8l-3 3M4 16l3-3',
  'M9 8l4-4a5 5 0 1 1 7 7l-4 4M8 9l-4 4a5 5 0 1 0 7 7l4-4m-7 0 8-8',
  'M2 12q3-14 6 0t6 0 6 0M2 18q3-12 6 0t6 0 6 0M4 3h16',
  'M12 3 3 19h18ZM2 9l10 4 10-5m-10 5 10 2',
  'M12 2 3 7v10l9 5 9-5V7ZM12 7l5 3v4l-5 3-5-3v-4ZM3 7l4 3m10 0 4-3M12 17v5',
  'M19 3a10 10 0 1 0 2 15A11 11 0 0 1 19 3Zm-1 5 1 2 3 1-3 1-1 3-1-3-3-1 3-1Z',
  'M3 6l6 6-6 6M10 6l6 6-6 6M20 3v18',
  'M2 17c7-1 4-11 13-12l6 2-5 1-4 4 4 4h6M2 20h20M3 12l2-4 3-3',
  'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6m9-9 4 6-4 6-4-6Z',
  'M2 8q5-7 10 0t10 0M2 13q5-7 10 0t10 0M2 18q5-7 10 0t10 0',
  'M12 2 2 7l10 5 10-5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  'M9 4 5 7l1 5-3 4 4 4m8-16 4 3-1 5 3 4-4 4M12 3l2 4-2 7-2-7Zm0 14v3',
  'M2 7l5 4 5-8 5 8 5-4-3 10H5ZM6 21h12m-6-10v2',
  'M12 2 3 6v5q1 7 9 11 8-4 9-11V6zM12 6v11M7 10h10',
  'M5 4a11 11 0 0 0 0 14M8 7a6 6 0 0 0 0 8M19 4a11 11 0 0 1 0 14M16 7a6 6 0 0 1 0 8M12 6v12l-3 3h6l-3-3',
  'M3 3v7l5 4-5 6 9-4 9 4-5-6 5-4V3l-6 5m-6 0L3 3m9 1v6m0 2v1',
  'M3 10l9-8 9 8-6-2v9H9V8Zm1 3v4l3 4h10l3-4v-4',
  'M12 3c-6 0-9 6-9 10s4 8 9 8 9-4 9-8M21 3l-9 9m-4 1a4 4 0 1 0 8 0',
  'M3 4l9 6 9-6M3 10l9 6 9-6M3 16l9 6 9-6',
  'M12 2v5m0 10v5M2 12h5m10 0h5M7 8Q1 14 6 18m11-2q6-6 1-10M12 7l4 5-4 5-4-5Z'
]
const perkEngraving=i=>'<svg class="perkGlyph" aria-hidden="true" viewBox="0 0 24 24"><path d="'+perkArt[i]+'"/></svg>'
const perkSeal='<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M4 6V4a3 3 0 1 1 6 0v2m-8 0h10v7H2zM7 9v1"/></svg>'
const perkRanks=['I','II','III','IV','V','VI','VII']
function createPerkPanel({person,stats,labels,perkInfo,learn}){
  let slot=0,choosing=false,id=0,gifting=false,mask=0,owner=-1
  const get=(key,k=id)=>perkInfo(slot,k,key)
  const rows=[],buttons=[],gifts=[]
  const add=(parent,tag,style)=>{
    const el=document.createElement(tag)
    el.className=style
    parent.append(el)
    return el
  }
  const picked=(button,on)=>button.setAttribute('aria-pressed',String(!!on))
  const shortLabels=['Здоровье','Запас сил','Решимость','Инициатива','Бл. навык','Дал. навык','Бл. защита','Дал. защита']
  const total=()=>gifts.reduce((n,_,i)=>n+((mask>>i)&1),0)
  function select(index){
    id=index
    gifting=false
    mask=0
    update()
  }
  function navigate(e){
    if(!/^Arrow(Left|Right|Up|Down)$/.test(e.code))return
    e.preventDefault()
    const r=get(F.PERK_ROW)-1,here=rows[r].ids
    const dy=+(e.code==='ArrowDown')-+(e.code==='ArrowUp')
    const dx=+(e.code==='ArrowRight')-+(e.code==='ArrowLeft')
    const next=rows[r+dy]?.ids
    if(!next)return
    const x=Math.round(here.indexOf(id)+(next.length-here.length)/2)+dx
    select(next[Math.max(0,Math.min(x,next.length-1))])
    buttons[id].focus()
  }
  function makeTree(){
    // The catalog is shared, but the ABI owns the row assignment. It
    // becomes available only after a roster is opened for the first time.
    for(const [i,numeral] of perkRanks.entries()){
      const line=add($('perkRows'),'div','perkTier')
      const gate=add(line,'span','perkGate')
      const branch=add(line,'div','perkBranch')
      const ids=[]
      line.setAttribute('role','group')
      for(let k=0;k<perkCatalog.length;k++){
        if(get(F.PERK_ROW,k)!==i+1)continue
        const active=get(F.PERK_AP,k)>0
        const b=buttons[k]=add(branch,'button','perkNode'+(active?' active':''))
        b.onclick=()=>select(k)
        b.onkeydown=navigate
        ids.push(k)
      }
      rows.push({line,gate,ids,numeral})
    }
  }
  labels.forEach((name,attr)=>{
    const b=add($('perkGift'),'button','perkAttribute')
    b.onclick=()=>{mask^=1<<attr;update()}
    gifts.push(b)
  })
  $('perkCancel').onclick=()=>select(id)
  $('perkConfirm').onclick=()=>{
    if(choosing||!get(F.PERK_READY))return
    if(id===F.PERK_SURGE&&!gifting){gifting=true;update();gifts[0].focus();return}
    if(gifting&&total()!==3)return
    if(learn(id,mask)){select(id);buttons[id].focus()}
  }
  const describe=k=>get(F.PERK_AP,k)<0?'Пассивный':
    'Активный · '+get(F.PERK_AP,k)+' ОД'+(get(F.PERK_FATIGUE,k)?' · +'+get(F.PERK_FATIGUE,k)+' уст.':'')
  function update(){
    const row=get(F.PERK_ROW),spent=get(F.PERK_SPENT)
    const points=person(slot,F.PERK_POINTS),known=get(F.PERK_KNOWN)
    $('perkBalance').textContent='Свободно '+points
    $('perkProgress').textContent='Вложено '+spent
    $('perkUnlock').textContent=spent>=6?'Все ряды открыты':'Далее ряд '+perkRanks[spent+1]
    $('perkUnlock').title='Каждая покупка открывает следующий ряд'
    rows.forEach(({line,gate,ids,numeral},i)=>{
      const locked=i>spent
      line.classList.toggle('locked',locked)
      line.classList.toggle('current',row===i+1)
      line.setAttribute('aria-label',gate.title='Ряд '+numeral+(locked?' · Нужно вложить '+i+' очк. в любые перки':' · Открыт'))
      gate.innerHTML='<b>'+numeral+'</b>'+(locked?'<small>'+perkSeal+i+'</small>':'')
      for(const k of ids){
        const b=buttons[k],learned=get(F.PERK_KNOWN,k),ready=get(F.PERK_READY,k)
        const state=learned?'Изучено':locked?'Ряд закрыт':ready?'Можно изучить':'Нет свободных очков'
        const [name,desc]=perkCatalog[k]
        const label=name+' · '+describe(k)+' · '+state
        b.title=label+' · '+desc
        b.setAttribute('aria-label',label)
        b.classList.toggle('learned',!!learned)
        b.classList.toggle('ready',!!ready)
        b.tabIndex=id===k?0:-1
        picked(b,k===id)
        const mark=learned?'✓':ready?'+':''
        const content='<span class="perkIcon">'+perkEngraving(k)+'</span><span class="perkLabel">'+name+'</span>'+
          (mark?'<i aria-hidden="true">'+mark+'</i>':'')
        if(b.innerHTML!==content)b.innerHTML=content
      }
    })
    $('perkGift').hidden=$('perkCancel').hidden=!gifting
    $('perkDetail').classList.toggle('gifting',gifting)
    $('perkEmblem').innerHTML=perkEngraving(id)
    $('perkDetail').classList.toggle('active',get(F.PERK_AP)>0)
    $('perkName').textContent=perkCatalog[id][0]
    $('perkKind').textContent=describe(id)
    let text=perkCatalog[id][1]
    if(gifting){
      gifts.forEach((b,i)=>{
        const on=!!(mask&(1<<i)),gain=get(F.PERK_GIFT_VALUE,i)
        b.disabled=!on&&total()===3
        b.textContent=shortLabels[i]+' +'+gain
        b.title=labels[i]+' · сейчас '+stats(slot,i,F.VALUE)
        picked(b,on)
      })
      $('perkKind').textContent='Выберите 3 показателя до поправок'
      text=''
    }else if(known&&id===F.PERK_SURGE){
      text=shortLabels.flatMap((label,i)=>get(F.PERK_MASK)&(1<<i)?[label+' +'+get(F.PERK_GIFT_VALUE,i)]:[]).join(' · ')
    }else if(id===F.PERK_ARCHIVE&&get(F.PERK_RETURNED)){
      text='Очко возвращено. Опыт начисляется без бонуса «Летописи».'
    }
    $('perkCaption').textContent=text
    const locked=row>spent+1
    $('perkState').textContent=known?'Ряд '+perkRanks[row-1]:locked?'Ряд '+perkRanks[row-1]+' · вложите '+(row-1)+' очк.':
      choosing?'Завершите перестановку':!points?(person(slot,F.RANK)>=11?'Предел очков':'Очко за уровень'):'Доступно · 1 очко'
    const action=$('perkConfirm')
    action.disabled=!!choosing||!get(F.PERK_READY)||gifting&&total()!==3
    action.textContent=known?'✓ Изучено':locked?'Закрыто · ещё '+(row-1-spent):
      !points?'Нет свободных очков':gifting?'Изучить · '+total()+' из 3':
      id===F.PERK_SURGE?'Выбрать показатели':'Изучить за 1 очко'
  }
  function render(next,busy){
    slot=next
    choosing=busy
    if(!rows.length)makeTree()
    const current=person(slot,F.PERSON_ID)
    if(owner!==current||get(F.PERK_KNOWN)||busy){gifting=false;mask=0}
    if(owner!==current){
      const available=buttons.findIndex((_,k)=>get(F.PERK_READY,k))
      id=available<0?0:available
    }
    owner=current
    update()
  }
  return {render,focus:()=>buttons[id]?.focus(),reset:()=>{gifting=false;mask=0},cancel:()=>{if(!gifting)return false;select(id);buttons[id].focus();return true}}
}
