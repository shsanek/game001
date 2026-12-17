// Amounts are the difference between the two rounded and capped awards.
function trainingHistory(id,report=false){
  const read=key=>game.readGame(F.STUDIES,id,key)
  const extra=read(F.FLIGHT_LAST_XP),left=read(F.FLIGHT_USES)
  if(extra<=0&&left<=0)return ''
  return (extra>0||report?'За подготовку +'+extra+' опыта. ':'')+
    (left>0?'Бонус +'+readProgram(read(F.FLIGHT_READY))+'% · Осталось боёв '+left:'Курс завершён.')
}
function readProgram(id){return game.readGame(F.STUDIES,id,F.FLIGHT_BONUS)}

// Selection lives in crewScreen. All persistent state belongs to the
// permanent PERSON_ID and travels with the member during reordering.
function studyPanel({save,refresh}){
  const info=(id,key)=>game.readGame(F.STUDIES,id,key)
  const programs=['Инструктаж','Практикум','Интенсив']
  const names=['Самоучка','Сборка','Наставник','Калибровка','Инструктор']
  const effects=['Личная учёба','Мастерская','Вся команда','Мастерская','Вся команда']
  const glyphs=[
    'M3 5q5-2 9 2 4-4 9-2v14q-5-2-9 2-4-4-9-2ZM12 7v14M6 9l3 1m-3 3 3 1m6-4 3-1m-3 5 3-1',
    'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5m-9 5v10M8 5l8 5v4',
    'M12 2l4 4-4 4-4-4ZM6 20v-3a6 6 0 0 1 12 0v3M5 8l2 2-2 2-2-2Zm14 0 2 2-2 2-2-2ZM2 19v-2l2-2m16 0 2 2v2',
    'M12 2v5m0 10v5M2 12h5m10 0h5M8 4 4 8m12 12 4-4m0-8-4-4M4 16l4 4m4-11 3 3-3 3-3-3Z',
    'M12 1l4 4-4 4-4-4ZM2 11l4-3 6 5 6-5 4 3-10 7Zm3 6 7 5 7-5M2 11v5m20-5v5'
  ]
  const apply=$('studyApply'),buttons=[],firstSkill=programs.length
  const get=key=>info(person,key)
  const uses=n=>n+(n===1?' бой':n<5?' боя':' боёв')
  const glyph=i=>'<svg class="studyGlyph" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[i]+'"/></svg>'
  let person=-1,world=-1,selected=0,busy=false
  function badge(id){
    const ready=info(id,F.FLIGHT_READY)
    const course=info(id,F.FLIGHT_ACTIVE),skill=info(id,F.STUDY_ACTIVE)
    if(ready>=0){
      const label='+'+readProgram(ready)+'%'
      return {label,title:label+' опыта · '+uses(info(id,F.FLIGHT_USES))}
    }
    const name=course>=0?programs[course]:names[skill]
    return name?{label:'▶',title:'Занятие · '+name}:null
  }
  function inspect(){
    const active=get(F.FLIGHT_ACTIVE),skill=get(F.STUDY_ACTIVE),ready=get(F.FLIGHT_READY)
    const running=active>=0?active:skill>=0?firstSkill+skill:-1
    const known=get(F.STUDY_KNOWN),available=get(F.STUDY_AVAILABLE)
    const courses=programs.concat(names).map((name,index)=>{
      const flight=index<firstSkill,i=flight?index:index-firstSkill
      const work=get((flight?F.FLIGHT_WORK_0:F.STUDY_WORK_0)+i)
      const left=get((flight?F.FLIGHT_LEFT_0:F.STUDY_LEFT_0)+i)
      const ticks=info(i,flight?F.FLIGHT_TICKS:F.STUDY_TICKS)
      const bonus=info(i,flight?F.FLIGHT_BONUS:F.STUDY_BONUS)
      const done=flight?ready===i:!!(known&1<<i)
      const open=flight?ready<0:!!(available&1<<i)
      const assigned=running===index
      const percent=done?100:Math.floor(100*work/ticks)
      const state=done?(flight?'Действует':'Изучено'):assigned?'Назначено':!open?'Закрыто':work?'На паузе':'Доступно'
      const effect=flight?'+'+bonus+'% опыта':effects[i]+' +'+bonus+'%'
      const term=flight?uses(done?get(F.FLIGHT_USES):info(i,F.FLIGHT_BATTLES)):''
      return {name,flight,i,work,left,done,open,assigned,percent,state,effect,bonus,term}
    })
    return {running,ready,courses}
  }
  function select(index){
    selected=index
    update()
  }
  function navigate(e,index){
    const next={
      ArrowLeft:Math.max(index-1,0),ArrowRight:Math.min(index+1,buttons.length-1),
      ArrowDown:index<firstSkill?firstSkill+index*2:index,
      ArrowUp:index>=firstSkill?Math.floor((index-firstSkill)/2):index
    }[e.code]
    if(next===undefined)return
    e.preventDefault()
    select(next)
    buttons[next].focus()
  }
  programs.concat(names).forEach((_,index)=>{
    const node=document.createElement('button')
    node.onclick=()=>select(index)
    node.onkeydown=e=>navigate(e,index)
    buttons.push(node)
    $(index<firstSkill?'studyPrograms':'studyTree').append(node)
  })
  function update(){
    const {running,ready,courses}=inspect()
    courses.forEach(({name,i,flight,done,assigned,open,percent,state,effect,term,left,bonus},index)=>{
      const node=buttons[index],time=flight&&done?'Осталось · '+term:flight?term+' · '+flightTime(left):flightTime(left)
      node.className=done?'learned':assigned?'learning':open?'available':'locked'
      node.setAttribute('aria-label',node.title=[name,effect,state,done&&!flight?'':time].filter(Boolean).join(' · '))
      node.setAttribute('aria-pressed',String(index===selected))
      node.tabIndex=index===selected?0:-1
      const seal=done?'✓':assigned?'▶':open?'':perkSeal
      const display=flight?'<b>'+effect+'</b><span>'+term+'</span><small>'+name+' · '+(done?'Готово':flightTime(left))+'</small>':
        glyph(i)+'<b>'+name+'</b><span>'+effects[i]+'<strong> +'+bonus+'%</strong></span>'
      node.innerHTML=display+(seal?'<i>'+seal+'</i>':'')+
        '<span class="studyFill" style="width:'+percent+'%"></span>'
    })
    const {name,i,flight,work,open,done,assigned,percent,state,left,bonus,term}=courses[selected]
    const swap=running>=0&&!assigned&&open
    const contact=game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
    const team=get(F.STUDY_GROUP),craft=get(F.STUDY_CRAFT)
    $('studyStatus').textContent=ready>=0?'Действует +'+courses[ready].bonus+'% · '+courses[ready].term:
      running>=0?courses[running].name+' · '+courses[running].percent+'%':'Занятия идут только в полёте'
    $('studyEffects').innerHTML='Темп учёбы <b>'+get(F.STUDY_RATE)+'%</b>'+
      (team?' · Всем <b>+'+team+'%</b>':'')+(craft?' · Мастерская <b>+'+craft+'%</b>':'')
    const craftSkill=i===F.STUDY_ASSEMBLY||i===F.STUDY_PRECISION
    const description=flight?'+'+bonus+'% опыта на '+term+'. В резерве и без прибавки опыта бонус сохраняется.':
      i===F.STUDY_METHOD?'Личные занятия в полёте ускоряются на '+bonus+'%, включая подготовку к боям.':
      (craftSkill?'Мастерская работает':'Вся команда учится')+' быстрее на '+bonus+'%. Действует лучший бонус в команде.'
    $('studyTitle').textContent=name+' · '+state
    $('studyEffect').textContent=description
    $('studyMeter').hidden=!open
    $('studyBar').style.width=percent+'%'
    const warning=swap?' · Прогресс «'+courses[running].name+'» сохранится.':''
    $('studyProgress').textContent=done?flight?'Осталось боёв · '+get(F.FLIGHT_USES):'Изучено · 100%':
      !open?flight?'Уже действует «'+courses[ready].name+'». Бонусы не складываются.':
      'Сначала «'+names[info(i,F.STUDY_NEEDS)]+'» · '+flightTime(left)+' полёта':
      percent+'% · ещё '+flightTime(left)+' полёта'+warning
    apply.disabled=busy||contact||!open
    apply.textContent=contact?'Перехват':done?state:!open?'Закрыто':assigned?'Приостановить':
      swap?'Сменить занятие':work?'Продолжить':'Начать'
    apply.title=contact?'Занятия нельзя менять при перехвате':apply.textContent+' · '+name
  }
  apply.onclick=()=>{
    if(apply.disabled)return
    const {i,flight,assigned}=inspect().courses[selected]
    if(!game.act(flight?F.TRAIN_FLIGHT:F.STUDY,person,assigned?-1:i,0))return
    save()
    refresh()
  }
  function render(id,blocked){
    const same=person===id&&world===read(F.WORLD_SEED)
    world=read(F.WORLD_SEED)
    person=id
    busy=blocked
    if(!same){
      const {courses,running,ready}=inspect()
      const partial=courses.findIndex(course=>course.open&&course.work)
      selected=running>=0?running:ready>=0?ready:partial>=0?partial:0
    }
    update()
  }
  return {render,badge,focus:()=>buttons[selected].focus()}
}
