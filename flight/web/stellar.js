// Display names and the travel planner belong to the view. Positions, clock,
// discovery flags and both legs of a transfer always come from the snapshot.
const systemStates=['Внутренняя','Отстраивается','Разорена','Опустошена']
const systemReports=[
  'Фронт сюда не дошёл. Верфи строят корабли, клиники принимают раненых с границы.',
  'После перемирия сюда вернулись строители. Шаттлы снова возят людей в жилые кварталы.',
  'Здесь проходил фронт. Вокруг уцелевших портов выросли посёлки беженцев.',
  'Обстрелы опустошили систему. Среди мёртвых кварталов ещё светятся маяки нескольких причалов.'
]
function portCondition(section,id,operator=true){
  const field=k=>game.readGame(section,id,k)
  const state=field(F.WAR_STATE),damage=field(F.WAR_DAMAGE)
  if(state<0)return ''
  const owner=operator?factions.name(factions.port(field(F.UID))):''
  return (owner?owner+' · ':'')+['Без разрушений','Восстановление','Разорение','Опустошение'][state]+(damage?' · ущерб '+damage+'%':'')
}
function starAtlas(){
  const compass=jobCompass()
  const titles=['Астера','Эридан','Вейра','Немора','Ариадна','Обелиск','Калиста','Сфера',
    'Лихт','Эридия','Каскад','Эол','Сольвейг','Альма','Харон','Алерион',
    'Кора','Веспер','Искра','Мирра','Орфей','Альциона','Гелиос','Нимб']
  const portsOfCall=['Альта','Зенит','Вега','Мира','Кассия','Таласса','Киль','Аврора','Рея',
    'Бриар','Серна','Дюна','Парус','Ковчег','Лавра','Исток','Оберег','Атлас',
    'Фарос','Норд','Илион','Гавань','Лира','Риф','Гранит','Приют','Вита',
    'Эфир','Север','Селена','Родос','Яр','Феникс','Орден','Озеро','Алькор']
  const spectral=['Красная','Оранжевая','Жёлтая','Белая','Голубая']
  const system=(id,k)=>game.readGame(F.SYSTEM,id,k)
  const labelNodes=[]
  const mapCamera=orbitCamera({min:.01,max:5})
  const button=$('atlas'), layer=$('stars'), action=$('transfer')
  let systems=[], here=-1, selected=-1, showing=false, progress=false
  const destination=()=>read(F.DESTINATION)
  const name=id=>systems[id]?.name
  const localName=(star,id)=>portsOfCall[((systems[star]?.seed||0)+id*5)%portsOfCall.length]
  function set(id,text){
    if($(id).textContent!==text)$(id).textContent=text
  }
  function fit(){
    if(!showing||!W)return
    const xs=systems.map(s=>s.x),zs=systems.map(s=>s.z)
    const l=Math.min(...xs),r=Math.max(...xs),a=Math.min(...zs),b=Math.max(...zs)
    mapCamera.resize(W,H)
    mapCamera.home((l+r)/2,(a+b)/2)
    // Leave space below the lowest star for both lines of the label
    // and the fare, influence and supplies of a selected destination.
    const inset=H>=740?32:0
    const scale=Math.min(Math.max(100,W-138)/(r-l),Math.max(90,H-315-2*inset)/(.78*(b-a)))
    mapCamera.scale(scale/mapCamera.zoom)
    mapCamera.pan(0,-4-inset)
  }
  function reset(){
    showing=progress=false
    selected=-1
    here=read(F.SYSTEM_ID)
    const taken=new Set()
    systems=Array.from({length:Math.max(0,read(F.SYSTEMS))},(_,id)=>{
      const seed=system(id,F.VARIANT)
      let index=seed%titles.length
      while(taken.has(index))index=(index+1)%titles.length
      taken.add(index)
      let label=labelNodes[id]
      if(!label){
        label=document.createElement('button')
        label.onclick=()=>select(id)
        layer.append(label)
        labelNodes[id]=label
      }
      const visited=!!system(id,F.VISITED)
      const state=system(id,F.WAR_STATE),damage=system(id,F.WAR_DAMAGE)
      const lead=factions.system(id)
      const operators=[]
      for(let f=0;f<F.FCT_COUNT;f++){
        const count=factions.ports(id,f)
        if(count)operators.push({f,count})
      }
      operators.sort((a,b)=>b.count-a.count||Number(b.f===lead)-Number(a.f===lead))
      const breakdown=operators.map(({f,count})=>factions.short(f)+' '+count).join(' · ')
      const report=systemReports[state]+(damage?' Разрушено '+damage+'% инфраструктуры.':'')+
        ' Ведущая сила — '+factions.name(lead)+'. Порты и станции — '+breakdown+'.'
      const position=id===here?'Вы здесь':visited?'Были здесь':''
      const caption='<small data-war="'+state+'">'+systemStates[state]+
        '<b class="systemOwner">'+factions.short(lead)+'</b></small>'
      label.innerHTML='<i>'+(id+1)+'</i>'+titles[index]+caption+(position?'<em>'+position+'</em>':'')
      label.title=spectral[system(id,F.STAR_TYPE)]+' звезда · '+titles[index]+' · '+report+' '+factions.interest(lead)
      return {id,label,name:titles[index],seed,x:system(id,F.X),z:system(id,F.Z),visited,state,damage,report,caption,breakdown}
    })
    for(const p of ports){
      const tile=k=>game.readGame(F.TILE,p.id,k)
      p.x=tile(F.X);p.z=tile(F.Z);p.r=tile(F.RADIUS);p.station=!!tile(F.STATION)
      names[p.id]=systems.length?localName(here,p.id):portsOfCall[p.id]
      p.label.innerHTML='<i>'+(p.id+1)+'</i>'+names[p.id]
      if(systems.length)p.label.setAttribute('data-war',tile(F.WAR_STATE))
      p.label.hidden=true
    }
    button.hidden=!systems.length
    $('newChart').hidden=!systems.length
    $('newChart').textContent='Новая кампания · Мир '+read(F.WORLD_SEED)
    chart.reset()
    revision=-1
    if(systems.length&&destination()>=0){
      selected=destination()
      progress=showing=true
      fit()
    }
    reflect()
    ground.reset()
  }
  function reflect(){
    layer.hidden=!showing
    $('marks').hidden=showing
    document.body.classList.toggle('atlas',showing)
    document.body.classList.toggle('transit',progress)
    $('transferProgress').hidden=!progress
    action.hidden=!showing||selected<0||progress
    button.disabled=progress
    button.setAttribute('aria-pressed',String(showing))
    $('overview').disabled=progress
    set('atlasText',progress?'В пути':showing?'К кораблю':'Системы')
    set('place',showing?'Звёздная карта':name(here)||'Пояс Астеры')
    button.title=showing?'К кораблю (G)':'Карта звёздных систем (G)'
    if(!systems.length)return
    $('overview').title='Система и маршруты (M)'
    $('overview').setAttribute('aria-label','Вся система и маршруты')
  }
  function toggle(){
    if(!systems.length||progress||tactical||ground.active)return
    if(journey.pending())return note('Завершите бой, чтобы выбрать систему.')
    if(showing)return home()
    drag?.cancel();hover=-1;spin=0
    set('message','')
    // A ship may have disbanded since the last look at this star.
    systems[here].influence=undefined
    selected=-1;showing=true
    journal(false)
    fit();reflect();update()
  }
  function close(){
    if(!showing||progress)return
    showing=false;selected=-1
    journal(false)
    reflect()
  }
  function select(id){
    if(!systems[id]||progress)return
    if(id===here)return home()
    journal(false)
    selected=id
    action.hidden=false
    set('transferText','Лететь')
    update()
  }
  function depart(){
    if(!showing||progress||selected<0||journey.pending())return
    journal(false)
    game.act(F.DIALOGUE,0,0,0)
    if(!game.act(F.TRANSFER,selected,0,0)){
      game.act(F.DIALOGUE,1,0,0)
      return note('Перелёт сейчас недоступен.')
    }
    progress=true
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    last=undefined;steps=0
    journey.pauseChanged()
    reflect();update()
  }
  function sync(){
    if(!systems.length)return
    if(here!==read(F.SYSTEM_ID)){
      reset()
      journey.arrived()
      home()
      note('Прибытие · '+name(here))
    }
    $('newChart').disabled=journey.pending()
    button.disabled=progress||journey.pending()
    compass()
  }
  function status(){
    if(!showing)return
    const focus=systems[selected<0?here:selected]
    if(focus.influence===undefined){
      const mask=factions.presence(focus.id)
      const others=[F.FCT_CHOIR,F.FCT_RAIDERS].filter(f=>mask&(1<<f)).map(factions.name)
      focus.influence='Порты · '+focus.breakdown+(others.length?'   /   В системе · '+others.join(', '):'')
    }
    set('atlasInfluence',focus.influence)
    $('dock').hidden=true
    $('pirateContact').hidden=true
    $('pause').hidden=!progress
    $('training').disabled=true
    if(progress){
      const ticks=read(F.TRANSIT_TICKS),total=read(F.TRANSIT_TOTAL)
      const portion=ticks/total
      $('transferProgress').value=portion
      set('course',name(here)+' → '+name(selected))
      set('status',courseForecast(-1,(ship(F.PAUSED)?'Пауза · ':'')+Math.floor(portion*100)+'% · '))
    }else if(selected<0){
      set('course','Выберите звезду для перелёта')
      set('status','У звезды '+name(here)+'  ·  Посещено '+systems.filter(s=>s.visited).length+' из '+systems.length)
    }else{
      const type=spectral[system(selected,F.STAR_TYPE)]+' звезда'
      const dest=systems[selected]
      set('course',name(here)+' → '+dest.name+' · '+(dest.damage?'Ущерб '+dest.damage+'%':'Без разрушений'))
      set('status',courseForecast(100+selected,type+' · '+system(selected,F.TILES)+' портов · '))
      action.disabled=!read(F.CAN_DEPART)
    }
  }
  function pick(u,v){
    const goal=game.readGame(F.JOB,-1,F.JOB_GOAL)>>16
    for(const star of systems){
      const [x,y]=mapCamera.project(star.x,star.z)
      if(goal===star.id&&Math.abs(u-x)<12&&Math.abs(v-y+36)<15)return star.id
      if(Math.hypot(u-x,v-y)<25)return star.id
    }
    return -1
  }
  function paint(seconds){
    for(const s of systems){
      const [x,y]=mapCamera.project(s.x,s.z)
      s.label.style.left=x+'px'
      s.label.style.top=y+'px'
      s.label.className=s.id===here?'here':s.id===selected?'chosen':''
      s.label.disabled=progress
      if(progress&&s.id===here&&!s.inFlight){
        s.label.innerHTML=s.name+s.caption
        s.inFlight=true
      }
    }
    gpu.paint(game.draw(...mapCamera.view,seconds,-2,selected,0))
  }
  function logTitle(log){
    if(!systems.length)return ''
    const id=log(F.SYSTEM_ID),event=log(F.EVENT)
    if(event===F.DEPARTED_SYSTEM||event===F.REACHED_SYSTEM)return name(id)
    if(log(F.TARGET)>=0&&log(F.TARGET)<portsOfCall.length)return localName(id,log(F.TARGET))
    return ''
  }
  button.onclick=toggle
  action.onclick=depart
  $('newChart').onclick=()=>journey.newGame()
  return {reset,fit,toggle,close,select,depart,sync,status,pick,paint,logTitle,name,localName,
    get report(){return systems[here]?.report||''},
    get active(){return showing},get planning(){return showing&&!progress},
    get flying(){return progress},get enabled(){return !!systems.length}}
}
