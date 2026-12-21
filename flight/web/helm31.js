// Only the selected instrument, the camera and transient notices belong to
// the display. Ship state and the order queue are read back from Wasm.
function navalHUD(scene){
  const n=(key,g=0,ship=0)=>game.readNaval(ship,g,key)
  const p=(key,id=0,ship=0)=>game.readPower(ship,id,key)
  const hulls=['Веспер','Стриж','Аргос','Игла','Мантия']
  const target=()=>n(F.NAV_SELECTED)
  const opponents=()=>n(F.NAV_OPPONENTS)
  const enemyName=id=>(opponents()>1&&id?id+' · ':'')+hulls[n(F.NAV_HULL,0,id)]
  const contacts=()=>Array.from({length:opponents()},(_,i)=>i+1)
  const groups=[F.NAV_LEFT,F.NAV_BOW,F.NAV_STERN,F.NAV_RIGHT]
  const names=['Нос','Правый борт','Корма','Левый борт']
  const short=['Нос','Правый','Корма','Левый']
  const systems=['Маршевый привод','Реактор','Батарея','Конденсатор','Щиты','Маскировка',...names,'Маневровые двигатели']
  const jets=F.PW_MANEUVER
  const feeds=[F.PW_DRIVE,F.PW_CAPACITOR,F.PW_SHIELD]
  const labels=['Ход','Оружие','Щиты']
  const reactor=F.PW_REACTOR
  const cap=F.PW_CAPACITOR,cell=F.PW_BATTERY,veil=F.PW_CLOAK
  const deck=$('nhDeck'),sheet=$('nhSheet'),pause=$('navalPause')
  const reasons=['Готово','Неверный приказ','Узел разрушен','Мало заряда','Превышен пик','Перезарядка',
    'Остывание','Уже включено','Сильный износ','Цель близко','Мало мощности','Выдал залп','Попадание','Перегрев',
    'Конденсатор разрушен','Корабль потерян']
  const denied=['Готово','Неверный приказ','Бой завершён','Вне дуги','Далеко','Цель скрыта','В очереди','Нет заказа']
  const why=code=>code>F.NAV_POWER?reasons[code-F.NAV_POWER]:denied[code]
  const round=Math.round
  const deg=x=>round(x*180/Math.PI)
  const fixed=x=>x.toFixed(1).replace('.',',')
  const val=x=>fixed(x).replace(/,0$/,'')
  const seconds=x=>val(Math.ceil(x*10-1e-8)/10)+' с'
  const percent=x=>Math.round(x*100)+'%'
  const attr=(el,key,value)=>{
    if(el.getAttribute(key)!==String(value))el.setAttribute(key,String(value))
  }
  const live=()=>n(F.NAV_RESULT)===F.NAV_LIVE
  const set=(id,value)=>{
    const el=$(id)
    if(el.textContent!==value)el.textContent=value
  }
  const pressed=(id,on)=>{
    const el=$(id)
    if(el.getAttribute('aria-pressed')!==String(on))el.setAttribute('aria-pressed',String(on))
  }
  const bind=(id,fn)=>$(id).onclick=fn
  let selected,notice,expires,wasHidden,prevFails,save
  function notify(message,error=false){
    notice=message
    expires=performance.now()+3000
    const id=sheet.open?'nhAlert':'nhSignal'
    $(id).classList.toggle('nhWarning',error)
    set(id,notice)
  }
  function send(command,a=0,b=0){
    if(!live())return false
    // Releasing a key or entering pause must not discard an alert.
    if(command!==F.NAV_RUDDER)notice=''
    if(scene.order(command,a,b))return true
    const code=n(F.NAV_LAST)
    let detail=why(code)
    if(code===F.NAV_POWER+F.PW_PEAK)detail+=n(F.NAV_RESERVED)?' · часть мощности занята залпом':' · дождитесь конца импульса'
    if(code===F.NAV_POWER+F.PW_SPENT)detail+=' конденсатора'
    if(code===F.NAV_POWER+F.PW_OVERLOAD)detail+=p(F.PW_PRIORITY)===veil?' · слабая сеть':' · включите приоритет маскировки'
    if(code===F.NAV_POWER+F.PW_LOADING)detail+=' · '+seconds(p(F.PW_RELOAD,a))
    notify(detail,true)
    return false
  }
  function select(g){
    selected=g
    scene.guides(g)
  }
  function fire(){
    const cancel=n(F.NAV_PENDING,selected)
    if(send(cancel?F.NAV_CANCEL:F.NAV_FIRE,selected)&&cancel)notify('Залп отменён')
  }
  function autoFire(){
    if(send(F.NAV_AUTOFIRE,+!n(F.NAV_AUTO_ENABLED)))guns(p(F.PW_SALVO_TIME,selected))
  }
  function arm(g){
    const enable=!n(F.NAV_ARMED,g),cancel=!enable&&n(F.NAV_PENDING,g)
    if(!send(F.NAV_ARM,g,+enable))return
    guns(p(F.PW_SALVO_TIME,selected))
    if(cancel)notify(names[g]+' · залп отменён')
    else if(enable&&!n(F.NAV_AUTO_ENABLED))notify('Батарея выбрана. Для возобновления огня нажмите Z')
  }
  function throttle(a){send(F.NAV_THROTTLE,Math.max(-.3,Math.min(1,round(a*100)/100)))}
  // Track physical keys independently. Releasing A must not cancel a held
  // left arrow, and releasing one of two opposite keys resumes the other.
  const held=new Set()
  function steer(){
    const left=held.has('KeyA')||held.has('ArrowLeft')
    const right=held.has('KeyD')||held.has('ArrowRight')
    const direction=Number(right)-Number(left)
    if(live()&&n(F.NAV_RUDDER_SET)!==direction)send(F.NAV_RUDDER,direction)
  }
  function release(e){if(held.delete(e.code))steer()}
  function center(){
    held.clear()
    steer()
  }
  function visibility(){if(document.hidden)center()}
  const editing=el=>el?.isContentEditable||el?.matches?.('textarea,select,input:not([type=range])')
  function focus(e){if(editing(e.target)&&held.size)center()}
  const confirm=$('nhConfirm')
  function request(dock){
    if(!live()||confirm.open)return
    if(!n(dock?F.NAV_CAN_DOCK:F.NAV_CAN_LEAVE)){
      notify(dock?'Стыковка · подойдите ближе и снизьте разность скоростей до '+navalSpeed(n(F.NAV_DOCK_SPEED)):
        'Держитесь не ближе '+navalDistance(n(F.NAV_ESCAPE_RANGE))+' в течение '+n(F.NAV_ESCAPE_NEED)+' с',true)
      return
    }
    notice=''
    if(!n(F.NAV_PAUSED))pause.click()
    else center()
    const goal=scene.encounter?engagement(F.EN_OBJECTIVE):0
    const defend=scene.encounter&&defendingDeck()&&!(goal===2&&storyRead(F.STORY_STAGE)===F.STORY_STAGE_FILTERS)
    set('nhQuestion',dock?'Подтвердить стыковку?':'Завершить бой?')
    let text=dock?'Скорости согласованы. ':'Дистанция удержана. '
    if(opponents()>1)text+=dock?'Цель '+enemyName(target())+'. Стыковка завершит учения для всех.':
      'Вы оторвались от всех преследователей. Учения завершатся.'
    else if(!scene.encounter)text+='Учения завершатся.'
    else if(dock)text+=defend?'Противник войдёт на нашу палубу. Сразу начнётся оборона корабля.':
      'Отряд высадится на вражескую палубу. Сразу начнётся открытый бой.'
    else text+=goal===1?'Маяк будет потерян, заказ сорван.':
        goal===2?'Фильтры конвоя будут потеряны.':'Вы вернётесь на карту без трофея.'
    if(scene.encounter)text+=' Повреждения сохранятся.'
    if(n(F.NAV_RESERVED))text+=' Отложенные залпы отменятся.'
    set('nhTerms',text)
    set('nhAccept',dock?(defend?'К обороне':'Стыковаться'):'Завершить бой')
    $('nhAccept').onclick=()=>{
      confirm.close()
      if(!send(dock?F.NAV_DOCK:F.NAV_LEAVE))notify('Условия изменились',true)
      scene.draw()
    }
    confirm.showModal()
  }
  bind('nhStay',()=>confirm.close())
  bind('nhAction',()=>request(!n(F.NAV_ESCAPE_TIME)))
  function cloak(){send(F.NAV_CLOAK,+!p(F.PW_HIDDEN))}
  bind('nhEqualize',()=>{
    if(send(F.NAV_EQUALIZE))shields()
  })
  bind('nhSave',()=>{
    if(save&&live()&&n(F.NAV_PAUSED))notify(save())
  })
  bind('nhFire',fire)
  bind('nhAuto',autoFire)
  bind('nhCloak',cloak)
  bind('nhRefill',()=>{
    const active=p(F.PW_CHARGING)
    if(!active&&$('nhRefill').getAttribute('aria-disabled')==='true'){
      notify(p(F.PW_CAPACITY,cap)?'Конденсатор заряжен':'Конденсатор разрушен')
      return
    }
    if(send(F.NAV_CHARGE,+!active)&&active)notify('Конденсатор · обычная подача')
  })
  bind('nhFirst5',()=>send(F.NAV_DISTRIBUTE,veil,+(p(F.PW_PRIORITY)!==veil)))
  bind('nhBack',()=>throttle(-.3))
  bind('nhAhead',()=>throttle(1))
  bind('nhStop',()=>throttle(0))
  bind('nhCoast',()=>send(F.NAV_COAST))
  $('nhSpeed').oninput=e=>throttle(+e.target.value/100)
  bind('nhCompass',scene.home)
  bind('nhEnemy',scene.target)
  function help(){
    if(!live())return
    if(!n(F.NAV_PAUSED))pause.click()
    else center()
    notice=''
    set('nhAlert','')
    sheet.showModal()
    $('nhDetails').scrollTop=0
    paint()
  }
  bind('nhHelp',help)
  bind('nhOwn',help)
  bind('nhDismiss',()=>sheet.close())
  sheet.onclose=()=>{if(!sheet.open)notice=''}
  sheet.oncancel=e=>{e.preventDefault();sheet.close()}
  sheet.onclick=e=>{
    if(e.target!==sheet)return
    const b=sheet.getBoundingClientRect()
    if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close()
  }
  const restart=()=>{
    if(scene.encounter)return
    if(sheet.open)sheet.close()
    scene.start(31,+$('nhVessel').value,+$('nhRival').value,+$('nhCount').value,+$('nhRival2').value,+$('nhRival3').value)
  }
  const configure=amount=>scene.start(scene.seed,n(F.NAV_HULL),n(F.NAV_HULL,0,1),amount,
    opponents()>1?n(F.NAV_HULL,0,2):F.NAV_NEEDLE,opponents()>2?n(F.NAV_HULL,0,3):F.NAV_VESPER)
  bind('nhAgain',()=>configure(opponents()))
  $('nhCount').onchange=()=>{
    for(let i=2;i<=3;i++)$('nhRival'+i).disabled=+$('nhCount').value<i
  }
  for(const id of [1,2,3]){
    bind('nhSize'+id,()=>{if(id!==opponents())configure(id)})
    const row=document.createElement('button')
    row.id='nhTarget'+id
    row.innerHTML='<i>↑</i><b></b><span></span><small></small>'
    row.onclick=()=>scene.choose(id)
    $('nhRoster').append(row)
  }
  $('nhOthers').innerHTML=[1,2,3].map(id=>'<path id="nhDir'+id+'" d="M-5 -44H5L0 -37Z"/>').join('')
  bind('nhReturn',scene.close)
  bind('nhRestart',restart)
  for(const id of ['nhVessel','nhRival','nhRival2','nhRival3'])hulls.forEach((name,i)=>$(id).add(new Option(name,i)))
  const boostButton=i=>'<span id="nhHealth'+i+'" class="nhHealth"></span>'+
    '<button id="nhBoost'+i+'" class="nhBoost"><svg viewBox="0 0 12 16" aria-hidden="true">'+
    '<path fill="currentColor" d="M5 0h6L7 6h5L3 16l2-7H0z"/></svg><span id="nhBoostPrice'+i+'"></span></button>'
  $('nhGroups').innerHTML=groups.map((g,i)=>
    '<div><button id="nhGroup'+g+'" class="nhGun" title="'+names[g]+' ('+(i+1)+') · выбрать для прогноза и разового залпа (F)"><b>'+names[g]+'</b>'+
    '<span id="nhKind'+g+'"></span><strong id="nhReady'+g+'"></strong></button>'+
    '<button id="nhArm'+g+'" class="nhArm" aria-keyshortcuts="Shift+'+(i+1)+'" aria-label="Автоогонь · '+names[g]+'"></button>'+
    '<div class="nhPair">'+boostButton(F.PW_GUN_BOW+g)+'</div></div>').join('')
  for(const g of groups){
    bind('nhGroup'+g,()=>select(g))
    bind('nhArm'+g,()=>arm(g))
    const label=document.createElement('label')
    label.id='nhField'+g
    label.innerHTML='<span class="nhPair"><strong>'+names[g]+'</strong><b id="nhCharge'+g+'"></b><span id="nhRate'+g+'"></span></span>'+
      '<span class="nhPair"><input id="nhSector'+g+'" type="range" min="0" max="100" step="1" '+
      'aria-label="'+names[g]+' · доля подпитки щита"><b id="nhPart'+g+'"></b></span>'
    $('nhShield').append(label)
    $('nhSector'+g).oninput=e=>{
      if(!send(F.NAV_SHIELD,g,+e.target.value))return
      shields()
      supply()
    }
  }
  const header=(i,name)=>'<b>'+name+'</b>'+boostButton(i)
  for(const id of [reactor,cell])$('nhHead'+id).innerHTML=header(id,systems[id])
  $('nhVeilSlot').innerHTML=boostButton(veil)
  $('nhJetsHead').innerHTML=header(jets,'Маневровые')
  feeds.forEach((id,j)=>{
    const row=document.createElement('div')
    row.id='nhRow'+id
    row.innerHTML='<div class="nhPair">'+header(id,labels[j])+'</div>'+
      '<label class="nhPair"><input id="nhFeed'+id+'" type="range" min="0" max="100" step="1" '+
      'aria-label="'+labels[j]+' · доля мощности"><b id="nhShare'+id+'"></b></label>'+
      '<div class="nhPair"><span id="nhUse'+id+'"></span><span id="nhEffect'+id+'"></span></div>'
    $('nhGrid').append(row)
    const feed=$('nhFeed'+id)
    const budgets=()=>feeds.map(i=>p(F.PW_BUDGET,i))
    let origin
    feed.onpointerdown=()=>{origin=budgets()}
    feed.onpointerup=feed.onpointercancel=feed.onblur=()=>{origin=null}
    feed.oninput=e=>{
      const before=origin||budgets()
      if(!send(F.NAV_DISTRIBUTE,id,+e.target.value))return
      const changes=feeds.map((i,k)=>{
        const delta=p(F.PW_BUDGET,i)-before[k]
        return Math.abs(delta)>.049?labels[k]+' '+(delta<0?'−':'+')+mw(Math.abs(delta)):''
      }).filter(Boolean)
      if(changes.length)notify('Лимиты · '+changes.join('   /   '))
      supply()
    }
  })
  systems.forEach((s,i)=>bind('nhBoost'+i,()=>{
    if(send(F.NAV_BOOST,i))notify(s+' · форсаж включён')
  }))

  function lastHit(side,victim=0){
    return groups.some(g=>{
      const age=n(F.NAV_HIT_AGE,g,side)
      return age>=0&&age<.54&&n(F.NAV_HIT_TARGET,g,side)===victim
    })
  }
  function status(){
    for(const side of [0,target()]){
      const root=side?'nhEnemy':'nhOwn',el=$(root)
      const health=p(F.PW_HULL,0,side),max=p(F.PW_HULL_MAX,0,side)
      const info=enemyName(side)+'  '+Math.ceil(health)+' / '+max
      if(el.firstChild.textContent!==info)el.firstChild.textContent=info
      el.style.setProperty('--health',percent(health/max))
      el.classList.toggle('nhImpact',side?lastHit(0,side):contacts().some(id=>lastHit(id)))
    }
    attr($('nhNeedle'),'transform','rotate('+(-scene.yaw*180/Math.PI)+' 21 21)')
  }
  const heading=a=>((deg(a)%360+360)%360)+'°'
  function motion(){
    const a=n(F.NAV_HEADING),x=n(F.NAV_X),z=n(F.NAV_Z),rate=n(F.NAV_YAW)*180/Math.PI
    const speed=n(F.NAV_PATH_SPEED),future=n(F.NAV_PLOT_HEADING,20)
    set('nhCourseNow','Курс '+heading(a))
    set('nhTurn',Math.abs(rate)<.05?'Поворот 0°/с':(rate<0?'↶ ':'↷ ')+val(Math.abs(rate))+'°/с')
    set('nhMotion','Скорость '+navalSpeed(speed))
    set('nhFuture','Через 4 с · '+heading(future))
    // Bow-up companion to the world-space line. The camera can look
    // under the hull, behind the ship or directly along the velocity.
    const c=Math.cos(a),s=Math.sin(a)
    const span=Math.max(42,speed*4,n(F.NAV_MAX_SPEED)*3,Math.hypot(n(F.NAV_PLOT_X,20)-x,n(F.NAV_PLOT_Z,20)-z))
    const path=[]
    let u,v
    for(let i=0;i<=20;i++){
      const dx=n(F.NAV_PLOT_X,i)-x,dz=n(F.NAV_PLOT_Z,i)-z
      u=(-s*dx+c*dz)*40/span
      v=(-c*dx-s*dz)*40/span
      path.push(u.toFixed(2)+','+v.toFixed(2))
    }
    const turn=deg(future-a)
    attr($('nhRoute'),'d','M'+path.join('L'))
    // An arrow at the rim also shows a turn in place.
    attr($('nhBow'),'transform',Math.hypot(u,v)<11?'rotate('+turn+') translate(0 -38)':
      'translate('+u+' '+v+') rotate('+turn+')')
    const drift=deg(Math.atan2(n(F.NAV_VZ),n(F.NAV_VX))-a)
    const length=16+Math.min(26,speed*26/n(F.NAV_MAX_SPEED))
    attr($('nhVelocity'),'d',speed<.1?'':'M0 0V-'+length+'m-4 5l4 -5 4 5')
    attr($('nhVelocity'),'transform','rotate('+drift+')')
    attr($('nhBearing'),'transform','rotate('+deg(n(F.NAV_RELATIVE))+')')
  }
  function pursuit(){
    const holding=[]
    for(const id of contacts()){
      const row=$('nhTarget'+id),[arrow,name,range,state]=row.children
      const dead=!p(F.PW_HULL,0,id),hidden=p(F.PW_HIDDEN,0,id)
      const direction=n(F.NAV_BEARING,0,id)+Math.PI-n(F.NAV_HEADING)
      const firing=groups.some(g=>n(F.NAV_SALVO_FLYING,g,id))||lastHit(id)
      const close=n(F.NAV_PURSUING,0,id)
      if(close)holding.push(id)
      row.disabled=!!(dead||hidden)
      pressed(row.id,id===target())
      row.classList.toggle('firing',firing)
      row.classList.toggle('nhImpact',!row.disabled&&lastHit(0,id))
      row.classList.toggle('clear',!close)
      $('navalTarget'+(id===1?'':id)).classList.toggle('firing',firing)
      arrow.style.transform='rotate('+direction+'rad)'
      arrow.style.visibility=row.disabled?'hidden':''
      const mark=$('nhDir'+id)
      attr(mark,'transform','rotate('+deg(direction)+')')
      attr(mark,'display',row.disabled||target()===id?'none':'inline')
      attr(mark,'fill',firing?'#ff7754':'#e9edf5')
      const detail=dead?'Разбит':hidden?'Скрыт':firing?'Огонь':close?'Близко':'Далеко'
      const text=[enemyName(id),row.disabled?'':navalDistance(n(F.NAV_DISTANCE,0,id)),detail]
      for(const [i,el] of [name,range,state].entries())if(el.textContent!==text[i])el.textContent=text[i]
      attr(row,'title',text.join(' · ')+(close?' · мешает отрыву':''))
    }
    const held=holding.length>1?'Держат контакт · ':'Держит контакт · '
    set('nhHeld',holding.length?held+holding.join(', '):'Все за рубежом')
    $('nhHeld').classList.toggle('nhReady',!holding.length)
  }
  function contact(){
    if(opponents()>1)pursuit()
    const dock=!!n(F.NAV_CAN_DOCK),leave=!!n(F.NAV_CAN_LEAVE)
    const relative=n(F.NAV_RELATIVE_SPEED),limit=n(F.NAV_DOCK_SPEED)
    const gap=Math.max(0,n(F.NAV_BOARD_GAP))
    const away=n(F.NAV_ESCAPE_TIME),need=n(F.NAV_ESCAPE_NEED)
    const left=Math.ceil(n(F.NAV_LIMIT)-n(F.NAV_SECONDS))
    set('nhGap',gap?navalDistance(gap):'В зоне')
    $('nhGap').classList.toggle('nhReady',!gap)
    // Round up near the docking limit so a fast pass never looks safe.
    const shown=relative<1?relative:Math.ceil(relative*10)/10
    set('nhRelative',navalValue(shown)+' / '+navalSpeed(limit))
    $('nhRelative').classList.toggle('nhReady',relative<=limit)
    $('nhRelative').classList.toggle('nhWarning',!gap&&relative>limit)
    set('nhRange','Отрыв от '+navalDistance(n(F.NAV_ESCAPE_RANGE)))
    set('nhClock',val(Math.floor(away*10)/10)+' / '+need+' с')
    $('nhClock').classList.toggle('nhReady',leave)
    set('nhTimeout','До потери контакта '+Math.floor(left/60)+':'+String(left%60).padStart(2,'0'))
    $('nhTimeout').classList.toggle('nhWarning',left<=30)
    const button=$('nhAction')
    const text=leave?'Завершить бой':dock?'Стыковка':away?'До отрыва '+seconds(need-away):
      gap?'До стыковки '+navalDistance(gap):'Сравняйте скорости'
    set('nhAction',text)
    attr(button,'aria-disabled',!dock&&!leave)
    attr(button,'title',leave?'Подтвердить выход из боя (V)':dock?'Подтвердить стыковку (B)':
      away?'Удерживайте дистанцию до конца отсчёта':
      'Подойдите на дистанцию стыковки и снизьте разность скоростей до '+navalSpeed(limit))
  }
  function helm(){
    const coast=n(F.NAV_MODE)===F.NAV_DRIFT,d=n(F.NAV_RUDDER_SET)
    const t=n(F.NAV_THROTTLE_SET),v=n(F.NAV_SPEED)
    set('nhActual',navalSpeed(v))
    set('nhSet',coast?'По инерции':'Задано '+navalSpeed(n(F.NAV_TARGET_SPEED)))
    const speed=$('nhSpeed'),target=String(round(t*100))
    if(speed.value!==target)speed.value=target
    const value=coast?'Нейтраль':!t&&n(F.NAV_PATH_SPEED)>.1?'Тормоз':t<0?'Реверс':t?'Тяга '+target+'%':'Стоп'
    set('nhSetting',coast?'Тяга 0%':value)
    attr(speed,'aria-valuetext',coast?value:target+'% · '+value)
    pressed('nhStop',!coast&&!t)
    pressed('nhCoast',coast)
    pressed('nhBack',t<0)
    pressed('nhAhead',t>0)
    attr($('nhSteer'),'data-turn',d)
    set('nhRudder',d<0?'Руль влево':d>0?'Руль вправо':held.size?'Руль по центру':'Зажмите для поворота')
    motion()
    contact()
  }
  function guns(eta){
    const armed=!!n(F.NAV_AUTO_ENABLED),hidden=!!p(F.PW_HIDDEN)
    const many=opponents()>1
    const count=groups.filter(g=>n(F.NAV_ARMED,g)).length
    pressed('nhAuto',armed)
    $('nhAuto').classList.toggle('nhVeiled',armed&&hidden)
    $('nhGroups').classList.toggle('nhHold',!armed||hidden)
    set('nhFireMode',!armed?'Ручной · Z':hidden?'Скрыты · Z':'Автоогонь '+count+'/4 · Z')
    set('nhFireOrder',armed?'Прекратить огонь':'Возобновить огонь')
    attr($('nhAuto'),'title',!armed?'Возобновить огонь отмеченных батарей (Z)':
      hidden?'Автоогонь ждёт снятия маскировки. Остановить и отменить заказы (Z)':
      'Каждая отмеченная батарея стреляет в своём секторе. Прекратить огонь и отменить заказы (Z)')
    for(const g of groups){
      const code=n(F.NAV_REASON,g),button=$('nhGroup'+g)
      const aim=n(F.NAV_AIM_TARGET,g),enabled=!!n(F.NAV_ARMED,g)
      const toggle=$('nhArm'+g)
      pressed(toggle.id,enabled)
      attr(toggle,'data-target',aim>0?aim:'')
      set(toggle.id,!enabled?'Авто выкл.':many&&aim>0?'Авто → '+aim:'Авто')
      const hint=names[g]+' · '+(enabled?'отключить':'включить')+' автоогонь (Shift + '+(groups.indexOf(g)+1)+')'
      const detail=(aim>0?' · цель '+enemyName(aim):'')+
        (enabled&&n(F.NAV_PENDING,g)?' · отменит заказанный залп':'')+
        (!armed?' · общий огонь остановлен (Z)':hidden?' · ждёт снятия маскировки':'')
      attr(toggle,'title',hint+detail)
      attr(toggle,'aria-description',hint+detail)
      const wait=p(F.PW_RELOAD,g),reload=code===F.NAV_POWER+F.PW_LOADING
      const type=p(F.PW_WEAPON,g)===F.PW_ENERGY?'Импульс':'Кинетика'
      const price=val(p(F.PW_SHOT_COST,g))
      const age=n(F.NAV_SHOT_AGE,g),recent=age>=0&&age<.95
      const impact=n(F.NAV_HIT_AGE,g)
      const hit=impact>=0&&impact<.54&&impact<=age
      button.classList.toggle('nhDischarge',recent)
      set('nhKind'+g,recent?(many?'→'+n(F.NAV_SHOT_TARGET,g)+' ':'')+'−'+price+' МДж':type+' ×'+p(F.PW_BARRELS,g))
      const block=code===F.NAV_POWER+F.PW_CAP_BROKEN?'Нет питания':
        code===F.NAV_QUEUED&&many?'Заказ · '+n(F.NAV_QUEUED_TARGET,g):why(code)
      const status=code?(reload?'Откат '+seconds(wait):block):round(n(F.NAV_CHANCE,g))+'%  '+price+' МДж'
      set('nhReady'+g,hit?'Попадание'+(many?' · '+n(F.NAV_HIT_TARGET,g):''):status)
      pressed('nhGroup'+g,g===selected)
      button.classList.toggle('nhImpact',hit)
      button.classList.toggle('nhReady',!code&&enabled&&armed&&!hidden)
      button.classList.toggle('nhPending',!!n(F.NAV_PENDING,g))
      button.style.setProperty('--load',percent(1-wait/p(F.PW_RELOAD_TIME,g)))
    }
    const g=selected,code=n(F.NAV_REASON,g),pending=!!n(F.NAV_PENDING,g)
    const aim=n(F.NAV_AIM_TARGET,g)
    const arc=deg(n(F.NAV_HALF_ARC,g)),offset=deg(n(F.NAV_OFFSET,g))
    let angle='Дуга ±'+arc+'°'
    if(many&&aim>0&&!pending)angle+=' · цель '+aim
    let prediction
    if(pending&&opponents()>1){
      prediction='Заказ · цель '+enemyName(n(F.NAV_QUEUED_TARGET,g))
    }else if(code===F.NAV_ARC){
      const left=Math.max(1,Math.ceil((Math.abs(n(F.NAV_OFFSET,g))-n(F.NAV_HALF_ARC,g))*180/Math.PI))
      prediction='Руль '+(offset<0?'влево':'вправо')+' на '+left+'°'
    }else if(code===F.NAV_FAR)prediction='Дальность '+navalDistance(n(F.NAV_RANGE,g))
    else if(code===F.NAV_HIDDEN)prediction=why(code)
    else {
      const sector=n(F.NAV_SECTOR,g),shield=p(F.PW_FIELD,sector,aim>0?aim:target())
      const field=n(F.NAV_PROJECTION_SHIELD,g),hull=n(F.NAV_PROJECTION_HULL,g)
      prediction=short[sector]+(field?' · щит '+val(shield)+' → '+val(shield-field):'')+
        (hull?' · корпус −'+val(hull):'')
    }
    const age=n(F.NAV_SHOT_AGE,g),impact=n(F.NAV_HIT_AGE,g)
    if(!pending&&age>=0&&age<1.6&&p(F.PW_RELOAD,g)){
      const flying=n(F.NAV_SALVO_FLYING,g),hit=impact>=0&&impact<=age
      angle=flying?'В полёте':hit?'Попадание':'Промах'
      if(many){
        angle+=' · '+n(F.NAV_SHOT_TARGET,g)
        prediction=enemyName(n(F.NAV_SHOT_TARGET,g))
      }
      if(hit){
        const shield=n(F.NAV_HIT_SHIELD,g),hull=n(F.NAV_HIT_HULL,g)
        prediction=short[n(F.NAV_HIT_SECTOR,g)]+(shield?' · щит −'+val(shield):'')+(hull?' · корпус −'+val(hull):'')
      }
    }
    set('nhArc',angle)
    set('nhPrediction',prediction)
    const fire=$('nhFire')
    fire.classList.toggle('nhReady',!code)
    fire.classList.toggle('nhPending',pending)
    const price=val(p(F.PW_SHOT_COST,g))+' МДж'
    const text=code===F.NAV_POWER+F.PW_LOADING?seconds(p(F.PW_RELOAD,g)):
      code===F.NAV_POWER+F.PW_CAP_BROKEN?'Нет питания':why(code)
    const loading=code===F.NAV_POWER+F.PW_LOADING
    const action=loading?(eta<0?'Нет питания':seconds(eta)):text
    const pulse=mw(p(F.PW_SHOT_COST,g)/p(F.PW_PULSE_TIME))
    const label=pending?'Отменить':code?action:hidden?'Раскрыться · F':'Разовый залп · F'
    set('nhFire',label+'\n'+price+(code?'':' / '+pulse))
    attr(fire,'title',names[g]+(many&&aim>0?' → '+enemyName(aim):'')+' · '+text+' · '+price+' / '+pulse+' (F)'+
      (hidden?' · Ручной залп выдаст вас':''))
  }
  function shields(){
    const max=p(F.PW_FIELD_MAX)
    set('nhMax','Макс. '+Math.ceil(max))
    // Older slots can have fractional focus weights. Match the cumulative
    // rounding of the first manual adjustment for an exact 100% readout.
    let total=0
    for(let g=0;g<F.NAV_GROUPS;g++){
      const field=p(F.PW_FIELD,g),rate=p(F.PW_REGEN,g),part=p(F.PW_SHARE,g)*100
      const share=round(total+part+1e-9)-round(total+1e-9)
      total+=part
      const label=$('nhField'+g),slider=$('nhSector'+g),incoming=n(F.NAV_INCOMING,g)
      const threat=incoming===2?'Попадание':incoming===1?'Под обстрелом':''
      const fraction=max?field/max:0
      label.classList.toggle('nhUnderFire',incoming===1)
      label.classList.toggle('nhStruck',incoming===2)
      $('nhCharge'+g).classList.toggle('nhWarning',fraction<.22)
      label.style.setProperty('--field',percent(fraction))
      slider.style.setProperty('--part',share+'%')
      if(+slider.value!==share)slider.value=share
      set('nhCharge'+g,String(Math.ceil(field)))
      set('nhRate'+g,'+'+val(rate)+'/с')
      set('nhPart'+g,share+'%')
      const detail=share+'% · запас '+val(field)+' / '+val(max)+' · +'+val(rate)+' ед/с'+(threat?' · '+threat:'')
      attr(label,'title',names[g]+' · '+detail)
      attr(slider,'aria-valuetext',detail)
    }
  }
  function supply(eta=p(F.PW_SALVO_TIME,selected)){
    const hidden=!!p(F.PW_HIDDEN),whyCloak=p(F.PW_CLOAK_REASON)
    power(eta)
    pressed('nhFirst5',p(F.PW_PRIORITY)===veil)
    const draw=p(F.PW_INPUT,veil),cost=p(F.PW_LIMIT,veil)
    const range=navalDistance(p(F.PW_CLOAK_RANGE))
    set('nhReserve','от '+range+(hidden?' · '+seconds(p(F.PW_CLOAK_RESERVE)):' · '+mw(cost)))
    attr($('nhReserve'),'title','Порог обнаружения '+range+' · питание '+val(draw)+' / '+mw(cost))
    pressed('nhCloak',hidden)
    set('nhCloak',hidden?'Раскрыться':whyCloak===F.PW_COOLING?'Ждать '+seconds(p(F.PW_CLOAK_WAIT)):'Маскировка')
    $('nhCloak').classList.toggle('nhDim',!hidden&&!!whyCloak)
    attr($('nhCloak'),'title',hidden?'Снять маскировку':whyCloak?reasons[whyCloak]:'Маскировка · '+val(p(F.PW_LIMIT,veil))+' МВт (C)')
    if(wasHidden&&!hidden&&p(F.PW_REVEALED))notify('Обнаружены · '+reasons[p(F.PW_REVEALED)].toLowerCase(),true)
    wasHidden=hidden
    const failed=systems.filter((s,i)=>p(F.PW_FAILED,i)).join(', ')
    if(failed!==prevFails&&failed)notify('Отказ · '+failed,true)
    prevFails=failed
  }
  function signal(){
    if(notice&&performance.now()<expires)return
    notice=''
    set('nhAlert','')
    $('nhSignal').classList.remove('nhWarning')
    const waiting=n(F.NAV_PAUSED),queued=n(F.NAV_RESERVED)
    const lines=[]
    if(n(F.NAV_AUTO_ENABLED)&&!groups.some(g=>n(F.NAV_ARMED,g)))lines.push('Для автоогня отметьте батареи кнопками «Авто»')
    const refill=$('nhRefill')
    if(p(F.PW_CHARGING)||refill.matches(':hover,:focus-visible'))lines.push(refill.title)
    if(waiting)lines.push(queued?'Пауза · заказано '+val(queued)+' МДж':'Пауза')
    if(p(F.PW_HIDDEN))lines.push('Скрыты '+seconds(p(F.PW_CLOAK_RESERVE))+' · '+val(p(F.PW_LIMIT,veil))+' МВт · запас '+navalDistance(p(F.PW_CLOAK_MARGIN)))
    const limited=[...feeds,jets].flatMap((id,k)=>{
      const gap=p(F.PW_REQUEST,id)-p(F.PW_INPUT,id)
      return gap>.05?[(id===jets?'Поворот':id===F.PW_DRIVE?'Тяга':labels[k])+' −'+mw(gap)]:[]
    })
    if(limited.length)lines.push('Не хватает · '+limited.join(', '))
    if(n(F.NAV_CAN_DOCK))lines.push('Стыковка доступна · B')
    if(n(F.NAV_CAN_LEAVE))lines.push('Отрыв возможен · V для выхода')
    if(n(F.NAV_RUDDER_SET))lines.push('Руль '+(n(F.NAV_RUDDER_SET)<0?'влево':'вправо'))
    const left=n(F.NAV_LIMIT)-n(F.NAV_SECONDS)
    if(left<20)lines.push('Осталось '+Math.ceil(left)+' с')
    if(waiting&&lines.length===1&&!queued&&!save)
      lines.push(opponents()>1?'G · сменить цель    /    H · выбрать корабли    /    Пробел · в бой':'Отдайте приказы и нажмите «В бой»')
    set('nhSignal',lines.join('   /   '))
  }
  const mw=x=>(x>.000001&&x<.05?'<0,1':val(x))+' МВт'
  function chargePrice(){
    const extra=p(F.PW_CHARGE_DELTA,cap)
    if(extra<.001){
      if(!p(F.PW_GENERATION)&&!p(F.PW_CHARGE,cell))return 'Нет питания для зарядки'
      return 'Зарядка уже на пределе · без дополнительной нагрузки'
    }
    const cost=[F.PW_DRIVE,jets,F.PW_SHIELD,veil,reactor,cell].flatMap(id=>{
      const delta=p(F.PW_CHARGE_DELTA,id)
      if(Math.abs(delta)<.001)return []
      if(id===veil&&delta<0)return ['маскировка спадёт']
      if(delta>0&&id===reactor)return ['От реактора '+mw(delta)]
      if(delta>0&&id===cell)return ['Нагрузка батареи +'+mw(delta)]
      return [systems[id]+' '+(delta<0?'−':'+')+mw(Math.abs(delta))]
    })
    return ['Приоритет зарядки +'+mw(extra),...cost].join(' · ')
  }
  function capacitor(){
    const reserve=n(F.NAV_RESERVED),stored=p(F.PW_CHARGE,cap),max=p(F.PW_CAPACITY,cap)
    const free=Math.max(0,stored-reserve),active=!!p(F.PW_CHARGING)
    const full=p(F.PW_CHARGE_TIME),peak=p(F.PW_USABLE_PEAK),pulse=p(F.PW_PULSE_TIME),next=p(F.PW_PEAK_TIME)
    const refill=$('nhRefill'),off=!max||!full
    set('nhStored','Конденсатор '+val(stored)+'/'+val(max))
    attr($('nhStored'),'title','Заряд конденсатора '+val(stored)+' из '+val(max)+' МДж')
    $('nhStored').style.setProperty('--free',max?percent(free/max):'0%')
    $('nhStored').style.setProperty('--stored',max?percent(stored/max):'0%')
    set('nhRefill',active?'Прервать':'Зарядить')
    attr(refill,'aria-disabled',off)
    pressed('nhRefill',active)
    refill.classList.toggle('nhDim',off)
    const title=!max?'Конденсатор разрушен':!full?'Конденсатор заряжен':chargePrice()
    attr(refill,'title',title)
    attr(refill,'aria-label',(active?'Отменить приоритет зарядки':'Зарядить до 100%')+' · '+title)
    set('nhFree',reserve?'Своб. '+val(free)+' · заказ '+val(reserve)+' МДж':'Свободно '+val(free)+' МДж')
    const stopped=!max?'Отказ':!active&&p(F.PW_DISTRIBUTION,cap)===0?'Подача 0%':'Нет подпитки'
    set('nhFull',full<0?stopped:!full?'Заряжен':'100% · '+seconds(full))
    $('nhFull').classList.toggle('nhWarning',full<0)
    set('nhPeak','Пик +'+mw(peak)+' · '+seconds(pulse))
    attr($('nhPeak'),'title','Сверх реактора с учётом запаса и очереди · занято '+mw(p(F.PW_OUTPUT,cap)+reserve/pulse)+' из '+mw(p(F.PW_LIMIT,cap)))
    set('nhPulse',next<0?'Нет пика':next?'Макс. · '+seconds(next):'Пик готов')
    $('nhPulse').classList.toggle('nhWarning',next<0)
  }
  function power(eta){
    const load=p(F.PW_LOAD),shortage=p(F.PW_UNSERVED)
    const generation=p(F.PW_OUTPUT,reactor),capacity=p(F.PW_GENERATION)
    set('nhProduction',val(generation)+' / '+mw(capacity))
    const nominal=p(F.PW_RATING,reactor)
    const boost=p(F.PW_BOOST_LEFT,reactor)?p(F.PW_BOOST_GAIN,reactor):1
    const wear=nominal-capacity/boost
    set('nhNominal',wear>.05?'Износ −'+mw(wear):'Норма '+val(nominal))
    set('nhLoad','Запрос '+mw(load))
    set('nhDeficit','Дефицит '+mw(shortage))
    $('nhDeficit').classList.toggle('nhWarning',shortage>.01)
    attr($('nhReactor'),'title','Потребление с зарядкой батареи '+mw(p(F.PW_DRAW))+' · запрос систем '+mw(load)+' · недополучено '+mw(shortage))
    const current=p(F.PW_CHARGE,cell),max=p(F.PW_CAPACITY,cell)
    const flow=p(F.PW_INPUT,cell)-p(F.PW_OUTPUT,cell),time=p(F.PW_BATTERY_TIME)
    set('nhLevel',max?percent(current/max):'—')
    $('nhLevel').style.setProperty('--charge',max?percent(current/max):'0%')
    set('nhCapacity','Ёмкость '+val(max)+' / '+val(p(F.PW_CAPACITY_RATING,cell))+' МДж')
    set('nhFlow',time?(flow<0?'Разряд ':'Заряд ')+mw(Math.abs(flow)):max?'Стабильно':'Нет питания')
    const duration=time>3600?val(time/3600)+' ч':time>120?val(time/60)+' мин':seconds(time)
    set('nhTime',time?(flow<0?'До нуля ':'До 100% ')+duration:val(current)+' МДж')
    $('nhFlow').classList.toggle('nhWarning',flow<-.01)
    capacitor()
    const rate=p(F.PW_INPUT,cap),delay=p(F.PW_RECOVERY)
    set('nhConsumption','Расход '+mw(p(F.PW_DRAW)))
    let blocked='Нет питания'
    if(!p(F.PW_CONDITION,F.PW_GUN_BOW+selected))blocked='Орудие разбито'
    else if(!p(F.PW_CAPACITY,cap))blocked='Отказ конденсатора'
    else if(p(F.PW_SHOT_COST,selected)>p(F.PW_CAPACITY,cap))blocked='Мала ёмкость'
    else if(p(F.PW_SHOT_COST,selected)>p(F.PW_LIMIT,cap)*p(F.PW_PULSE_TIME))blocked='Не хватает пика'
    const action=n(F.NAV_PENDING,selected)?'Повтор':'Залп'
    set('nhWait',eta<0?blocked:eta?action+' через '+seconds(eta):n(F.NAV_REASON,selected)?'Заряд готов':'Залп готов')
    attr($('nhWait'),'title',names[selected]+' · готовность без учёта дуги и дальности после заказанных залпов')
    $('nhWait').classList.toggle('nhWarning',eta<0)
    const turn=p(F.PW_INPUT,jets),requested=p(F.PW_REQUEST,jets),broken=p(F.PW_FAILED,jets)
    set('nhJetsFlow',broken?'Нет поворота':val(turn)+' из '+mw(requested))
    $('nhJetsFlow').classList.toggle('nhWarning',!!broken||turn+.01<requested)
    set('nhJetsRate','До '+val(n(F.NAV_YAW_MAX)*180/Math.PI)+'°/с')
    attr($('nhJetsRate'),'title','Предел поворота при текущем ходе · разгон и торможение '+val(p(F.PW_TURN_ACCELERATION)*180/Math.PI)+'°/с²')
    const total=groups.reduce((sum,g)=>sum+p(F.PW_REGEN,g),0)
    const effects=[p(F.PW_REQUEST)?'Тяга '+percent(p(F.PW_RESPONSE)):'Нет тяги',
      delay?'Старт '+seconds(delay):'+'+val(rate)+' МДж/с','+'+val(total)+' ед/с']
    feeds.forEach((id,j)=>{
      const feed=$('nhFeed'+id),share=p(F.PW_DISTRIBUTION,id),budget=p(F.PW_BUDGET,id)
      const request=p(F.PW_REQUEST,id)+(id===F.PW_DRIVE?requested:0)
      const input=p(F.PW_INPUT,id)+(id===F.PW_DRIVE?turn:0),limited=request>input+.01
      if(+feed.value!==round(share))feed.value=round(share)
      feed.style.setProperty('--part',share+'%')
      set('nhShare'+id,share<0?'Авто':round(share)+'%')
      set('nhUse'+id,val(input)+' из '+mw(request))
      set('nhEffect'+id,effects[j])
      $('nhUse'+id).classList.toggle('nhWarning',limited)
      const info=(id===F.PW_DRIVE?'Ход · тяга '+mw(p(F.PW_INPUT,id))+' + поворот '+mw(turn):labels[j])+(share<0?' · авто':' · доля до '+mw(budget))+' · получено '+mw(input)+' из '+mw(request)+
        (limited?' · не хватает '+mw(request-input):'')
      attr(feed,'title',info)
      attr(feed,'aria-valuetext',round(share)+'% · '+info)
      attr($('nhUse'+id),'title',info)
    })
    systems.forEach((s,i)=>{
      const wait=p(F.PW_COOLDOWN,i),boost=p(F.PW_BOOST_LEFT,i),block=p(F.PW_BOOST_REASON,i)
      const health=p(F.PW_CONDITION,i),use=p(i===cell||i===reactor||i===cap?F.PW_OUTPUT:F.PW_INPUT,i)
      const limit=s+' · '+mw(use)+' из '+mw(p(F.PW_LIMIT,i))+' · штатно '+mw(p(F.PW_RATING,i))
      const state=health?Math.min(health<100?99:100,Math.max(1,round(health)))+'%':'Отказ'
      set('nhHealth'+i,state)
      attr($('nhHealth'+i),'title',limit+' · прочность '+val(health)+'%')
      $('nhHealth'+i).classList.toggle('nhWarning',health<100)
      const price=val(p(F.PW_BOOST_COST,i))+' МДж'
      const effect='×'+String(p(F.PW_BOOST_GAIN,i)).replace('.',',')+' на '+seconds(p(F.PW_BOOST_TIME,i))
      const cost='−'+val(p(F.PW_BOOST_WEAR,i))+' п.'
      const status=boost?'Форсаж '+seconds(boost):wait?'Ждать '+seconds(wait):block?reasons[block]:'Форсаж'
      const button=$('nhBoost'+i)
      const compact=i>=F.PW_GUN_BOW||i===veil
      set('nhBoostPrice'+i,boost?seconds(boost):wait?'↻ '+seconds(wait):compact?price:'Форсаж '+price)
      button.classList.toggle('nhDim',!!block&&!boost)
      const pulse=mw(p(F.PW_BOOST_COST,i)/p(F.PW_PULSE_TIME))
      const info=s+' · форсаж '+effect+' · '+price+' / '+pulse+' · '+cost+' прочности · остывание '+seconds(p(F.PW_BOOST_WAIT,i))+(block?' · '+status:'')
      attr(button,'title',info)
      attr(button,'aria-label',info)
      pressed('nhBoost'+i,!!boost)
    })
  }
  function finish(){
    if(!$('nhResult').hidden)return
    held.clear()
    if(sheet.open)sheet.close()
    const result=n(F.NAV_RESULT)
    const outcomes={
      [F.NAV_VICTORY]:['Победа','Корпус противника разрушен.'],
      [F.NAV_DEFEAT]:['Поражение','Наш корабль потерян.'],
      [F.NAV_ESCAPED]:['Отрыв','Противник потерял контакт.'],
      [F.NAV_BOARDED]:['Стыковка завершена','Учения окончены.'],
      [F.NAV_DRAW]:['Ничья',p(F.PW_HULL)>0?'Время боя истекло.':'Оба корабля потеряны.']
    }
    const total=(key,side)=>groups.reduce((sum,g)=>sum+n(key,g,side),0)
    const score=side=>enemyName(side)+' · попаданий '+total(F.NAV_HITS,side)+' из '+total(F.NAV_SHOTS,side)+
      ' · корпус '+Math.ceil(p(F.PW_HULL,0,side))+' / '+p(F.PW_HULL_MAX,0,side)
    set('nhFinish',(scene.encounter?'Схватка':'Учения')+' · '+seconds(n(F.NAV_SECONDS)))
    set('nhOutcome',outcomes[result][0])
    let note=outcomes[result][1]
    if(scene.encounter){
      const goal=engagement(F.EN_OBJECTIVE)
      if(result===F.NAV_BOARDED&&goal===2&&storyRead(F.STORY_STAGE)===F.STORY_STAGE_FILTERS)
        note='Отряд идёт за фильтрами в пиратский трюм. Успейте к шлюзу до потери груза.'
      else if(result===F.NAV_BOARDED)note=defendingDeck()?'Враг у шлюза. Обороняйте свой борт.':'Высаживаемся на вражескую палубу.'
      else if(goal===1)note+=' Маяк потерян. Заказ сорван.'
      else if(goal===2)note+=' Фильтры конвоя потеряны.'
      if(p(F.PW_HULL)===0)note+=' Рейс окончен.'
      else if(result===F.NAV_BOARDED)note+=' Бой начнётся сразу.'
    }
    if(opponents()>1){
      if(result===F.NAV_VICTORY)note='Все цели уничтожены.'
      if(result===F.NAV_ESCAPED)note='Все преследователи потеряли контакт.'
      if(result===F.NAV_BOARDED)note='Цель '+enemyName(target())+'. Учения окончены.'
      if(result===F.NAV_DRAW&&!p(F.PW_HULL))note='Все корабли потеряны.'
    }
    set('nhNote',note)
    set('nhScore',[0,...contacts()].map(score).join('\n'))
    deck.hidden=$('nhCourse').hidden=$('nhContact').hidden=true
    $('nhResult').hidden=false
    $('nhHelp').hidden=true
    $('nhAgain').hidden=scene.encounter
    set('nhReturn',scene.encounter?(result===F.NAV_BOARDED?'На палубу':'Продолжить'):'В меню')
    $('nhReturn').focus()
  }
  function layout(){
    if(!scene.active)return
    const height=deck.offsetHeight
    scene.bottom=height+14
    scene.port=$('nhCourse').getBoundingClientRect().top-27
    scene.starboard=$('nhContact').getBoundingClientRect().top-27
    scene.top=Math.max($('nhStatus').getBoundingClientRect().bottom,$('navalTools').getBoundingClientRect().bottom)+2
    scene.offset=Math.max(0,(height-scene.top)*.50)
  }
  function start(onSave){
    save=scene.encounter&&typeof onSave==='function'?onSave:null
    notice=prevFails=''
    wasHidden=false
    deck.hidden=$('nhCourse').hidden=$('nhContact').hidden=false
    const goal=scene.encounter?engagement(F.EN_OBJECTIVE):0
    const enemy=scene.encounter&&irtAboard()>=0?'Ирт':'Пираты'
    set('nhInitiative',goal===2&&storyRead(F.STORY_STAGE)===F.STORY_STAGE_FILTERS?
      (defendingDeck()?'Ответный абордаж':'Абордаж')+' · Пиратский трюм':scene.encounter?(defendingDeck()?enemy+' атакуют · Защита корабля':'Атака · Чужая палуба'):'')
    set('nhRisk',goal===1?'Для маяка нужен абордаж. Не уничтожайте цель и не уходите. Z — прекратить огонь.':
      goal===2?'Для спасения фильтров нужен абордаж. Не уничтожайте цель и не уходите. Z — прекратить огонь.':'')
    // Old campaigns may carry an unfinished automatic manoeuvre. Keep
    // speed, heading and momentum, but never steer behind the pilot's back.
    if(live()&&![F.NAV_HELM,F.NAV_DRIFT].includes(n(F.NAV_MODE))){
      send(F.NAV_MANUAL)
      notify('Ручное управление · руль выровнен, тяга сохранена')
    }
    // A save may contain a held helm. Keep the actual angular velocity,
    // throttle and coast mode, but never replay a key from the old view.
    center()
    addEventListener('keyup',release,true)
    addEventListener('blur',center)
    addEventListener('pagehide',center)
    document.addEventListener('visibilitychange',visibility)
    document.addEventListener('focusin',focus)
    $('nhResult').hidden=true
    $('nhHelp').hidden=false
    $('nhDrill').hidden=$('nhGroupGuide').hidden=scene.encounter
    const amount=opponents()
    $('nhCount').value=amount
    $('nhRival2').value=amount>1?n(F.NAV_HULL,0,2):F.NAV_NEEDLE
    $('nhRival3').value=amount>2?n(F.NAV_HULL,0,3):F.NAV_VESPER
    $('nhCount').onchange()
    $('nhPursuit').hidden=$('navalWide').hidden=amount===1
    for(const id of [1,2,3]){
      pressed('nhSize'+id,id===amount)
      $('nhTarget'+id).hidden=id>amount
      attr($('nhDir'+id),'display','none')
    }
    $('nhVessel').value=n(F.NAV_HULL)
    $('nhRival').value=n(F.NAV_HULL,0,1)
    select(F.NAV_BOW)
    if(live())contact()
    layout()
    addEventListener('resize',layout)
  }
  function close(){
    center()
    removeEventListener('keyup',release,true)
    removeEventListener('blur',center)
    removeEventListener('pagehide',center)
    document.removeEventListener('visibilitychange',visibility)
    document.removeEventListener('focusin',focus)
    if(confirm.open)confirm.close()
    if(sheet.open)sheet.close()
    removeEventListener('resize',layout)
    save=null
  }
  function paint(){
    $('nhSizes').hidden=scene.encounter||!live()||!n(F.NAV_PAUSED)||!!n(F.NAV_SECONDS)
    status()
    if(!live())return finish()
    const hideSave=!save||!n(F.NAV_PAUSED)
    if($('nhSave').hidden!==hideSave)$('nhSave').hidden=hideSave
    helm()
    const eta=p(F.PW_SALVO_TIME,selected)
    guns(eta)
    shields()
    supply(eta)
    signal()
  }
  function key(e){
    const code=e.code
    const take=(action,repeat=false)=>{
      e.preventDefault()
      if(!e.repeat||repeat)action()
      return true
    }
    if(!live())return false
    if(confirm.open){
      if(code==='Escape')return take(()=>confirm.close())
      return true
    }
    if(sheet.open){
      if(code==='Escape'||code==='KeyH')return take(()=>sheet.close())
      return true
    }
    if(e.defaultPrevented||e.isComposing||editing(e.target))return true
    if(e.target?.type==='range'&&(code.startsWith('Arrow')||code==='End'||code==='Home'))return true
    if(code==='KeyA'||code==='KeyD'||code==='ArrowLeft'||code==='ArrowRight'){
      if(e.shiftKey&&code.startsWith('Arrow')&&!held.has(code))return false
      return take(()=>{held.add(code);steer()})
    }
    if(/^Digit[1-4]$/.test(code))return take(()=>(e.shiftKey?arm:select)(groups[+code[5]-1]))
    const shift=step=>{
      const t=n(F.NAV_THROTTLE_SET)
      throttle(t*(t+step)<0?0:t+step)
    }
    const action={
      KeyW:()=>shift(.1),KeyS:()=>shift(-.1),
      KeyX:()=>throttle(0),
      KeyQ:()=>select(F.NAV_LEFT),KeyE:()=>select(F.NAV_RIGHT),KeyN:()=>send(F.NAV_COAST),KeyF:fire,
      KeyC:cloak,KeyZ:autoFire,KeyP:()=>$('nhFirst5').click(),KeyH:help,KeyB:()=>request(true),
      KeyV:()=>request(false),KeyT:scene.target,KeyG:scene.cycle,Space:()=>pause.click()
    }[code]
    if(action)return take(action,code==='KeyW'||code==='KeyS')
    return false
  }
  return {start,close,paint,key,center}
}
