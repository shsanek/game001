const $=id=>document.getElementById(id)
const canvas=$('scene')
// Keep the compiled module for previews. The decoded bytes are temporary.
function loadModule(){
  const data=atob('__WASM__')
  const bytes=new Uint8Array(data.length)
  for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
  return new WebAssembly.Module(bytes)
}
const flightModule=loadModule()
const game=new WebAssembly.Instance(flightModule).exports
const gpu=renderer(canvas,game)
// Keep the isolated stage-09 voyage and its existing saves accessible.
const campaign=globalThis.location?.hash!=='#trial'
const legacy=globalThis.location?.hash==='#legacy'
const campaignMode=legacy?F.CAMPAIGN:F.GALAXY
const saveKey=legacy?'astera.campaign':'astera.stellar'
const randomWorld=()=>globalThis.crypto?.getRandomValues(new Uint32Array(1))[0]??Math.floor(Math.random()*4294967296)
game.start(42,campaign?campaignMode:F.ORBIT)

const read=key=>game.readGame(F.GAME,0,key)
const ship=key=>game.readGame(F.SHIP,0,key)
const craft=()=>[ship(F.SHIP_X),ship(F.SHIP_Z)]
const goal=()=>[ship(F.GOAL_X),ship(F.GOAL_Z)]
const flightCamera=orbitCamera(read(F.SYSTEMS)>0?{
  fit:(w,h)=>Math.min(w/45,h/33),min:.1,max:6
}:{})
let camera=flightCamera,tactical=null,automatic=null,tacticalTime=0
const names=['Альта','Зенит','Вега','Мира','Кассия','Таласса','Киль','Аврора','Рея']
const ports=Array.from({length:read(F.TILES)},(_,id)=>{
  const tile=k=>game.readGame(F.TILE,id,k)
  const label=document.createElement('span')
  names[id]??='Порт '+(id+1)
  label.innerHTML='<i>'+(id+1)+'</i>'+names[id]
  $('marks').append(label)
  return {id,x:tile(F.X),z:tile(F.Z),r:tile(F.RADIUS),label,station:!!tile(F.STATION)}
})

