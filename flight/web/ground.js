// Keep the orbital chart intact while a separate camera follows the local
// flight. Coordinates and all settlement identities belong to the snapshot.
function surfaceChart(){
  const titles=['Аметист','Клён','Ольха','Талый','Бронза','Белогор','Устье','Заречье',
    'Полюс','Кедр','Терраса','Гряда','Рассвет','Улей','Курган','Фьорд',
    'Колос','Тропа','Маяк','Шпиль','Грот','Оазис','Турмалин','Лиман',
    'Янтарь','Расселина','Предел','Роща','Бастион','Ручей','Равнина','Усть-Искр']
  const climates=['Озёрный край','Медная луна','Лавовые плато','Ледники','Сумеречная луна','Дюны']
  const town=(id,key)=>game.readGame(F.TOWN,id,key)
  const satellite=uid=>(uid>>8&255)===F.TOWN
  function planetOf(uid){
    const n=uid&255
    return !satellite(uid)?n:n<64?n>>2:Math.floor((n-64)/5)
  }
  const portName=uid=>satellite(uid)?titles[town(uid,F.VARIANT)&31]:atlas.localName(uid>>16,uid&255)
  const sites=[]
  const compass=$('groundCompass')
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const sum=(a,b,k=1)=>a.map((x,j)=>x+b[j]*k)
  const mul=(a,k)=>a.map(x=>x*k)
  const unit=a=>mul(a,1/(Math.hypot(...a)||1))
  const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
  const arc=(a,b)=>Math.atan2(Math.hypot(...cross(a,b)),dot(a,b))
  const position=()=>[F.SHIP_X,F.SHIP_Y,F.SHIP_Z].map(ship)
  const destination=()=>[F.GOAL_X,F.GOAL_Y,F.GOAL_Z].map(ship)
  const distance=(a,b)=>limit*arc(a,b)
  const remaining=()=>distance(position(),destination())
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  let planet=-1,limit=1,visited=-1,dock=-1
  let focus,right,zoom=1,w=0,h=0,angle=0,desired=0,aim=null
  let projection=null
  const flightZoom=()=>Math.min(w/22,h/23)
  function globeZoom(){
    const r=Math.max(70,Math.min(w*.415,(h-(w<586?314:229))*.474))
    // Perspective radius is f*R/sqrt(D²+2*D*R). Solve for f/D.
    const f=.88*h
    return (r/limit)*(Math.hypot(1,r/f)+r/f)
  }
  const axes=()=>cross(focus,right)
  function rotate(a){
    const d=a-angle
    right=unit(sum(mul(right,Math.cos(d)),axes(),Math.sin(d)))
    angle=a%(2*Math.PI)
  }
  // Parallel transport along a great circle. No longitude subtraction or
  // north reset, including an exact polar crossing or an antipodal turn.
  function move(q,blend=1){
    const delta=arc(focus,q),axis=cross(focus,q)
    if(delta<1e-10)return
    const n=Math.hypot(...axis)>1e-10?unit(axis):right
    const c=Math.cos(delta*blend),s=Math.sin(delta*blend)
    function turn(v){
      return sum(sum(mul(v,c),cross(n,v),s),n,(1-c)*dot(v,n))
    }
    focus=unit(turn(focus))
    right=unit(cross(cross(focus,turn(right)),focus))
  }
  function pan(dx,dy){
    aim=null
    const d=Math.hypot(dx,dy)
    if(!d)return
    const a=Math.min(Math.PI*.75,d/(limit*zoom))
    const v=sum(mul(right,-dx),axes(),dy*(1+.43*(projection?.[3]||0)))
    move(sum(mul(focus,Math.cos(a)),unit(v),Math.sin(a)))
  }
  function home(){
    aim=null
    desired=flightZoom()
  }
  function resize(width,height){
    const wide=w&&Math.abs(desired-globeZoom())<.05
    const ratio=w?zoom/flightZoom():1
    w=width;h=height
    desired=zoom=wide?globeZoom():Math.max(globeZoom(),ratio*flightZoom())
  }
  function scale(f,u,v){
    const target=Math.max(globeZoom(),Math.min(flightZoom()*2.2,desired*f))
    if(u!==undefined&&target>zoom&&!(follow&&ship(F.UNDERWAY))){
      const n=world(u,v)
      if(n){
        aim=unit(sum(focus,n,target/zoom-1))
        follow=false
      }
    }
    desired=target
  }
  function track(dt){
    if(drag||!focus)return
    const blend=reduced?1:1-Math.exp(-dt*9.5)
    zoom=Math.abs(desired-zoom)<.002?desired:zoom*Math.pow(desired/zoom,blend)
    if(follow){
      // Keep the ship within the close-up even at the highest flight rate.
      // Zoom and pointer gestures still use the ordinary frame interval.
      aim=null
      const tracking=ship(F.UNDERWAY)?Math.max(blend,1-Math.exp(-dt*2.5*journey.rate)):blend
      move(position(),tracking)
    }
    else if(aim){
      move(aim,blend)
      if(arc(focus,aim)<.00001)aim=null
    }
  }
  function draw(seconds){
    const n=game.draw(...localCamera.view,seconds,hover,focus[2],...right)
    // Copy before a modal, portrait or yard render reuses the GPU uniforms.
    projection=new Float32Array(game.memory.buffer,game.worldView(),48).slice()
    return n
  }
  const axis=i=>projection.subarray(i,i+3)
  function project(p,add=0){
    if(!projection||dot(p,axis(12))<=limit)return [-Infinity,-Infinity,0]
    const arm=sum(mul(p,limit+game.groundRay(...p,0)+add),axis(12),-1)
    const depth=-dot(arm,axis(24))
    if(depth<=.25)return [-Infinity,-Infinity,0]
    const scale=projection[15]/depth
    return [w/2+scale*dot(arm,axis(16)),h*(1-projection[2])/2-scale*dot(arm,axis(20)),scale]
  }
  function world(u,v){
    if(!projection)return null
    const x=(u-w/2)/projection[15],y=(h*(1-projection[2])/2-v)/projection[15]
    const depth=game.groundRay(x,y,0,1)
    if(depth<0)return null
    const ray=sum(sum(mul(axis(16),x),axis(20),y),axis(24),-1)
    return Array.from(unit(sum(axis(12),ray,depth)))
  }
  const localCamera={resize,home,rotate,pan,scale,world,
    get view(){return [w,h,focus[0],focus[1],zoom,angle]},
    get angle(){return angle}, get zoom(){return zoom}}
  const layer=$('towns'),down=$('descend'),up=$('ascend')
  const padButton=document.createElement('button'),padMark=document.createElement('button')
  padButton.id='dropPin'
  padMark.id='dropMark'
  padButton.onclick=padMark.onclick=jobRoute
  const local=uid=>planet>=0&&sites.some(s=>s.uid===uid)
  const name=id=>planet>=0?sites[id]?.name:names[id]
  const station=id=>planet<0&&ports[id].station
  const moon=()=>[1,4].includes(read(F.GROUND_KIND))
  const here=()=>names[planet]+(moon()?' · Луна':'')
  function reset(){
    planet=campaign&&!legacy?read(F.GROUND_PLANET):-1
    const active=planet>=0
    camera=active?localCamera:flightCamera
    document.body.classList.toggle('surface',active)
    layer.hidden=compass.hidden=up.hidden=!active
    down.hidden=true
    $('atlas').hidden=!atlas.enabled||active
    $('overview').title=active?'Вся планета (M)':atlas.enabled?'Система и маршруты (M)':'Весь сектор (M)'
    $('overview').setAttribute('aria-label',$('overview').title)
    canvas.setAttribute('aria-label',active?'Карта поверхности. Выберите точку полёта или поселение.':orbitLabel)
    if(!active)return
    for(const p of ports)p.label.hidden=true
    limit=read(F.GROUND_LIMIT)
    focus=position()
    right=unit(cross(Math.abs(focus[1])>.9999999?[0,0,1]:[0,1,0],focus))
    angle=0;rotate(.44)
    projection=aim=null
    desired=zoom=flightZoom()
    visited=-1
    layer.textContent=compass.textContent=''
    sites.length=0
    for(let id=0;id<read(F.TOWNS);id++){
      const button=document.createElement('button'),arrow=document.createElement('button')
      layer.append(button)
      compass.append(arrow)
      button.onclick=arrow.onclick=()=>choose(id)
      for(const pin of [button,arrow])pin.onfocus=pin.onpointerenter=()=>{
        hover=id
        const plan=routeSummary(id),trade=typeof tradeSummary==='function'?tradeSummary(id):''
        pin.title=[site.caption,plan,trade].filter(Boolean).join(' · ')
      }
      button.onpointerleave=arrow.onpointerleave=()=>hover=-1
      const site={id,button,arrow}
      sites.push(site)
      site.p=[F.X,F.Y,F.Z].map(k=>town(id,k));site.uid=town(id,F.UID)
      site.name=portName(site.uid)
      site.r=town(id,F.RADIUS)*(id?1.31:1.43)
      site.last=''
      site.condition=portCondition(F.TOWN,id)
      for(const b of [button,arrow]){
        b.setAttribute('aria-keyshortcuts',String(id+1))
        b.setAttribute('data-war',town(id,F.WAR_STATE))
      }
    }
    padButton.hidden=padMark.hidden=true
    const job=chartOrder
    if(jobUsesPad(job)&&local(job(F.JOB_CLIENT))){
      layer.append(padButton)
      layer.append(padMark)
    }
    $('place').textContent=here()
  }
  const returnTrip=()=>planet>=0&&!forecast(-1,F.CAN_ASCEND)
  const ascentLabel=()=>returnTrip()?'К столице':'На орбиту'
  function change(){
    if(!campaign||legacy||tactical||journey.pending()||atlas.active||journey.open())return false
    journal(false)
    if(returnTrip()){
      if(ship(F.UNDERWAY)&&ship(F.GOAL_ID)===0){
        if(ship(F.PAUSED))pause()
        return false
      }
      plot(0)
      if(ship(F.GOAL_ID)===0)note('После прибытия в столицу нажмите G для взлёта')
      return false
    }
    if(!game.act(planet>=0?F.ASCEND:F.DESCEND,0,0,0)){
      note(planet>=0?'Взлёт недоступен. Проверьте состав и склад.':'Подлетите к планете для спуска.')
      return false
    }
    drag=null;hover=-1;spin=steps=0;last=undefined
    atlas.reset()
    home()
    if(planet>=0)desired=zoom=globeZoom()
    journey.arrived()
    paint()
    return true
  }
  down.onclick=up.onclick=change
  function status(){
    down.hidden=planet>=0||atlas.active||journey.pending()||read(F.CAN_DESCEND)!==1
    if(!down.hidden){
      const label=moon()?'На луну':'На планету'
      if($('descendText').textContent!==label)$('descendText').textContent=label
    }
    if(planet<0)return
    up.disabled=journey.pending()||!read(F.CAN_DEPART)
    const label=ascentLabel()
    if($('ascendText').textContent!==label)$('ascendText').textContent=label
    up.title=returnTrip()?'К столице для взлёта (G)':'На орбиту (G)'
    const bits=sites.reduce((mask,s)=>mask|(town(s.id,F.VISITED)<<s.id),0)
    if(bits!==visited||dock!==read(F.DOCKED)){visited=bits;dock=read(F.DOCKED);revision=-1}
  }
  function overview(uid,point){
    desired=globeZoom()
    spin=0;hover=-1;drag?.cancel()
    aim=point||sites.find(s=>s.uid===uid)?.p||null
    if(aim)follow=false
  }
  function pick(u,v){
    for(const s of sites){
      const [x,y,z]=project(s.p)
      if(z&&Math.hypot(x-u,(y-v)/.84)<Math.max(13,z*s.r))return s.id
    }
    return -1
  }
  function plot(id,u,v){
    if(id>=sites.length)return
    if(id>=0&&read(F.DOCKED)===id)return journey.dock()
    let ok
    if(id>=0)ok=game.act(F.SELECT,id,0,0)
    else{
      const n=world(u,v)
      if(!n)return
      ok=game.act(F.COURSE,...n.map(x=>Math.round(x*1e6)))
    }
    if(!ok&&!(id>=0&&ship(F.UNDERWAY)&&ship(F.GOAL_ID)===id)){
      if(!read(F.CAN_DEPART))note('Проверьте состав и склад перед вылетом.')
      return
    }
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    journey.changeCourse()
  }
  function labels(){
    const pos=position()
    const [shipX,shipY,shipScale]=project(pos,1.42)
    $('home').classList.toggle('away',!visible([shipX,shipY]))
    const used=[[shipX,shipY,Math.max(20,shipScale*1.04)]]
    const get=chartOrder
    const outbound=jobUsesPad(get)&&!get(F.JOB_RETURNING)&&local(get(F.JOB_CLIENT))
    const job=outbound?-1:get(F.JOB_GOAL)
    const goal=ship(F.GOAL_ID)
    // Keep the 30px high bearings clear of the supplies strip (pad + 94).
    const top=Math.max(16,Math.min(W*.03,42))+116+($('pirateContact').hidden?0:73)
    const bottom=Math.max(top+34,H-(W<586?226:164))
    const midX=W/2,midY=(top+bottom)/2
    const options=[]
    padButton.hidden=padMark.hidden=true
    if(outbound&&!padButton.isConnected)layer.append(padButton,padMark)
    if(outbound&&get(F.JOB_ACTION)!==F.JOB_LAND){
      const p=padPoint(get),name=oreTracking()?mineName():urbanAreas[get(F.JOB_DISTRICT)][0]
      const [x,y,z]=project(p,.34)
      const onMap=z&&x>18&&x<W-18&&y>top-14&&y<bottom+14
      if(onMap){
        used.push([x,y,18])
        padMark.hidden=false
        padMark.style.left=x+'px'
        padMark.style.top=y+'px'
        padMark.setAttribute('aria-label','Лететь · '+name)
      }
      let tx=x,ty=y-37
      if(!onMap){
        let dx=z?x-midX:dot(p,right),dy=z?y-midY:-dot(p,axes())
        if(Math.hypot(dx,dy)<1e-8)dy=-1
        const reach=Math.max(Math.abs(dx)/(midX-88),Math.abs(dy)/Math.max(1,midY-top))
        tx=midX+dx/reach;ty=midY+dy/reach
        padButton.style.cssText='--bearing:'+Math.atan2(dy,dx)+'rad;'
      }else if(ty<top)ty=y+37
      padButton.hidden=false
      padButton.className=onMap?'':'bearing'
      const distanceText=padDistance(get)
      padButton.textContent=name+' · '+distanceText
      padButton.title='Место высадки · '+name+' · '+distanceText
      options.push({s:{pad:true,name},tx,ty,marker:false})
    }
    for(const s of sites){
      const [x,y,z]=project(s.p)
      const r=z*s.r
      const u=x-midX,v=y-midY
      let tx=x,ty=y+r*.71+20
      const remote=!z||x<65||x>W-65||y<top-22||y>bottom+22
      if(!remote){
        if(ty>bottom)ty=y-r-19
        options.push({s,tx,ty,marker:false})
      }else{
        // Invisible cities get only a numbered bearing, never a label
        // projected through the back of the globe. Click to set a course.
        let dx=z?u:dot(s.p,right),dy=z?v:-dot(s.p,axes())
        if(Math.hypot(dx,dy)<1e-8)dy=-1
        const reach=Math.max(Math.abs(dx)/(midX-40),Math.abs(dy)/Math.max(1,midY-top))
        options.push({s,tx:midX+dx/reach,ty:midY+dy/reach,marker:true,angle:Math.atan2(dy,dx)})
      }
    }
    const fits=(x,y,r)=>x>=r+6&&x<W-r-6&&y>=top&&y<=bottom&&
      !used.some(([a,b,d,w=d])=>Math.abs(x-a)<w+r+4&&Math.abs(y-b)<d+17)
    options.sort((a,b)=>Number(a.marker)-Number(b.marker))
    for(const {s,tx,ty,marker,angle} of options){
      const half=s.pad?Math.min(118,69+s.name.length*3.7):marker?25:Math.min(69,25+s.name.length*4.4)
      let x=Math.max(half+10,Math.min(W-half-10,tx))
      let y=Math.max(top,Math.min(ty,bottom))
      const offsets=[0,-1,1,-2,2,-3,3,-4,4,-5,5]
      const horizontal=marker&&(y===top||y===bottom)
      search: for(const i of offsets)for(const j of offsets){
        const xx=x+(horizontal?j:i)*(2*half+7),yy=y+(horizontal?i:j)*36
        if(fits(xx,yy,half)){x=xx;y=yy;break search}
      }
      used.push([x,y,16,half])
      if(s.pad){
        padButton.style.left=x+'px'
        padButton.style.top=y+'px'
        continue
      }
      s.button.hidden=marker;s.arrow.hidden=!marker
      const button=marker?s.arrow:s.button
      const docked=s.id===read(F.DOCKED)
      const key=[marker,docked,goal===s.id,visited,job,Math.round(distance(pos,s.p))].join('/')
      if(s.last!==key){
        s.last=key
        s.caption=button.title=(docked?'Войти в порт · ':'Лететь · ')+s.name+
          ' · '+s.condition+(docked?'':' · '+Math.round(distance(pos,s.p)))+(visited&(1<<s.id)?' · Посещён':'')
        button.setAttribute('aria-label',button.title)
        const text=(job===s.uid?'◆ ':'')+s.name
        s.button.innerHTML='<i>'+(s.id+1)+'</i>'+text
        s.arrow.innerHTML='<i>'+(s.id+1)+'</i>'
        button.className=job===s.uid?'contract':s.id===goal?'target':''
      }
      if(marker)button.style.cssText='--bearing:'+angle+'rad;'
      button.style.left=x+'px';button.style.top=y+'px'
    }
    patrol.labels(used)
  }
  function journalLinks(){
    return '<strong>'+here()+' · '+climates[read(F.GROUND_KIND)]+'</strong>'+
      '<p>Потяните глобус для вращения. Колесо меняет высоту. M показывает всю планету, Home возвращает к кораблю.</p>'+
      '<p>Стрелки показывают направление к дальним портам. Нажмите номер поселения для полёта. По прибытии нажмите D.</p>'+
      '<button data-chart="overview">Вся планета · M</button>'+
      sites.map(s=>'<button data-town="'+s.id+'">'+(s.id+1)+' · '+s.name+
        '<span>'+(s.id===read(F.DOCKED)?'В порт':flightTime(forecast(s.id,F.DURATION))+' →')+'</span></button>').join('')+
      '<button data-chart="orbit">'+ascentLabel()+' · G</button>'
  }
  return {reset,status,change,go:id=>choose(id),track,overview,world,pick,plot,labels,journalLinks,project,remaining,draw,
    position,destination,distance,name,station,satellite,planetOf,portName,local,
    get active(){return planet>=0},get planet(){return planet},get sites(){return sites},camera:localCamera}
}

// Browsers use different argument stack limits. A saved world may include
// a full surface encounter in addition to the orbital and campaign state.
function encodeSnapshot(data){
  let bytes=''
  for(let i=0;i<data.length;i+=8192)bytes+=String.fromCharCode(...data.subarray(i,i+8192))
  return btoa(bytes)
}
