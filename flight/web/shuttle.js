function jobHint(action){
  if(action===F.JOB_PICKUP&&supplyField())return supplyPick()
  if(action===F.JOB_PICKUP&&convoyStage())return convoyBrief(convoyStage()).pick
  if(action===F.JOB_SHIFT_LIFT&&convoyStage())return 'Клеть'
  if(action===F.JOB_PICKUP&&echoField())return echoField()===F.STORY_STAGE_PAPERS&&debtRead(F.DEBT_PROOF)<0?'Сверить':'Взять'
  if(action===F.JOB_CONNECT&&game.readGame(F.JOB,-1,F.JOB_KIND)===F.JOB_RAID)return 'Отключить'
  if(action===F.JOB_CONNECT&&echoField()===F.STORY_STAGE_AIR)return 'В эфир'
  if(action>=F.JOB_STRIP&&action<=F.JOB_DEPART)return ['Снять','Погрузить','К вылету'][action-F.JOB_STRIP]
  if(action>=F.JOB_SHIFT_POWER&&action<=F.JOB_SHIFT_EXIT)return shiftHint(action)
  return action===F.JOB_PICKUP?'Забрать':action===F.JOB_CALL?'Вызвать':action===F.JOB_LIFTOFF?'Взлёт':'Подключение'
}

// The manifest is a live projection of the squad on the field. Opening
// or closing the dialog cannot itself board, lose, or duplicate a unit.
function shuttlePanel(update){
  const job=k=>game.readGame(F.JOB,-1,k)
  const name=i=>crewName(game.readGame(F.PERSON,i,F.PERSON_ID))
  const active=job(F.SHUTTLE_CRATE)>=0
  const panel=$('shuttlePanel'),markers=$('shuttleMarkers'),list=$('shuttleManifest')
  const board=$('crewAboard'),button=$('crateAction')
  $('shuttleGuide').hidden=panel.hidden=markers.hidden=!active
  if(active){
    $('shuttleCallRound').textContent=job(F.JOB_DURATION)-1
    $('shuttleFinalRound').textContent=job(F.JOB_DURATION)
  }
  if(list.open)list.close()
  function issue(action){
    if(active && action!==F.JOB_NONE && job(F.SHUTTLE_ACTION)===action &&
       game.act(F.JOB_ORDER,action,storyRead(F.STORY_STAGE)>0?storyRead(F.STORY_SOURCE):job(F.JOB_ID),0))update()
  }
  $('backToWarehouse').onclick=()=>list.close()
  $('liftOff').onclick=()=>{list.close();issue(F.JOB_LIFTOFF)}
  function refresh(){
    if(!active)return
    panel.hidden=markers.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    if(panel.hidden)return
    const action=job(F.SHUTTLE_ACTION),carrier=job(F.SHUTTLE_CARRIER),called=job(F.SHUTTLE_CALLED)
    const here=job(F.SHUTTLE_READY),limit=job(F.JOB_DURATION),round=read(F.ROUND)
    const inside=job(F.SHUTTLE_INSIDE),present=job(F.SHUTTLE_PRESENT)
    const loaded=carrier>=0&&!!(inside&(1<<carrier)),go=action===F.JOB_LIFTOFF
    const late=!called&&round>=limit
    const phase=here?'Челнок у трапа':called?'Прибытие в раунде '+(called+1):late?'Вызов просрочен':'Вызов до конца '+(limit-1)+'-го'
    const cargo=loaded&&here?'Контейнер на борту':carrier>=0?'Несёт груз · '+name(carrier):
      action===F.JOB_PICKUP?'Заберите груз · '+name(read(F.ACTIVE)):called?'Подберите контейнер':'Встаньте на гекс груза'
    $('crateHint').textContent=cargo
    $('shuttleTime').textContent=phase+' · Взлёт до конца '+limit+'-го'
    panel.classList.toggle('late',round>=limit-(called?0:1))
    let rows='',waiting=0,aboard=0
    for(let i=0;i<read(F.CREW_COUNT);i++){
      const on=!!(inside&(1<<i)),out=!(present&(1<<i))
      if(on)aboard++
      else if(!out)waiting++
      const status=out?(game.readGame(F.UNIT,i,F.EVACUATED)?'Ушёл с поля':'Выбыл'):
        !on?'Вне зоны':here?'На борту':'У трапа'
      rows+='<li class="'+(on?'inside':out?'out':'away')+'"><b>'+name(i)+(i===carrier?' · груз':'')+'</b><span>'+status+'</span></li>'
    }
    const count=aboard+'/'+(aboard+waiting)
    board.textContent=(here?'На борту ':'В зоне ')+count
    board.onclick=()=>list.showModal()
    button.hidden=action===F.JOB_NONE
    button.textContent=go?'К взлёту':action===F.JOB_CALL?'Вызвать челнок':'Забрать'
    button.onclick=go?board.onclick:()=>issue(action)
    $('shuttleTitle').textContent=(here?'На борту · ':'В зоне посадки · ')+count
    $('shuttleCrew').innerHTML=rows
    $('shuttleLoad').textContent='Мембраны для очистки воды · '+(loaded&&here?'1 контейнер на борту':
      loaded?'у трапа':carrier>=0?'вне зоны':'подберите груз на месте')
    $('shuttleReason').textContent=late?'Вызвать челнок уже поздно.':go?'Отряд в сборе. Вылет разрешён до конца '+limit+'-го раунда.':
      waiting?'Верните в бирюзовую зону всех, кто ещё на поле.':carrier<0?'Заберите контейнер.':
      !called?'Вызовите челнок.':!here?phase:'Дождитесь своего хода.'
    $('liftOff').disabled=!go
    const level=key=>read(F.URBAN_KIND)===7?' · '+(41+game.readGame(F.TILE,job(key),F.STOREY)):''
    $('crateLabel').textContent=(carrier<0?'Контейнер':name(carrier)+' · груз')+level(F.SHUTTLE_CRATE)
    $('bayLabel').textContent=(here?'Челнок':called?'Трап · раунд '+(called+1):'Зона посадки')+level(F.SHUTTLE_PAD)
    convoyShuttle({action,carrier,name,loaded,here,level})
    supplyShuttle({action,carrier,name,loaded,here,round})
    echoShuttle({action,carrier,name,loaded,here,round})
  }
  function project(camera,entry,playback){
    if(!active||panel.hidden)return
    markers.hidden=!!entry
    if(entry)return
    $('crateLabel').hidden=!!(playback&&job(F.SHUTTLE_CARRIER)>=0)
    jobMarkers(camera,[[$('crateLabel'),job(F.SHUTTLE_CRATE),1.67],[$('bayLabel'),job(F.SHUTTLE_PAD),2],[$('supplyLabel'),storyRead(F.STORY_SUPPLY_EXTRA),1.6]])
  }
  return {active,refresh,project}
}
