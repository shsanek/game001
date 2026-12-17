const salvageParts=['Медблок','Насос','Узел воздуха']
const salvageRead=(key,id=-1)=>game.readGame(F.JOB,id,key)
const salvageList=mask=>salvageParts.filter((_,i)=>mask&(1<<i)).join(', ')
function salvageChoice(get){
  const trust=get(F.SALVAGE_RELATION)
  return 'Брошенное судно · '+(trust>0?'«Скат» доверяет вам':trust<0?'«Скат» откроет огонь':'«Скат» уже на борту')
}
function salvageBudget(get){
  return 'Вылет до конца '+get(F.JOB_DURATION)+'-го раунда. Снимите хотя бы одну деталь, погрузите в свой челнок и верните отряд к трапу.'
}
function salvageDescription(get,returning){
  if(returning)return get(F.SALVAGE_HOLD)?
    'Груз опечатан. Продайте детали верфи или установите их бесплатно. При отмене заказа порт заберёт остаток.':
    'Опись закрыта. Заберите плату за работу.'
  const trust=get(F.SALVAGE_RELATION)
  return 'На сухогрузе «Иней» погас свет. Зато в рации трещат чужие резаки. '+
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
    title.textContent=label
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
  labels[F.VICTORY]='Трофеи на борту'
  reasons[F.VICTORY]=salvageList(salvageRead(F.SALVAGE_HOLD))+' · продайте или установите в порту. За работу ещё '+salvageRead(F.JOB_DUE)+' кр.'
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
  $('scrapGuide').hidden=panel.hidden=marks.hidden=!active
  if(list.open)list.close()
  function issue(action){
    if(active&&action&&game.act(F.JOB_ORDER,action,get(F.JOB_ID),0))update()
  }
  $('scrapBack').onclick=()=>list.close()
  radio.onclick=()=>list.showModal()
  $('scrapSplit').onclick=()=>{list.close();issue(F.JOB_SPLIT)}
  $('scrapLeave').onclick=()=>{list.close();issue(F.JOB_DEPART)}
  function refresh(){
    if(!active)return
    panel.hidden=marks.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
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
    let carrying='',loose='',rival=''
    for(const [i,name] of salvageParts.entries()){
      const p=target(i),who=get(F.SALVAGE_CARRIER,i)
      const foreign=who>=12||who===-2
      if(foreign)rival=name.toLowerCase()
      if(who>=0&&!foreign)carrying=pilot(who)+' · '+name.toLowerCase()
      if(p===game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)&&!foreign)loose=name
      const reserved=phase>0&&(i===1||i===2&&phase===1)
      const row=document.createElement('button')
      row.disabled=p<0
      row.innerHTML='<b>'+name+' · '+get(F.SALVAGE_PRICE,i)+' кр.</b><span>'+
        (p===-1?'В нашем челноке':p===-2?'В челноке «Ската»':foreign?'Несёт «Скат»':
          who>=0?'Несёт '+pilot(who):(reserved?'Доля «Ската» · ':'')+'гекс '+(p+1)+' ↗')+'</span>'
      row.onclick=()=>{list.close();focus(p)}
      details.append(row)
      labels[i].textContent=name+(who>=0?' · '+(foreign?'«Скат»':pilot(who)):'')
      labels[i].classList.toggle('reserved',reserved||foreign)
    }
    $('scrapGoal').textContent=action===F.JOB_STRIP?loose+' · можно снять':go?'Отряд у трапа':
      action===F.JOB_STOW?'Груз у трапа':carrying|| (away.length&&ours?'К трапу · '+away.length+' чел.':
      phase<0?'«Скат» против нас':phase===1?'Ваша доля — медблок':phase===2?'Берите медблок и узел':offer?'«Скат» предлагает раздел':'Встаньте на гекс детали')
    $('scrapScore').textContent='Мы '+parts(ours)+' · «Скат» '+parts(theirs)+' · Вылет до '+get(F.JOB_DURATION)+'-го'
    panel.classList.toggle('danger',phase<0||read(F.ROUND)>=get(F.JOB_DURATION)-1)
    radio.textContent=offer?'Раздел':'Опись'
    button.hidden=!action
    button.textContent=jobHint(action)
    button.onclick=go?radio.onclick:()=>issue(action)
    $('scrapTitle').textContent=offer?'На связи «Скат»':go?'Челнок готов':'Опись «Инея»'
    $('scrapTerms').textContent=offer?
      (trusted?'«Знаем вас. Нам насос, вам медблок и узел. По рукам?»':
        '«Насос и узел наши. Вам медблок. По рукам?»')+' Договориться можно до конца 2-го раунда. Без договора за насос и узел придётся драться.':
      phase>0?'Есть уговор. '+(phase===2?'Узел тоже ваш.':'Узел и насос отойдут «Скату».'):
      phase<0?'Канал закрыт. «Скат» считает вас врагом.':
      'Кто первый снял, тот и унесёт. «Скат» откроет огонь за насос и узел воздуха.'
    $('scrapWho').textContent='У трапа '+(crew.length-away.length)+' из '+crew.length+
      (away.length?' · Ждём — '+away.map(pilot).join(', '):'')+(rival?'. «Скат» несёт '+rival+'.':'')
    $('scrapHow').textContent=go?'Неубранные детали останутся здесь. Подтвердите вылет.':
      'Встаньте на гекс детали, снимите её и погрузите у бирюзового трапа. Верните всех до конца '+get(F.JOB_DURATION)+'-го раунда.'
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
      const half=(label.offsetWidth||114)/2+5,u=Math.max(half,Math.min(w-half-37,x))
      const avoid=w<=880&&!$('latest').hidden&&u+half>w*.44
      const roof=top+(avoid?45:0)
      const want=Math.max(roof,Math.min(bottom,y-16-Math.min(104,camera.zoom*(i>=3?1.98:1.55))))
      let v
      for(const d of [0,30,-30,60,-60,90,-90]){
        const test=want+d
        if(test<roof||test>bottom||placed.some(p=>Math.abs(p.v-test)<28&&Math.abs(p.u-u)<p.half+half))continue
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
  return {active,refresh,project}
}