const chart=sectorChart()
const maps=trainingMaps()
const journey=campaign?campaignState():voyageState()
const patrol=interception()
const roster=crewScreen()
const atlas=starAtlas()
const ground=surfaceChart()
let W,H,hover=-1,drag=null,spin=0,follow=true,clock=0,revision=-1,toast
const menu=campaign&&!legacy?titleScreen():null
function note(text,inLog=false){
  $('message').classList.toggle('logged',inLog)
  $('message').textContent=text
  clearTimeout(toast)
  toast=setTimeout(()=>$('message').textContent='',2500)
}
function update(){
  if(campaign)journey.status()
  ground.status()
  if(!atlas.active){
    if(!ground.active)chart.update()
    patrol.update()
  }
  const id=ship(F.GOAL_ID),moving=ship(F.UNDERWAY),paused=ship(F.PAUSED)
  const [x,z]=craft(),[gx,gz]=goal()
  const pending=journey.pending()
  let title=pending?'Встреча в рейсе':paused?'Пауза':moving?'В полёте':id>=0?'На орбите':'Свободный полёт'
  const first=campaign&&journey.first()
  if(first)title='Начало рейса'
  if(ground.active&&!pending&&!moving)title=id>=0?'В порту':paused?'Пауза':'Над поверхностью'
  if(campaign&&!legacy&&!ground.active&&!pending&&paused&&!moving&&id>=0)title='На орбите'
  if(id>=0)title+=' · '+ground.name(id)
  else if(ground.active&&!pending&&!moving&&game.readGame(F.JOB,-1,F.JOB_ACTION)===F.JOB_LAND)title='У места высадки'
  const remaining=ground.active?ground.remaining():Math.hypot(gx-x,gz-z)
  const ended=campaign&&!pending&&!read(F.ROSTER_COUNT)
  if(ended)title='Экипаж потерян'
  const detail=ended?'Новая кампания в журнале':pending?'До конца боя':moving?
    campaign&&!legacy?courseForecast():'До цели '+remaining.toFixed(1).replace('.',','):ground.active?id>0?'G · К столице для взлёта':'M · Глобус   Home · К кораблю':''
  if(atlas.active)atlas.status()
  else{
    if($('course').textContent!==title)$('course').textContent=title
    if($('status').textContent!==detail)$('status').textContent=detail
  }
  if(revision===read(F.REVISION))return
  revision=read(F.REVISION)
  $('count').textContent=revision
  let journal='<section class="recordHeading"><strong>Бортовой журнал</strong><button data-chart="close" aria-label="Закрыть журнал">×</button></section>'+chart.findings()+
    '<details class="voyageLog"><summary>История полётов</summary>'
  for(let i=0;i<read(F.RECORDS);i++){
    const log=key=>game.readGame(F.LOG,i,key)
    const target=atlas.logTitle(log)||names[log(F.TARGET)]||log(F.VALUE).toFixed(1)+' / '+log(F.EXTRA).toFixed(1)
    const event=log(F.EVENT)===F.DEPARTED_SYSTEM?'Вылет':log(F.EVENT)===F.REACHED_SYSTEM?'Прибытие':log(F.EVENT)===F.STARTED?'Старт':log(F.EVENT)===F.ARRIVED?'Прибытие':'Курс'
    journal+='<div><span>'+String(log(F.SEQUENCE)).padStart(2,'0')+'</span>'+
      event+'<b>'+target+'</b></div>'
  }
  $('records').innerHTML=journal+'</details>'
}
function pause(){
  if(atlas.planning)return
  if(journey.pending())return journey.resume()
  journal(false)
  const pause=!ship(F.PAUSED)
  if(!game.act(F.PAUSE_FLIGHT,+pause,0,0))return
  if(campaign)journey.pauseChanged()
  $('pause').setAttribute('aria-pressed',String(pause))
  $('pause').setAttribute('aria-label',pause?'Продолжить полёт':'Пауза')
  update()
}
function visible([x,y]){return x>=0 && y>=0 && x<=W && y<=H}
function choose(id,u,v){
  if(tactical)return !automatic.running()&&tactical.select(id)
  if(atlas.active)return atlas.select(id)
  if(journey.pending())return note('Завершите бой, чтобы сменить курс.')
  journal(false)
  if(u!=null&&patrol.choose(u,v))return
  if(ground.active)return ground.plot(id,u,v)
  if(u!=null&&chart.choose(u,v))return
  if(id>=0){
    if(campaign&&read(F.DOCKED)===id)return journey.dock()
    if(!game.act(F.SELECT,id,0,0))return
  }else{
    const [x,z]=camera.world(u,v)
    if(!game.act(F.COURSE,Math.round(x*1000),Math.round(z*1000),0))return
  }
  if(campaign)return journey.changeCourse()
  follow=visible(camera.project(...craft()))
  update()
}
function home(){
  spin=0;hover=-1
  if(tactical){
    if(tactical.wide&&tactical.overview())return tactical.locate()
    if(camera.showMap)return camera.showMap()
    return camera.home(0,-.1)
  }
  if(atlas.flying)return atlas.fit()
  atlas.close()
  const [x,z]=craft()
  camera.home(x,z)
  if(!ground.active&&atlas.enabled&&Math.abs(Math.hypot(x,z)-12)<.001){
    // Align the approach to each sun, even when the generated entry rotates.
    camera.home(.57*x,.57*z)
    const star=read(F.SYSTEM_ID)
    const lean=star?((star%2?-1:1)*(.18+.05*star)):-.1
    camera.rotate(Math.atan2(x,z)+lean)
  }
  follow=true
}
function resize(){
  W=innerWidth;H=innerHeight
  flightCamera.resize(W,H)
  ground.camera.resize(W,H)
  atlas.fit()
  if(tactical)camera.resize(W,H)
  gpu.resize(W,H)
  if(menu?.active)return menu.draw()
  if(roster.open())gpu.paint(0)
}
function pick(u,v){
  if(tactical)return tactical.pick(u,v)
  if(atlas.active)return atlas.pick(u,v)
  if(ground.active)return ground.pick(u,v)
  for(const p of ports){
    const [x,y]=camera.project(p.x,p.z)
    if(Math.hypot(x-u,(y-v)/(p.station?.82:1))<=p.r*camera.zoom)return p.id
    if(!p.label.hidden && Math.abs(x-u)<38 && Math.abs(p.caption-v)<12)return p.id
  }
  return -1
}
function labels(){
  const [px,py]=camera.project(...craft()),[gx,gy]=camera.project(...goal())
  $('home').classList.toggle('away',!visible([px,py]))
  const target=ship(F.GOAL_ID)
  const used=[[px,py,Math.max(14,camera.zoom*1.3)],[gx,gy,14]]
  if(atlas.enabled)used.push([...camera.project(0,0),game.readGame(F.SYSTEM,read(F.SYSTEM_ID),F.RADIUS)*camera.zoom])
  for(const p of ports){
    const [x,y]=camera.project(p.x,p.z)
    const r=p.r*camera.zoom
    used.push([x,y,r])
    p.u=x;p.v=y
  }
  for(const p of ports){
    const x=p.u,y=p.v
    const r=p.r*camera.zoom
    const active=p.id===target||p.id===hover
    const limit=H-(W<586?146:92)
    const candidates=[y+r+18,y-r-18,y+r+32,y-r-32]
    const b=candidates.find(v=>v>90 && v<limit &&
      !used.some(([a,b,d,width=d])=>Math.abs(x-a)<width+39 && Math.abs(v-b)<d+13))
    p.label.hidden=(!active && r<4)||!b||x<44||x>W-44||y<0||y>H
    if(p.label.hidden)continue
    used.push([x,b,13,39])
    p.caption=b
    p.label.className=p.id===target?'target':p.id===hover?'hot':''
    p.label.style.left=x+'px'
    p.label.style.top=b+'px'
  }
  patrol.labels(used)
  chart.labels(used)
}
let lastFieldView
function paint(){
  if(menu?.active)return menu.draw()
  if(roster.open())return gpu.paint(0)
  if(tactical){
    const t=tactical.entry
    $('skipLanding').hidden=!t
    document.body.classList.toggle('landing',!!t)
    if(tactical.wide){
      // A gesture or automatic camera cut invalidates the last pointer hit.
      const current=camera.view
      if(lastFieldView&&current.some((v,i)=>v!==lastFieldView[i]))hover=-1
      lastFieldView=current
      tactical.tracker()
    }
    if(!t&&!automatic.running())tactical.hover(hover)
    return gpu.paint(tactical.draw(tacticalTime%3600,hover))
  }
  atlas.sync()
  if(!atlas.active&&!ground.active)labels()
  update()
  // The port owns a cached, full-frame copy of the diorama.
  if(!legacy&&$('portPanel').open)return
  const seconds=legacy?read(F.WORLD_TICKS)/60:clock
  if(atlas.active)return atlas.paint(seconds%3600)
  if(ground.active){
    const count=ground.draw(seconds%3600)
    ground.labels()
    return gpu.paint(count)
  }
  gpu.paint(game.draw(...camera.view,seconds%3600,hover,...craft()))
}
let last,steps=0
function animate(now){
  if(menu?.active){
    last=undefined
    menu.draw(now)
    requestAnimationFrame(animate)
    return
  }
  if(roster.open()){
    last=undefined
    requestAnimationFrame(animate)
    return
  }
  const elapsed=(now-(last??now))*.001
  const dt=Math.min(.15,elapsed)
  last=now
  if(tactical){
    tacticalTime+=dt
    tactical.tickEntry(elapsed,automatic.rate)
    if(!tactical.entry&&!$('shuttleManifest').open&&!$('scrapList').open&&!maps.open()&&$('retreatPrompt').hidden&&!$('fightGuide').open&&$('fightMenu').hidden){
      const ended=!drag&&tactical.tickEnd(dt)
      automatic.tick(ended?0:dt)
    }
  }
  else if(!document.hidden&&!atlas.planning&&!journey.pending()&&!(campaign?read(F.WORLD_STOPPED):ship(F.PAUSED))){
    // Wall time only schedules integer campaign ticks. Drawing and camera
    // motion keep their own scale so acceleration does not flash effects.
    clock+=dt
    steps+=dt*60*(campaign?journey.rate:1)
    const ticks=Math.floor(steps)
    steps-=ticks
    if(ticks && (campaign||ship(F.UNDERWAY))){
      const moving=ship(F.UNDERWAY)
      game.act(F.ADVANCE,ticks,0,0)
      if(campaign){
        if(!legacy&&moving&&!ship(F.UNDERWAY)&&!atlas.active){
          steps=0
          journey.arrived()
        }else journey.checkpoint()
      }
      if(moving&&!atlas.active&&follow&&!drag&&!ground.active)camera.follow(...craft())
    }
  }
  if(ground.active&&!tactical)ground.track(dt)
  if(spin){
    const step=Math.abs(spin)<.003?spin:spin*(1-Math.exp(-dt*12))
    camera.rotate(camera.angle+step)
    spin-=step
  }
  paint()
  requestAnimationFrame(animate)
}
function snapshot(){
  paint()
  canvas.toBlob(blob=>{
    if(!blob){note('Не удалось создать кадр');return}
    const link=document.createElement('a')
    link.href=URL.createObjectURL(blob)
    link.download='astera-'+read(F.REVISION)+'.png'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  })
}
function journal(show=$('records').hidden){
  if(campaign&&!tactical&&!roster.open()){
    game.act(F.DIALOGUE,+(show||atlas.planning),0,0)
    if(show){
      if(ground.active&&jobUsesPad(key=>game.readGame(F.JOB,-1,key))){revision=-1;update()}
      journey.save()
    }
  }
  $('records').hidden=!show
  $('journal').setAttribute('aria-expanded',String(show))
}
const orbitLabel=canvas.getAttribute('aria-label')
function switchScene(prepared,resuming=false){
  mapOptions(false)
  if(!tactical&&atlas.active&&!menu?.practice)return
  drag=null;hover=-1;spin=0;last=undefined
  clearTimeout(toast);$('message').textContent=''
  journal(false)
  if(tactical){
    if(!tactical.close())return note('Не удалось восстановить рейс')
    tactical=automatic=null
    $('battleResult').hidden=true
    camera=ground.active?ground.camera:flightCamera
    chart.show(true)
    revision=-1
    if(menu?.practice)menu.finishPractice()
    else if(menu&&hullStatus(F.HULL_HP)===0)menu.show()
    else update()
  }else{
    if(campaign&&!prepared&&!menu?.practice&&journey.pending())return journey.resume()
    if(campaign&&!prepared&&!menu?.practice)journey.save()
    chart.show(false)
    tacticalTime=0
    tactical=trainingScene(W,H,prepared,roster,atlas.enabled,resuming)
    camera=tactical.camera
    automatic=automaticTurns(tactical)
  }
  document.body.classList.toggle('training',!!tactical)
  $('fightTitle').hidden=!menu||!tactical
  if(tactical)maps.refresh()
  else canvas.setAttribute('aria-label',ground.active?'Карта поверхности. Выберите точку полёта или поселение.':orbitLabel)
  $('followTurn').hidden=true
  document.body.classList.toggle('wideField',!!tactical?.wide)
  $('home').classList.remove('away')
  $('home').title=tactical?'Показать поле (Home)':'Вернуться к кораблю (Home)'
  $('home').setAttribute('aria-label',$('home').title)
  paint()
}
$('training').onclick=$('resume').onclick=()=>switchScene()
$('prev').onclick=()=>tactical.cycle(-1)
$('next').onclick=()=>tactical.cycle(1)
$('focusUnit').onclick=()=>tactical.focus()
$('acting').onclick=()=>tactical.focus(read(F.ACTIVE))
$('followTurn').onclick=()=>tactical.locate()
$('restart').onclick=()=>{
  if(automatic.running())automatic.hold()
  tactical.restart()
  camera=tactical.camera
  if(!read(F.REVISION))automatic=automaticTurns(tactical)
}
$('results').onclick=()=>tactical.showJournal()
$('wait').onclick=()=>tactical.advance(F.WAIT)
$('endTurn').onclick=()=>automatic.running()?$('autoPause').onclick():tactical.advance(F.END_TURN)
$('move').onclick=()=>automatic.running()?$('autoNext').onclick():tactical.move()
$('queue').onclick=e=>{
  const button=e.target.closest('button[data-unit]')
  if(button)tactical.focus(Number(button.dataset.unit))
}
$('queue').onpointerover=$('queue').onfocusin=e=>{
  const b=e.target.closest('button[data-unit]')
  if(b&&!b.disabled)hover=game.readGame(F.UNIT,Number(b.dataset.unit),F.CELL)
}
$('queue').onpointerleave=$('queue').onfocusout=()=>hover=-1
$('journal').onclick=()=>journal()
$('overview').onclick=chart.overview
$('snap').onclick=$('extraShot').onclick=snapshot
function mapOptions(show){
  $('mapOptionsMenu').hidden=!show
  $('mapMore').setAttribute('aria-expanded',String(show))
}
$('mapMore').onclick=()=>{
  journal(false)
  mapOptions($('mapOptionsMenu').hidden)
}
addEventListener('pointerdown',e=>{
  if(!$('mapOptionsMenu').hidden&&!e.target.closest('#mapOptionsMenu,#mapMore'))mapOptions(false)
  if(tactical&&!$('fightMenu').hidden&&!e.target.closest('#fightOptions,#fightMenu'))tactical.options(false)
})
$('fightMenu').addEventListener('click',e=>{
  if(e.target.closest('button')&&!e.target.closest('#restart'))tactical?.options(false)
})
$('mapOptionsMenu').addEventListener('click',()=>mapOptions(false))
$('left').onclick=()=>spin-=Math.PI/6
$('right').onclick=()=>spin+=Math.PI/6
$('in').onclick=()=>camera.scale(1.25)
$('out').onclick=()=>camera.scale(.8)
$('home').onclick=home
function viewFloor(level){
  drag?.cancel()
  hover=-1
  tactical?.viewFloor(level)
}
$('mineFloor').onclick=()=>viewFloor(0)
$('catwalk').onclick=()=>viewFloor(1)
$('towerLow').onclick=()=>viewFloor(0)
$('towerMid').onclick=()=>viewFloor(1)
$('towerHigh').onclick=()=>viewFloor(2)
$('pause').onclick=pause
canvas.onwheel=e=>{
  e.preventDefault()
  if(atlas.active)return
  tactical?.skipEntry()
  drag?.cancel();hover=-1
  if(!tactical&&!ground.active)follow=false
  const units=e.deltaMode?18:1
  const anchor=ground.active&&!tactical&&follow&&ship(F.UNDERWAY)?ground.project(ground.position()):[e.clientX,e.clientY]
  camera.scale(Math.exp(-Math.max(-240,Math.min(240,e.deltaY*units))*.002),...anchor)
}
canvas.onpointerdown=e=>{
  tactical?.skipEntry()
  tactical?.stopMarch()
  journal(false)
  tactical?.showJournal(false)
  tactical?.hideStatus()
  if(drag){drag.cancel();return}
  drag=gesture(e);hover=-1
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  const {clientX:x,clientY:y}=e
  if(drag && drag.id===e.pointerId){
    const delta=drag.move(x,y)
    if(delta&&!atlas.active){
      if(!tactical)follow=false
      if(delta.rotate)camera.rotate(camera.angle+delta.dx*.009)
      else camera.pan(delta.dx,delta.dy)
    }
  }
  hover=drag||tactical?.entry?-1:pick(x,y)
  canvas.style.cursor=drag?'grabbing':hover!==-1?'pointer':'crosshair'
}
canvas.onpointerup=e=>{
  if(!drag||drag.id!==e.pointerId)return
  const {clientX:x,clientY:y}=e
  if(drag.click(x,y))choose(pick(x,y),x,y)
  else if(drag.rightClick(x,y))tactical?.orders.cancel()
  drag=null
  canvas.style.cursor='crosshair'
}
canvas.onpointercancel=canvas.onlostpointercapture=e=>{
  if(e.pointerId===drag?.id)drag=null
}
canvas.onpointerleave=()=>hover=-1
canvas.oncontextmenu=e=>e.preventDefault()
// A pointer click must not redirect the next Space/Enter shortcut to a
// previously clicked command. Keyboard users keep native button activation.
// Also catch native button activation without swallowing the first command.
addEventListener('click',e=>{
  tactical?.skipEntry()
  if(e?.target&&!e.target.closest?.('#march,#autoSpeed'))tactical?.stopMarch()
},true)
addEventListener('click',e=>{
  if(e.detail)e.target.closest('button')?.blur()
})
addEventListener('keydown',e=>{
  if(menu?.active)return menu.key(e)
  tactical?.skipEntry()
  if(e.metaKey||e.ctrlKey||e.altKey)return
  const key=e.code
  if(tactical&&($('shuttleManifest').open||$('scrapList').open))return
  if(tactical&&$('marchPrompt').open){
    if(key==='Escape'){e.preventDefault();$('marchCancel').onclick()}
    return
  }
  if(tactical&&!['KeyY','KeyG','Tab','ShiftLeft','ShiftRight'].includes(key)&&tactical.stopMarch()){
    e.preventDefault()
    return
  }
  if(!$('mapOptionsMenu').hidden&&!['Tab','Space','Enter'].includes(key)){
    mapOptions(false)
    if(key==='Escape')return $('mapMore').focus()
  }
  if($('shipDesk').open)return
  if(key==='KeyB'&&$('portPanel').open&&!$('portShip').hidden){
    e.preventDefault()
    if(!e.repeat)$('portShip').onclick()
    return
  }
  if((key==='KeyC'||key==='KeyI')&&($('portPanel').open||patrol.open())){
    e.preventDefault()
    if(!e.repeat)$(patrol.open()?'boardingCrew':'portCrew').onclick()
    return
  }
  if(maps.open()||patrol.open()||campaign&&journey.open())return // Native dialog handles Tab, Enter and Escape.
  if(roster.open())return roster.key(e)
  if(tactical&&read(F.OUTCOME)){
    if(key==='KeyC'||key==='KeyJ'||key==='Escape'){
      e.preventDefault()
      if(!e.repeat){
        if(key==='KeyC'&&!$('toCrew').hidden)$('toCrew').onclick()
        else if(key==='KeyJ')$('results').onclick()
        else if(!$('battleLog').hidden)tactical.showJournal(false)
        else switchScene()
      }
    }
    return
  }
  if(tactical&&!$('retreatPrompt').hidden){
    if(e.code==='Escape'){e.preventDefault();tactical.dismissRetreat()}
    return
  }
  if(tactical&&$('fightGuide').open){
    if(key==='KeyH'||key==='Escape'){
      e.preventDefault()
      if(!e.repeat)$('closeGuide').onclick()
    }
    return
  }
  if(tactical&&!$('fightMenu').hidden){
    if(key==='Escape'){e.preventDefault();tactical.options(false)}
    return
  }
  if(tactical&&tactical.gear.key(e))return
  if(tactical&&key==='KeyM'){
    e.preventDefault()
    if(!e.repeat)$('chooseMap').onclick()
    return
  }
  if((key==='Space'||key==='Enter')&&e.target.matches?.('button:focus-visible,summary:focus-visible')){
    if(e.repeat)e.preventDefault()
    return
  }
  if(tactical&&(!$('battleLog').hidden||!$('statusPanel').hidden)&&
      !['KeyS','KeyJ','KeyH','Escape'].includes(key))return
  if(tactical&&!$('floorControls').hidden&&['PageUp','PageDown'].includes(key)){
    e.preventDefault()
    if(!e.repeat)viewFloor(read(F.URBAN_KIND)===7?
      read(F.CAMERA_FLOOR)+(key==='PageUp'?1:-1):key==='PageUp'?1:0)
    return
  }
  if(tactical&&e.shiftKey){
    const direction=['KeyD','KeyC','KeyZ','KeyA','KeyQ','KeyE'].indexOf(key)
    if(direction>=0){
      e.preventDefault()
      drag?.cancel();hover=-1
      e.target.blur?.()
      return tactical.neighbor(direction)
    }
  }
  if(!tactical&&campaign&&!legacy&&key==='KeyY'){
    e.preventDefault()
    if(!e.repeat)$('flightRate').onclick()
    return
  }
  if(!tactical&&atlas.active){
    if(key==='Escape'&&!$('records').hidden)return journal(false)
    if(key==='Enter'){e.preventDefault();if(!e.repeat)atlas.depart();return}
    if(key==='Escape'){e.preventDefault();if(!e.repeat)home();return}
    if(!/^Digit[1-7]$/.test(key)&&!['Home','KeyM','KeyG','Space','KeyJ','KeyC','KeyI','KeyP','KeyB'].includes(key))return
  }
  if(tactical&&/^(Digit|Numpad)[0-9]$/.test(key)){
    e.preventDefault()
    if(e.repeat)return
    const n=Number(key.at(-1))
    e.target.blur?.()
    if(e.shiftKey)return tactical.focus((n||10)-1)
    drag?.cancel();hover=-1
    return tactical.orders.pick(n)
  }
  if(!tactical&&/^Digit[1-9]$/.test(key))return choose(Number(key.at(-1))-1)
  function pan(x,y){if(!tactical)follow=false;camera.pan(x,y)}
  const sceneKeys=tactical?{Escape:()=>tactical.dismissRetreat()||tactical.hideStatus()||
      ($('battleLog').hidden?(tactical.orders.cancel()||switchScene()):tactical.showJournal(false)),
    KeyV:()=>{if(!$('scrapAct').hidden&&!$('scrapAct').disabled)$('scrapAct').onclick()},
    KeyG:$('march').onclick,KeyU:tactical.orders.choosePipe,KeyR:()=>tactical.orders.pick(10),KeyS:tactical.showStatus,
    KeyJ:$('results').onclick,KeyF:tactical.locate,
    KeyY:$('autoSpeed').onclick,KeyH:$('fightHelp').onclick,KeyN:()=>tactical.nextTarget(e.shiftKey?-1:1),
    KeyW:$('wait').onclick,Space:$('endTurn').onclick,Enter:$('move').onclick,
    BracketLeft:$('prev').onclick,BracketRight:$('next').onclick}:
    {Space:pause,KeyB:()=>!$('shipOpen').hidden&&$('shipOpen').onclick(),KeyJ:()=>journal(),KeyC:roster.show,KeyI:()=>roster.show(undefined,{equipment:true}),
      KeyM:chart.overview,KeyG:ground.active?ground.change:atlas.toggle,KeyL:ground.change,KeyD:()=>campaign&&journey.dock(),Escape:()=>menu&&$('records').hidden?menu.show():journal(false)}
  const actions={...sceneKeys,KeyT:switchScene,Home:home,KeyQ:$('left').onclick,KeyE:$('right').onclick,
    Equal:$('in').onclick,Minus:$('out').onclick,KeyP:snapshot,
    ArrowUp:()=>pan(0,45),ArrowDown:()=>pan(0,-45),
    ArrowLeft:()=>pan(45,0),ArrowRight:()=>pan(-45,0)}
  if(actions[key]){
    e.preventDefault()
    drag?.cancel();hover=-1
    if(tactical&&['KeyN','BracketLeft','BracketRight'].includes(key))e.target.blur?.()
    if(!e.repeat||key.startsWith('Arrow'))actions[key]()
  }
})
addEventListener('resize',resize)
canvas.onwebglcontextlost=e=>{e.preventDefault();$('error').textContent='Связь с WebGL потеряна. Обновите вкладку.'}
journey.load();resize();atlas.reset();home()
if(menu)menu.show()
else update()
requestAnimationFrame(animate)
