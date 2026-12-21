// Only the contracted coordinates are known beyond sight. The markers
// never ask for occupants, doors, route previews or any other hidden cells.
// Keep all arrows outside their labels, even if a distant objective and
// both reinforcement gates are projected into the same corner.
function jobMarkers(camera,markers){
  const [w,h]=camera.view,placed=[]
  const floors=read(F.CAMERA_FLOOR)>=0
  const top=floors&&w<=720?(w<=585?244:192):w<=585?174:w<=850?119:143
  const bottom=Math.max(top,h-(w<=585?244:192))
  const avoid=!floors&&w<=850&&!$('latest').hidden
  // Measure before writing positions to avoid layout between markers.
  const visible=markers.filter(([label])=>!label.hidden).map(([label,p,scale])=>
    [label,p,scale,(label.offsetWidth||114)/2])
  for(const [label,p,scale,half] of visible){
    const x=game.projectHex(p,F.X,...camera.view),y=game.projectHex(p,F.Y,...camera.view)
    const u=Math.min(w-half-49,Math.max(half+12,x))
    const ceiling=Math.min(bottom,top+(avoid&&u+half>w*.44?45:0))
    const want=Math.min(bottom,Math.max(ceiling,y-Math.min(145,camera.zoom*scale)-15))
    const free=v=>v>=ceiling&&v<=bottom&&placed.every(other=>
      Math.abs(u-other.u)>half+other.half+15||Math.abs(v-other.v)>=34)
    const v=[0,34,-34,68,-68,102,-102].map(d=>want+d).find(free)??want
    placed.push({u,v,half})
    label.style.left=Math.round(u)+'px'
    label.style.top=Math.round(v)+'px'
    const angle=Math.atan2(y-v,x-u)
    const edge=Math.min(half/Math.abs(Math.cos(angle)),11/Math.abs(Math.sin(angle)))
    label.style.setProperty?.('--bearing',(angle-Math.PI/2)+'rad')
    label.style.setProperty?.('--reach',(edge+5)+'px')
  }
}
function downloadPanel(update){
  const job=k=>game.readGame(F.JOB,-1,k)
  const target=job(F.DATA_CELL),active=target>=0
  const panel=$('transferPanel'),markers=$('transferMarkers'),button=$('plugIn')
  const labels=[$('transferTarget'),$('transferGateA'),$('transferGateB')]
  const posts=active?[target,job(F.DATA_GATE_A),job(F.DATA_GATE_B)]:[]
  const raid=active&&job(F.JOB_KIND)===F.JOB_RAID
  $('transferGuide').hidden=!active||raid
  $('raidGuide').hidden=!raid
  panel.setAttribute('aria-label',raid?'Налёт на базу':'Выгрузка данных')
  panel.hidden=markers.hidden=!active
  const order=storyRead(F.STORY_STAGE)>0?storyRead(F.STORY_SOURCE):job(F.JOB_ID)
  button.onclick=()=>{
    if(active&&game.act(F.JOB_ORDER,F.JOB_CONNECT,order,0))update()
  }
  function refresh(){
    if(!active)return
    panel.hidden=markers.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    if(panel.hidden)return
    const linked=job(F.DATA_CONNECTED),holder=job(F.DATA_HOLDER)
    const total=job(F.JOB_DURATION),done=job(F.DATA_PROGRESS),left=total-done
    const wave=job(F.DATA_WAVE),waves=job(F.JOB_WAVES),next=job(F.DATA_NEXT_GATE),eta=job(F.DATA_ETA)
    const gate=next===posts[1]?'А':'Б'
    const both=job(F.JOB_SIZE)>waves&&next===posts[1]&&job(F.DATA_ENTRANTS)%2===0
    const open=holder<0
    const canLink=!linked&&!open&&read(F.ACTIVE)===holder&&!read(F.AUTOMATIC)
    button.hidden=!canLink
    panel.classList.toggle('lost',!!linked&&open)
    $('transferGoal').textContent=open?(linked?'Пауза · верните точку':'Займите терминал'):
      'Терминал · '+crewName(game.readGame(F.PERSON,holder,F.PERSON_ID))
    const incoming=both?'А и Б':gate
    $('transferWaves').textContent=(!linked?'Охрана · '+waves+' волны':'Волна '+wave+' из '+waves)+
      (next<0?' · все вошли':' · '+(eta>0?incoming+' через '+eta+' р.':(linked?'задержка ':'вход ')+incoming))
    $('transferPercent').textContent=Math.floor(100*done/total)+'%'
    $('transferLeft').textContent='ещё '+left+(left===1?' раунд':left<5?' раунда':' раундов')
    $('transferFill').style.width=100*done/total+'%'
    labels[0].textContent=linked?(open?'Вернитесь':'Копирование'):open?'Терминал':canLink?'Точка занята':'Ждите своего хода'
    const air=echoField()===F.STORY_STAGE_AIR
    button.textContent=air?'В эфир':'Подключить'
    if(raid){
      button.textContent='Отключить'
      $('transferGoal').textContent=open?(linked?'Пауза · верните узел':'Займите узел связи'):
        'Узел · '+crewName(game.readGame(F.PERSON,holder,F.PERSON_ID))
      labels[0].textContent=linked?(open?'Вернитесь':'Отключение'):'Узел связи'
      if(!linked)$('transferWaves').textContent='Резерв по тревоге · '+incoming
    }
    if(air){
      $('transferGoal').textContent=open?(linked?'Эфир прерван · верните точку':'Займите передатчик'):
        'Передатчик · '+crewName(game.readGame(F.PERSON,holder,F.PERSON_ID))
      labels[0].textContent=linked?(open?'Вернитесь':'В эфире'):'Передатчик'
    }
    if(read(F.URBAN_KIND)===7)labels[0].textContent+=' · 43'
    for(let i=1;i<3;i++){
      labels[i].hidden=next<0||raid&&job(F.JOB_SIZE)===2&&i===1
      labels[i].classList.toggle('imminent',both||posts[i]===next)
    }
  }
  function project(camera,entry){
    if(!active||panel.hidden)return
    markers.hidden=!!entry
    if(entry)return
    jobMarkers(camera,posts.map((post,i)=>[labels[i],post,i?1.32:1.55]))
  }
  return {active,raid,refresh,project}
}
