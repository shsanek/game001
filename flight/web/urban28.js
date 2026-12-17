// The same district names and control points appear in training, the
// signed posting, the tactical chart and the return receipt.
const urbanTasks=[
  'Освободить диспетчерскую','Найти список эвакуированных','Вернуть питание доку','Открыть подачу воды',
  'Запустить насос','Остановить кран','Восстановить сигнал Ирт','Запустить лифты'
]
const urbanAreas=[
  ['Деловой центр','Диспетчерская','Пираты заняли диспетчерскую. Пассажирские шаттлы заперты на посадочных площадках.','Диспетчеры дали разрешение на вылет.'],
  ['Военные руины','Лазарет','С войны с Ирт у лазарета лежит разбитый медмодуль. Найдите список эвакуированных.','Семьи получили списки эвакуированных.'],
  ['Заброшенный квартал','Подстанция','При эвакуации колонии отключили док. Верните питание стыковочным захватам.','Док снова принимает шаттлы.'],
  ['Трущобы','Водоразбор','Жители залатали бак, но пираты заняли двор. Откройте подачу воды.','Вода пошла во дворы.'],
  ['Окраина','Насосная','Пираты перекрыли канал. Запустите насос, пока не погибли всходы.','Канал снова работает.'],
  ['Стройка','Пульт крана','Кран без остановки подаёт панели. Пираты не подпускают бригаду к пульту.','Бригада вернула кран под свой контроль.'],
  ['Район Ирт','Резонатор','Пираты заглушили старый ретранслятор Ирт. Верните сигнал, чтобы диспетчер увидел посадочные маяки.','Сигнал вернулся.'],
  ['Небоскрёб','Верхний пульт','Лифты встали между этажами. От шлюза на 41-м поднимитесь по жёлтым лестницам к пульту на 43-м.','Лифты снова в движении.']
]
// Practice always offers every installed map.
function urbanChoices(){
  return urbanAreas.map((_,i)=>i).filter(i=>game.readGame(F.GAME,i,F.URBAN_AVAILABLE)===1)
}
function urbanPanel(locate,active){
  const button=$('urbanFocus'),pin=$('urbanPin')
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  button.onclick=()=>locate(read(F.URBAN_GOAL))
  function refresh(){
    const area=read(F.URBAN_KIND),target=read(F.URBAN_GOAL)
    $('urbanGuide').hidden=!active
    button.hidden=pin.hidden=!active||!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    if(button.hidden)return
    const owner=tile(target,F.OCCUPANT)
    const held=owner>=0&&owner<read(F.BATTLE_LIMIT)&&game.readGame(F.UNIT,owner,F.MORALE)!==F.FLEEING
    button.disabled=!!read(F.AUTOMATIC)
    $('urbanPoint').textContent=urbanAreas[area][1]+(area===7?' · 43':'')
    $('urbanOrder').textContent=held?'Держитесь до конца раунда':'Удержите пульт к концу раунда'
    button.title='Показать цель · гекс '+(target+1)
    pin.textContent=held?'Под контролем':tile(target,F.STOREY)?'Пульт наверху':'Пульт'
  }
  function project(camera,busy){
    if(button.hidden)return
    pin.hidden=!!busy||read(F.URBAN_KIND)===7&&read(F.CAMERA_FLOOR)!==2
    if(pin.hidden)return
    const [w,h]=camera.view,target=read(F.URBAN_GOAL)
    const x=game.projectHex(target,F.X,...camera.view),y=game.projectHex(target,F.Y,...camera.view)
    const u=Math.min(w-76,Math.max(76,x))
    const v=Math.min(h-(w<=585?244:192),Math.max(w<=585?185:153,y-1.42*camera.zoom-21))
    pin.style.left=Math.round(u)+'px'
    pin.style.top=Math.round(v)+'px'
    pin.style.setProperty?.('--bearing',Math.atan2(u-x,y-v)+'rad')
  }
  return {refresh,project}
}
