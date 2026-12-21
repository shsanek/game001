function shiftDescription(get,returning){
  if(returning)return 'Мастер Янка просит взять его на борт. «Я два года чинил эти подъёмники. Хочу снова летать». '+
    'Техник II уровня, оклад '+get(F.SHIFT_WAGE)+' кр. в день. Если он вернётся с рабочими, цех снова выпустит запчасти. '+
    'В этом порту будет по 9 партий ремкомплектов в день со скидкой 25%. Оплату получите в любом случае.'
  return '«Здесь Янка, мастер ремонтного цеха. Пираты обесточили подъёмник. Мы заперты внизу». '+
    'Доберитесь до рабочих, подайте ток из шахты и запустите подъёмник с галереи. '+
    'Рабочие покажут путь к запасному выходу. Пиратов можно обойти.'
}
function shiftHint(action){
  return action===F.JOB_SHIFT_POWER?'Подать ток':action===F.JOB_SHIFT_LIFT?'Поднять смену':'Вывести смену'
}
function shiftPanel(update,locate){
  const job=k=>game.readGame(F.JOB,-1,k)
  const active=job(F.SHIFT_STAGE)>=0
  const panel=$('shiftPanel'),pin=$('shiftPin'),go=$('shiftLocate'),button=$('shiftAction')
  $('shiftGuide').hidden=panel.hidden=pin.hidden=!active
  let target=-1,upper=false
  function refresh(){
    if(!active)return
    panel.hidden=pin.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    if(panel.hidden)return
    const action=job(F.SHIFT_ACTION),stage=job(F.SHIFT_STAGE),workers=job(F.SHIFT_WORKERS)
    const exit=job(F.SHIFT_EXIT),first=job(F.SHIFT_UPPER)
    const actor=game.readGame(F.TILE,workers,F.OCCUPANT)
    const escort=actor>=0&&actor<read(F.BATTLE_LIMIT)
    const end=workers===exit
    upper=stage>=1
    target=!stage?workers:stage===1?first:end||escort?exit:workers
    const brief=!stage?'Шахта · к рабочим':stage===1?'Галерея · к пульту':end?'Смена у выхода':
      !escort?'Вернитесь за сменой':'Ведёт '+crewName(game.readGame(F.PERSON,actor,F.PERSON_ID))+' · до выхода '+(read(F.TILES)-workers)
    const mine=convoyStage()===F.STORY_STAGE_MINE
    const n=mine?storyRead(F.STORY_RESCUE_LOAD):0
    $('shiftStatus').textContent=mine?brief+' · '+n+'/6':brief
    if(mine){
      const r=read(F.ROUND)
      const fan=n+(r>6)+(r>9)+(r>12)===6
      $('shiftStatus').textContent+=!stage?' · Нет тока':fan?' · Тяга есть':' · Нет тяги'
    }
    go.textContent=!stage?'Нижний пульт':stage===1?'Верхний пульт':escort||end?'К выходу':'Найти смену'
    go.title='Показать цель на поле · гекс '+(target+1)
    go.disabled=!!read(F.AUTOMATIC)
    pin.textContent=!stage?'Рабочие':stage===1?'Подъёмник':target===exit?'Выход':'Смена'
    if(mine&&stage<2)pin.textContent=stage?'Клеть':'Привод'
    go.hidden=action!==F.JOB_NONE
    button.hidden=!go.hidden
    if(!button.hidden)button.textContent=mine&&stage===1?'Пустить клеть':shiftHint(action)
    go.onclick=()=>locate(target,upper)
    button.onclick=()=>{
      if(action!==F.JOB_NONE&&job(F.SHIFT_ACTION)===action&&
         game.act(F.JOB_ORDER,action,storyRead(F.STORY_STAGE)>0?storyRead(F.STORY_SOURCE):job(F.JOB_ID),0))update()
    }
  }
  function project(camera,busy){
    if(!active)return
    pin.hidden=panel.hidden||!!busy||target<0||(!upper&&!!read(F.CAMERA_FLOOR))||
      (target>=job(F.SHIFT_UPPER)&&!read(F.CAMERA_FLOOR))
    if(pin.hidden)return
    const [w,h]=camera.view
    const x=game.projectHex(target,F.X,...camera.view),y=game.projectHex(target,F.Y,...camera.view)
    const left=Math.round(Math.max(63,Math.min(w-63,x)))
    const cap=left<255?(w<=585?236:193):w<=585?154:108
    const top=Math.round(Math.min(h-(w<=585?238:185),Math.max(cap,y-1.42*camera.zoom-23)))
    pin.style.left=left+'px'
    pin.style.top=top+'px'
    pin.style.setProperty('--bearing',Math.atan2(left-x,y-top)+'rad')
  }
  return {active,project,refresh}
}
