function jobHint(action){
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
  if(list.open)list.close()
  function issue(action){
    if(active && action!==F.JOB_NONE && job(F.SHUTTLE_ACTION)===action &&
       game.act(F.JOB_ORDER,action,job(F.JOB_ID),0))update()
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
      loaded?'у трапа':carrier>=0?'вне зоны':'на складе, подберите груз')
    $('shuttleReason').textContent=late?'Вызвать челнок уже поздно.':go?'Отряд в сборе. Вылет разрешён до конца '+limit+'-го раунда.':
      waiting?'Верните в бирюзовую зону всех, кто ещё на поле.':carrier<0?'Заберите контейнер.':
      !called?'Вызовите челнок.':!here?phase:'Дождитесь своего хода.'
    $('liftOff').disabled=!go
    $('crateLabel').textContent=carrier<0?'Контейнер':name(carrier)+' · груз'
    $('bayLabel').textContent=here?'Челнок':called?'Трап · раунд '+(called+1):'Зона посадки'
  }
  function project(camera,entry,playback){
    if(!active||panel.hidden)return
    markers.hidden=!!entry
    if(entry)return
    const [w,h]=camera.view
    const floor=h-(w<=585?244:192),top=w<=585?166:w<=850?119:142
    let x,y
    for(const [label,key] of [[$('crateLabel'),F.SHUTTLE_CRATE],[$('bayLabel'),F.SHUTTLE_PAD]]){
      const p=job(key),cargo=key===F.SHUTTLE_CRATE
      label.hidden=!!(cargo&&playback&&job(F.SHUTTLE_CARRIER)>=0)
      if(label.hidden)continue
      const a=game.projectHex(p,F.X,...camera.view),b=game.projectHex(p,F.Y,...camera.view)
      const u=Math.max(68,Math.min(w-76,a))
      const avoid=w<=850&&!$('latest').hidden&&u+60>w*.44
      const cap=top+(avoid?45:0)
      let v=Math.min(floor,Math.max(cap,b-Math.min(128,camera.zoom*(cargo?1.67:2.00))-15))
      if(!cargo&&Math.abs(u-x)<128&&Math.abs(v-y)<34)v=y+38<=floor?y+38:y-38
      label.style.left=Math.round(u)+'px'
      label.style.top=Math.round(v)+'px'
      label.style.setProperty?.('--bearing',(Math.atan2(b-v,a-u)-Math.PI/2)+'rad')
      x=u;y=v
    }
  }
  return {active,refresh,project}
}
