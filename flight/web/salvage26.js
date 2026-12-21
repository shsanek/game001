const salvageParts=['Медблок','Насос','Узел воздуха']
const salvageRead=(key,id=-1)=>game.readGame(F.JOB,id,key)
const salvageList=mask=>salvageParts.filter((_,i)=>mask&(1<<i)).join(', ')
function salvageChoice(get){
  const trust=get(F.SALVAGE_RELATION)
  return (trust>0?'«Скат» доверяет вам':trust<0?'«Скат» откроет огонь':'«Скат» уже на борту')
}
function salvageBudget(get){
  const i=get(F.SALVAGE_PRIORITY)
  return (i>=0?'За '+salvageParts[i].toLowerCase()+' верфь доплатит 400 кр. Без договора «Скат» пойдёт за деталью с '+get(F.SALVAGE_RACE)+'-го раунда. ':'')+
    'Погрузите хотя бы одну деталь и вернитесь к трапу до конца '+get(F.JOB_DURATION)+'-го раунда. Если разгромите «Скат», весь лом сразу ваш.'
}
function salvageDescription(get,returning){
  if(returning)return get(F.SALVAGE_HOLD)?
    (get(F.SALVAGE_HOLD)===7?'Весь лом на борту. ':'Груз опечатан. ')+'Продайте детали верфи или установите их бесплатно. При отмене заказа порт заберёт остаток.':
    'Опись закрыта. Заберите плату за работу.'
  const trust=get(F.SALVAGE_RELATION)
  return products.DeckModel[F.DECK_WRECK].name+' дрейфует без света. В рации трещат чужие резаки. '+
    (trust>0?'«Скат» помнит уговор и готов уступить вам узел воздуха.':
    trust<0?'«Скат» помнит последнюю встречу. Будут стрелять без предупреждения.':
    'Артель «Скат» предлагает раздел. Забрать дорогой узел в обход уговора можно только с боем.')+
    ' Трофеи можно продать или поставить на корабль.'
}
function salvagePayoff(panel,get,run){
  const mask=get(F.SALVAGE_HOLD)
  for(const [i,label] of salvageParts.entries()){
    if(!(mask&(1<<i)))continue
    const row=document.createElement('div')
    row.className='jobControls scrapPay'
    const title=document.createElement('b')
    title.title=productTip(products.salvage[i])
    title.textContent=label+' '+products.salvage[i].model.split(' ')[0]+(get(F.SALVAGE_PRIORITY)===i?' ★':'')
    row.append(title)
    function add(id,caption,cmd){
      const option=document.createElement('button')
      option.id=id+i
      option.textContent=caption
      option.onclick=()=>run(cmd,get(F.JOB_ID),i)
      row.append(option)
      return option
    }
    const fitted=game.readGame(F.HULL,i===2?F.QUARTERS:F.INFIRMARY,F.MODULE_INSTALLED)
    const name=i===2?'Установить · +4 места':'Установить лазарет'
    add('sellPart','Продать за '+salvageRead(F.SALVAGE_PRICE,i)+' кр.',F.JOB_SCRAP_SELL)
    add('fitPart',fitted?(i===2?'Жилой блок уже есть':'Лазарет уже есть'):name,F.JOB_SCRAP_FIT).disabled=!!fitted
    panel.append(row)
  }
  return !!mask
}
function salvageDebrief(outcome,labels,reasons){
  const phase=salvageRead(F.SALVAGE_PACT),rivals=salvageList(salvageRead(F.SALVAGE_HOLD,1))
  const sweep=salvageRead(F.SALVAGE_SWEEP)===1
  labels[F.VICTORY]=sweep?'Победа · весь лом на борту':'Трофеи на борту'
  reasons[F.VICTORY]=salvageList(salvageRead(F.SALVAGE_HOLD))+' · продайте или установите в порту. За работу ещё '+salvageRead(F.JOB_DUE)+' кр.'
  if(sweep)reasons[F.VICTORY]='«Скат» разбит. Все три детали уже в челноке. '+reasons[F.VICTORY]
  if(outcome!==F.VICTORY)reasons[outcome]=(salvageRead(F.SALVAGE_EXPIRED)?
    'Корпус треснул. Отряд ушёл без груза.':reasons[outcome])+' Заказ сорван.'
  if(rivals)reasons[outcome]+=' «Скат» вывез груз — '+rivals.toLowerCase()+'.'
  if(phase===-2)reasons[outcome]+=' Теперь «Скат» встретит вас огнём.'
  else if(outcome===F.VICTORY&&phase>0)reasons[outcome]+=' «Скат» доверяет вам. В следующий раз уступит узел.'
}
function salvagePanel(update,focus){
  const get=salvageRead,active=get(F.SALVAGE_PAD)>=0
  const panel=$('scrapPanel'),marks=$('scrapMarks'),list=$('scrapList')
  const button=$('scrapAct'),radio=$('scrapRadio')
  const labels=[$('partMed'),$('partPump'),$('partAir'),$('ourHatch'),$('theirHatch')]
  const pilot=id=>crewName(game.readGame(F.PERSON,id,F.PERSON_ID))
  const parts=mask=>salvageParts.filter((_,i)=>mask&(1<<i)).length
  const target=i=>i<3?get(F.SALVAGE_CELL,i):get(F.SALVAGE_PAD,i-3)
  $('scrapGuide').hidden=panel.hidden=marks.hidden=button.hidden=!active
  if(list.open)list.close()
  function issue(action){
    if(active&&action&&game.act(F.JOB_ORDER,action,get(F.JOB_ID),0))update()
  }
  $('scrapBack').onclick=()=>list.close()
  radio.onclick=()=>list.showModal()
  $('scrapSplit').onclick=()=>{list.close();issue(F.JOB_SPLIT)}
  $('scrapLeave').onclick=()=>{list.close();issue(F.JOB_DEPART)}
  // The slot always belongs to the active fighter. A preview may describe
  // a future pick-up, but only the command and part returned by Wasm can run.
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const carrier=i=>get(F.SALVAGE_CARRIER,i)
  const ally=id=>id>=0&&id<read(F.BATTLE_LIMIT)
  const carried=()=>salvageParts.findIndex((_,i)=>carrier(i)===read(F.ACTIVE))
  const reserved=i=>get(F.SALVAGE_PACT)>0&&(i===1||i===2&&get(F.SALVAGE_PACT)===1)
  const priority=get(F.SALVAGE_PRIORITY)
  function partAt(p){
    if(p>=0)for(let i=salvageParts.length-1;i>=0;i--)if(target(i)===p)return i
    return -1
  }
  function ground(p){
    const i=partAt(p)
    return i>=0?salvageParts[i]:p===target(3)?'Наш трап':p===target(4)?'Трап «Ската»':''
  }
  function distance(p){
    let d=Infinity
    for(let i=read(F.BATTLE_LIMIT);i<read(F.UNITS);i++){
      const rival=unit(i,F.CELL)
      if(rival>=0)d=Math.min(d,game.hexDistance(rival,p))
    }
    if(!Number.isFinite(d))return '«Скат» вне обзора'
    return '«Скат» '+(!d?'на месте':d===1?'рядом':'в '+d+' гексах')
  }
  function worth(i){
    const fit=i===2?F.QUARTERS:F.INFIRMARY
    return salvageParts[i]+' · '+get(F.SALVAGE_PRICE,i)+' кр.'+
      (game.readGame(F.HULL,fit,F.MODULE_INSTALLED)?'':i===2?' или +4 места':' или лазарет')
  }
  const take=i=>get(F.SALVAGE_DROPPED,i)?'Поднять':'Снять'
  function hint(a){
    if(a===F.JOB_SPLIT)return 'Раздел'
    if(a===F.JOB_STRIP)return get(F.SALVAGE_INTERCEPT)?'Перехватить':take(get(F.SALVAGE_PART))
    return jobHint(a)
  }
  function follow(a,p){
    if(a!==F.JOB_STRIP)return hint(a)+' · 0 ОД'
    const i=partAt(p)
    return (i>=0&&carrier(i)===-1?take(i):'Перехватить')+' · 0 ОД'
  }
  function provokes(i){
    return get(F.SALVAGE_PACT)===0&&(i!==0||carrier(i)>=read(F.BATTLE_LIMIT))
  }
  function advice(i,ready,held){
    if(reserved(i))return 'Доля «Ската» по договору'
    const owner=carrier(i)
    if(held===i)return ready?'В наш челнок':'Погрузка у бирюзового трапа'
    if(held>=0)return 'Сначала погрузите свой груз'
    if(ally(owner))return 'Несёт '+pilot(owner)
    if(!ready&&owner>=0)return unit(owner,F.STUN_TURNS)?'Встаньте рядом для перехвата':'Для перехвата оглушите носителя'
    if(provokes(i))return 'Откроют огонь за эту деталь'
    if(ready&&owner>=0)return 'У оглушённого носителя'
    return ready?'К бирюзовому трапу':'Встаньте на гекс детали'
  }
  const icons={
    'Снять':'M16 3a5 5 0 0 0-6 6L2.8 16.2a3.5 3.5 0 0 0 5 5L15 14a6 6 0 0 0 6-7l-4 4-4-4z M5.5 18.5h.1',
    'Поднять':'M12 12V2m-5 5 5-5 5 5 M4 13h16v8H4z M9 13v3h6v-3',
    'Погрузить':'M12 2v12m-5-5 5 5 5-5 M3 12v9h18v-9 M3 17h18',
    'Перехватить':'M3 7h17l-5-5m5 5-5 5 M21 17H4l5 5m-5-5 5-5'
  }
  function preview(p,idle){
    const i=get(F.SALVAGE_PART),held=carried(),a=get(F.SALVAGE_ACTION)
    const local=partAt(p),zone=held>=0&&get(F.SALVAGE_ZONE,p)===1
    const part=idle&&i>=0?i:zone?held:local
    const ready=i>=0&&i===part
    const verb=i>=0?hint(a):held>=0?'Погрузить':part>=0&&carrier(part)>=read(F.BATTLE_LIMIT)?'Перехватить':
      part>=0?take(part):'Снять'
    const block=part>=0?advice(part,ready,held):held>=0?'Встаньте у бирюзового трапа':'Встаньте на гекс детали'
    const title=verb+' (V) · 0 ОД · '+(i>=0?worth(i)+' · '+advice(i,true,held):block)
    button.disabled=i<0
    button.title=title
    button.setAttribute('aria-label',title)
    if($('scrapVerb').textContent!==verb){
      $('scrapVerb').textContent=verb
      $('scrapIcon').innerHTML='<path d="'+icons[verb]+'"/>'
    }
    button.onclick=()=>{
      if(i>=0&&!button.hidden&&!list.open&&get(F.SALVAGE_ACTION)===a&&get(F.SALVAGE_PART)===i)issue(a)
    }
    const mark=part<0?-1:zone||held===part?3:part
    labels.forEach((label,n)=>label.classList.toggle('highlight',n===mark))
    if(part<0)return
    const details=$('details'),head='<strong>'+worth(part)+'</strong>'
    const warning=held<0&&provokes(part)&&(ready||carrier(part)===-1)
    const showHint=idle||warning||reserved(part)||carrier(part)!==-1||held>=0
    const info=(showHint?(warning?'<em>'+block+'</em>':block)+' · ':'')+distance(p)
    if(idle){
      $('intent').hidden=false
      const action=ready?verb+' · 0 ОД':held>=0?'В руках':'По договору'
      $('route').innerHTML='<strong>'+action+'</strong>'
      $('route').title=title
      details.innerHTML='<div>'+head+'</div><div>'+info+'</div>'
      details.title=title+' · '+distance(p)
    }else{
      const row=document.createElement('div')
      row.innerHTML=head+' · '+info
      details.append(row)
      details.title+=' · '+row.textContent
    }
  }
  labels.forEach((label,i)=>{
    label.onpointerenter=e=>{if(e.pointerType!=='touch')hover=target(i)}
    label.onpointerleave=()=>hover=-1
    label.onclick=()=>{if(!label.hidden&&!marks.hidden)focus(target(i))}
  })
  function refresh(){
    if(!active)return
    panel.hidden=marks.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    button.hidden=panel.hidden||!!read(F.AUTOMATIC)
    if(panel.hidden)return
    const phase=get(F.SALVAGE_PACT),offer=get(F.SALVAGE_SPLIT),trusted=get(F.SALVAGE_RELATION)>0
    const action=get(F.SALVAGE_ACTION),ours=get(F.SALVAGE_HOLD),theirs=get(F.SALVAGE_HOLD,1)
    const go=action===F.JOB_DEPART,crew=[],away=[]
    for(let i=0;i<read(F.CREW_COUNT);i++){
      const p=game.readGame(F.UNIT,i,F.CELL)
      if(p<0)continue
      crew.push(i)
      if(get(F.SALVAGE_ZONE,p)!==1)away.push(i)
    }
    const details=$('scrapParts')
    details.textContent=''
    let carrying='',rival=''
    for(const [i,name] of salvageParts.entries()){
      const p=target(i),who=get(F.SALVAGE_CARRIER,i)
      const foreign=who>=read(F.BATTLE_LIMIT)||who===-2
      if(foreign)rival=name.toLowerCase()
      if(who>=0&&!foreign)carrying=pilot(who)+' · '+name.toLowerCase()
      const tag=(i===priority?'★ ':'')+name
      const row=document.createElement('button')
      row.disabled=p<0
      row.innerHTML='<b>'+(i===priority?'★ ':'')+worth(i)+'</b><span>'+
        (p===-1?'В нашем челноке':p===-2?'В челноке «Ската»':foreign?'Несёт «Скат»':
          who>=0?'Несёт '+pilot(who):(reserved(i)?'Доля «Ската» · ':get(F.SALVAGE_DROPPED,i)?'На палубе · ':'')+distance(p)+' · гекс '+(p+1)+' ↗')+'</span>'
      row.onclick=()=>{list.close();focus(p)}
      details.append(row)
      labels[i].title=worth(i)+(p>=0?' · '+distance(p):'')
      labels[i].textContent=tag+(who>=0?' · '+(foreign?'«Скат»':pilot(who)):'')
      labels[i].classList.toggle('reserved',reserved(i)||foreign)
    }
    const race=get(F.SALVAGE_RACE)
    const demand=priority>=0&&target(priority)>=0&&carrier(priority)===-1
    $('scrapGoal').textContent=go?'Отряд у трапа':
      action===F.JOB_STOW?'Груз у трапа':carrying|| (away.length&&ours?'К трапу · '+away.length+' чел.':
      phase<0?'«Скат» против нас':phase===1?'Ваша доля — медблок':phase===2?'Берите медблок и узел':
      demand?'★ '+salvageParts[priority]+' · '+get(F.SALVAGE_PRICE,priority)+' кр.':rival?'«Скат» несёт '+rival:
      offer?'«Скат» предлагает раздел':'Встаньте на гекс детали')
    $('scrapScore').textContent='Мы '+parts(ours)+' · «Скат» '+parts(theirs)+' · Вылет до '+get(F.JOB_DURATION)+'-го'
    panel.classList.toggle('danger',phase<0||read(F.ROUND)>=get(F.JOB_DURATION)-1)
    radio.disabled=!!read(F.AUTOMATIC)
    labels.forEach(label=>label.disabled=radio.disabled)
    radio.textContent=go?'К вылету':offer?'Раздел':'Опись'
    radio.classList.toggle('depart',go)
    $('scrapTitle').textContent=offer?'На связи «Скат»':go?'Челнок готов':'Опись «Инея»'
    $('scrapTerms').textContent=offer?
      (trusted?'«Знаем вас. Нам насос, вам медблок и узел. По рукам?»':
        '«Насос и узел наши. Вам медблок. По рукам?»')+' Договориться можно до конца 2-го раунда. Без договора за насос и узел придётся драться.':
      phase>0?'Есть уговор. '+(phase===2?'Узел тоже ваш.':'Узел и насос отойдут «Скату».'):
      phase<0?'Канал закрыт. «Скат» считает вас врагом.':
      'Кто первый снял, тот и унесёт. «Скат» откроет огонь за насос и узел воздуха.'
    if(priority>=0){
      $('scrapTerms').textContent+=' ★ '+salvageParts[priority]+' в особом спросе. Доплата 400 кр. уже в цене.'
      if(!phase&&demand)$('scrapTerms').textContent+=read(F.ROUND)>=race?
        ' «Скат» уже ищет эту деталь.':' Без договора «Скат» пойдёт за ней с '+race+'-го раунда.'
    }
    $('scrapWho').textContent='У трапа '+(crew.length-away.length)+' из '+crew.length+
      (away.length?' · Ждём — '+away.map(pilot).join(', '):'')+(rival?'. «Скат» несёт '+rival+'.':'')
    $('scrapHow').textContent=go?'Неубранные детали останутся здесь. Подтвердите вылет.':
      'Нажмите на деталь в описи, чтобы найти её. Снимите на месте, погрузите у бирюзового трапа (V).'+
      (phase>0?'':' Можно перехватить груз у соседнего оглушённого соперника. После победы над артелью весь лом сразу ваш.')
    $('scrapLeave').hidden=!go
    $('scrapSplit').hidden=!offer
  }
  function project(camera,entry,playback){
    if(!active||panel.hidden)return
    marks.hidden=!!entry
    if(entry)return
    const [w,h]=camera.view,placed=[]
    const top=w<=585?173:w<880?128:143,bottom=h-(w<=585?245:189)
    for(const i of [0,2,3,1,4]){
      const label=labels[i],p=target(i)
      label.hidden=p<0||!!(playback&&i<3&&get(F.SALVAGE_CARRIER,i)>=0)
      if(label.hidden)continue
      const x=game.projectHex(p,F.X,...camera.view),y=game.projectHex(p,F.Y,...camera.view)
      const half=(label.offsetWidth||114)/2+5,u=Math.max(half,Math.min(w-half-(w<=740?37:56),x))
      const avoid=w<=880&&!$('latest').hidden&&u+half>w*.44
      const roof=top+(avoid?45:0)
      const want=Math.max(roof,Math.min(bottom,y-16-Math.min(104,camera.zoom*(i>=3?1.98:1.55))))
      let v
      for(const d of [0,30,-30,60,-60,90,-90]){
        const test=want+d
        if(test<roof||test>bottom||overlapsStep(camera,u,test)||placed.some(p=>Math.abs(p.v-test)<28&&Math.abs(p.u-u)<p.half+half))continue
        v=test;break
      }
      if(v===undefined||(i===4||i===1)&&(Math.abs(x-u)>80||Math.abs(y-v)>180)){label.hidden=true;continue}
      placed.push({u,v,half})
      label.style.left=Math.round(u)+'px'
      label.style.top=Math.round(v)+'px'
      const theta=Math.atan2(y-v,x-u)
      const reach=Math.min((half-5)/Math.abs(Math.cos(theta)),11/Math.abs(Math.sin(theta)))
      label.style.setProperty?.('--bearing',(theta-Math.PI/2)+'rad')
      label.style.setProperty?.('--reach',Math.round(reach+6)+'px')
    }
    return placed
  }
  return {active,refresh,project,preview,ground,hint,follow}
}
