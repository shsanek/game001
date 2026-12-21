// Read the same ledger and capped projections that commit on settlement.
// Looking at a port, a commission or a radio offer never adds an entry.
const reputation=(()=>{
  const get=(key,id=0)=>game.readGame(F.REPUTATION,id,key)
  const ids=Array.from({length:F.FCT_COUNT},(_,i)=>i)
  const score=id=>get(F.REP_SCORE,id)
  const signed=n=>n<0?'−'+(-n):n?'+'+n:'0'
  const ink=n=>'<strong class="repValue '+(n>0?'repPlus':n<0?'repMinus':'')+'">'+signed(n)+'</strong>'
  const reasons=[
    'Нет встреч','Заказ выполнен','Договор расторгнут','Заказ провален','Архив не вернули','Помощь местным',
    'Доставка помощи после войны','Помощь пострадавшему порту','Поставка нужного товара','Передан ритм Хора','Срыв переговоров','Потерян корабль',
    'Спасены люди из конвоя','Возвращены фильтры','Криосоль для больницы','Клиника осталась без соли',
    'Запись вышла в эфир','Единственная копия продана','Шахтёр спасён','Лента у владельца шахты',
    'Возвращены лекарства','Лекарства разделили','Найдена новая партия','Раскрыт подлог','Подлог скрыт',
    'Медпункт закрыт','Лекарства для посёлка','Неверный сигнал у клети'
  ]
  function effect(id){
    const limit=get(F.REP_THRESHOLD)
    if(id===F.FCT_RAIDERS){
      const n=get(F.REP_PURSUIT)
      return n?'В погоне идут быстрее на '+n+'%.':'При −'+limit+' начнут быстрее преследовать экипаж.'
    }
    const price=get(F.REP_TRADE,id)
    let line=price?'Расчёт цен · '+signed(price)+' к доверию порта.':'Обычные цены.'
    if(score(id)<=-limit)line+=' Нет доступа к особым заказам.'
    if(id===F.FCT_CHOIR){
      const permission=get(F.REP_PASSAGE)
      line+=' '+(permission>0?'Разведчики пропускают без вызова.':permission<0?'При перехвате идут быстрее.':'При +'+limit+' разведчики пропустят без вызова.')
    }
    return line
  }
  function overview(){
    const limit=get(F.REP_THRESHOLD)
    const cards=ids.map(id=>{
      const day=get(F.REP_DAY,id),delta=get(F.REP_CHANGE,id)
      const event=day?'День '+day+' · '+reasons[get(F.REP_REASON,id)]+' '+ink(delta):'Нет записей'
      return '<article class="repGroup"><div class="repName">'+factions.name(id)+ink(score(id))+'</div>'+
        '<div>'+factions.interest(id)+'</div><div class="repTerms">'+effect(id)+'</div>'+
        '<div class="repEvent">'+event+'</div></article>'
    }).join('')
    return '<div class="repGuide">Репутация экипажа · от −100 до +100. Доверие порта учитывается отдельно. '+
      'С +'+limit+' фракция даёт скидку, с −'+limit+' повышает цены и закрывает перехваты, архивы, копирование и разборку.</div>'+
      '<div class="repGrid">'+cards+'</div><div class="repGuide">Как вернуть доверие · Выполните доступный заказ фракции или продайте её порту нужный груз из другого порта. '+
      'Засчитают первую партию товара за день. С Хором можно договориться, повторив ритм нового дозора.</div>'
  }
  function journal(){
    return '<details class="repJournal"><summary>Фракции · отношения и решения</summary>'+overview()+'</details>'
  }
  const link=(button,parent,change)=>button(parent,'repLink','Фракции',()=>change('factions'))
  const identity=id=>factions.short(id)+(score(id)?' '+signed(score(id)):'')
  function client(add,button,parent,change,id,preview,detail=true){
    const pane=add(parent,'div','repClient')
    const row=add(pane,'div','repLead','<b>'+factions.name(id)+'</b> '+ink(score(id)))
    link(button,row,change)
    if(detail)add(pane,'div','repInterest',factions.interest(id))
    if(preview)add(pane,'div','repPreview',preview)
  }
  function projection(key,base,first){
    const parts=[]
    const limit=get(F.REP_THRESHOLD)
    for(const id of [first,...ids.filter(i=>i!==first)]){
      const n=get(key,base*F.FCT_COUNT+id)
      if(!n&&id!==first)continue
      const now=score(id),next=now+n
      const crossing=now>-limit&&next<=-limit?' · ограничат заказы':now<=-limit&&next>-limit?' · снимут ограничения':
        now<limit&&next>=limit?' · скидка':now>=limit&&next<limit?' · без скидки':''
      parts.push((id===first?'':factions.short(id)+' ')+ink(n)+crossing)
    }
    return parts.join(' / ')
  }
  function order(add,button,parent,change,kind,getJob){
    const id=factions.job(kind),type=getJob(F.JOB_KIND)
    const project=key=>projection(key,kind+1,id)
    const done=getJob(F.JOB_RETURNING)
    const lines=['Сдать '+project(F.REP_FINISH),'Отменить '+project(F.REP_CANCEL)]
    if(!done&&type!==F.JOB_DELIVERY&&type!==F.JOB_ARCHIVE)lines.push('Провал '+project(F.REP_FAIL))
    if(!done&&type===F.JOB_ARCHIVE)lines.push('Оставить архив '+project(F.REP_DONATE))
    if(!done&&(type===F.JOB_HUNT||type===F.JOB_RAID))lines.push('Победить · Рейдеры '+ink(get(F.REP_DEFEAT)))
    client(add,button,parent,change,id,lines.join(' · '),kind>=0)
  }
  function story(add,button,parent,change,id,scene){
    const owner=factions.story(id)
    const project=key=>projection(key,id,owner)
    const options=scene.story.branches.map((name,i)=>name+' '+project(F.REP_STORY_A+i))
    if(scene.blocked)options.splice(1,1)
    if(id===F.STORY_CONVOY&&scene.p!==F.STORY_HOME_B)options[1]+=' / Рейдеры '+ink(get(F.REP_DEFEAT))
    const early=scene.p<=F.STORY_FORK
    const lines=early?(id===F.STORY_DEBT&&scene.get(F.DEBT_PROOF)===1?[options[1]]:options):[options[scene.branch]]
    if(id===F.STORY_SHAFT&&(early||!scene.branch&&!scene.get(F.STORY_STAGE)&&!scene.get(F.STORY_RESCUE_LOAD)))lines.push('Ошибка у клети '+ink(get(F.REP_WRONG_SIGNAL)))
    if(scene.supply&&early||supplyBrief(scene.get(F.STORY_STAGE))||echoBrief(scene.get(F.STORY_STAGE))||convoyBrief(scene.get(F.STORY_STAGE))||id===F.STORY_SHAFT&&(early||!scene.get(F.STORY_RESCUE_LOAD)&&scene.get(F.STORY_RESULT))||
       (id===F.STORY_ECHO&&scene.get(F.STORY_STAGE)===F.STORY_STAGE_ECHO)||
       (id===F.STORY_CONVOY&&(early||scene.p===F.STORY_RIGHT)))
      lines.push('Провал '+project(F.REP_STORY_FAIL))
    lines.push('Отмена после принятия '+project(F.REP_STORY_QUIT))
    client(add,button,parent,change,owner,lines.join(' · '),scene.p===F.STORY_NEW)
  }
  function blocked(){
    const ids=new Set(jobOffers.filter(k=>get(F.REP_ACCESS,k)===0).map(k=>get(F.REP_CLIENT,k)))
    if(!ids.size)return ''
    return Array.from(ids,identity).join(', ')+' · Ограничен доступ к особым заказам. Для восстановления подойдут перевозки и поставки по спросу.'
  }
  function commerce(){
    const id=get(F.REP_SHOP),adjust=get(F.REP_TRADE,id)
    if(!adjust)return ''
    return identity(id)+' · '+(adjust>0?'Скидка':'Наценка')
  }
  function sale(i){
    const n=get(F.REP_SHIPMENT,i)
    return n>0?factions.short(get(F.REP_SHOP))+' '+signed(n):''
  }
  function receipt(){
    const before=ids.map(score)
    return ()=>ids.filter(id=>score(id)!==before[id]).map(id=>
      factions.short(id)+' · '+signed(before[id])+' → '+signed(score(id))).join(' · ')
  }
  return {receipt,get,score,signed,identity,journal,link,overview,order,story,blocked,commerce,sale}
})()
