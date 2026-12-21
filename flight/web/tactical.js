// Home fits both the field and the two HUD rows at each edge.
function dockCamera(width,height){
  function fit(w,h){
    const padding=Math.max(16,Math.min(w*.03,42))
    const hud=w<=585?410:w<=850?346:326
    return Math.max(1,Math.min((w-2*padding)/23.85,Math.max(h*.4,h-2*padding-hud)/12))
  }
  const camera=orbitCamera({fit,min:.6,max:5,limitX:11,limitZ:6.25})
  camera.resize(width,height)
  camera.home(0,-.1)
  return camera
}
// Home fits all playable centres, including the front edge under the HUD.
// A fresh battle starts closer, with space to see ahead of the formation.
function fieldCamera(width,height,cols,rows,party){
  const halfX=(cols-1)*Math.sqrt(3)/2+.44,halfZ=(rows-1)*.75
  function fit(w,h){
    const space=Math.max(h*.34,h-(w<586?458:w<=850?384:426))
    return Math.max(1,Math.min(w*.93/(2*halfX+2),space/(1.56*halfZ+3.3)))
  }
  const camera=orbitCamera({fit,min:.67,max:11,limitX:halfX,limitZ:halfZ})
  camera.resize(width,height)
  function detail(){
    const [w,h]=camera.view
    const vertical=Math.max(h*.35,h-(w<586?414:322))
    return Math.max(1,Math.min(w/15.8,vertical/(party>4?9.27:7.64)))/fit(w,h)
  }
  function formation(x,z){
    camera.home(x,z)
    camera.scale(detail())
    const [w,h]=camera.view
    camera.pan(-Math.min(w*.17,4.4*camera.zoom),-Math.min(18,h*.026))
  }
  function centre(cell,closer=false){
    const [w,h]=camera.view
    if(closer&&camera.ratio<detail()*.68)camera.scale(detail()/camera.ratio)
    const u=game.projectHex(cell,F.X,...camera.view)
    const v=game.projectHex(cell,F.Y,...camera.view)
    camera.pan(w/2-u,h*.466+camera.zoom*.38-v)
  }
  return Object.assign(camera,{formation,centre})
}
// The navigation chart grows with the squad's actual observations. Only
// the chart scale changes on discovery. Keep the current shot, including
// an in-progress glide, untouched until Home or a manual zoom.
function districtCamera(width,height,party){
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  let chart=[],squad=[],bounds,lift=0
  const camera=orbitCamera({fit:(w,h)=>Math.min(w/24,h/16),min:.04,max:5})
  const {home,scale,rotate,pan,resize}=camera
  function survey(cells){
    const floor=read(F.URBAN_KIND)===7?read(F.CAMERA_FLOOR):-1
    lift=0
    squad=floor<0?cells:cells.filter(i=>tile(i,F.STOREY)===floor)
    chart=[]
    let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
    const n=read(F.TILES)
    for(let i=0;i<n;i++)if(tile(i,F.EXPLORED)&&tile(i,F.DISTRICT_PART)!==F.LOT_VOID){
      if(floor>=0){
        if(tile(i,F.STOREY)!==floor)continue
        lift=tile(i,F.Y)*.626
      }
      const x=tile(i,F.X),z=tile(i,F.Z)
      x0=Math.min(x,x0);x1=Math.max(x,x1)
      z0=Math.min(z,z0);z1=Math.max(z,z1)
      chart.push(i)
    }
    if(chart.length)bounds={x:(x0+x1)/2,z:(z0+z1)/2,dx:x1-x0,dz:z1-z0}
  }
  function frame(){
    const [w,h]=camera.view
    const top=Math.min(h*.22,w<=585?127:80)
    const foot=h-Math.min(h*.36,w<=585?209:w<=850?144:159)
    const space=foot-top
    const detail=Math.max(1,Math.min(w/16.8,space/(party>4?9.72:9.44)))
    const map=bounds?Math.min(detail*.69,(w-78)/(bounds.dx+3.4),space/(bounds.dz*.78+4.4)):detail
    return {w,h,top,foot,mid:(top+foot)/2,detail,map}
  }
  function overview(){
    if(!bounds||camera.angle!==0)return false
    const {w,mid,map}=frame(),[u,v]=camera.project(bounds.x,bounds.z)
    return Math.abs(camera.zoom-map)<.01&&Math.abs(u-w/2)<.1&&Math.abs(v-mid-map*(.54+lift))<.1
  }
  function showMap(){
    if(!bounds)return
    const {h,mid,map}=frame()
    home(bounds.x,bounds.z)
    scale(map/camera.zoom)
    pan(0,mid+(.54+lift)*map-h*.4875)
  }
  function formation(x,z){
    const {w,h,mid,detail}=frame()
    home(x,z)
    scale(detail/camera.zoom)
    rotate(-.21)
    pan(-Math.min(w*.16,3.54*detail),mid+.43*detail-h*.4875)
  }
  function centre(cell,closer=false){
    const {w,mid,detail}=frame()
    if(closer&&camera.zoom<detail*.83)scale(detail/camera.zoom)
    const u=game.projectHex(cell,F.X,...camera.view)
    const v=game.projectHex(cell,F.Y,...camera.view)
    pan(w/2-u,mid+camera.zoom*.48-v)
  }
  // At overview distances keep the squad inside the playable frame.
  // Close in, the player can retrace the route as far as the last room
  // they saw. The anchor must be an actual cell, even on a U-shaped map.
  function bound(){
    const {w,top,foot,map}=frame()
    const wide=camera.zoom<=map*1.12
    const padX=w*(wide ? .24 : .12),padY=(foot-top)*(wide ? .25 : .14)
    let dx=0,dy=0,best=Infinity
    const view=camera.view
    for(const id of wide&&squad.length?squad:chart){
      const u=game.projectHex(id,F.X,...view)
      const v=game.projectHex(id,F.Y,...view)-camera.zoom*.44
      const a=Math.max(padX,Math.min(w-padX,u))-u
      const b=Math.max(top+padY,Math.min(foot-padY,v))-v
      const d=a*a+b*b
      if(d===0)return
      if(d<best){best=d;dx=a;dy=b}
    }
    if(dx||dy)pan(dx,dy)
  }
  function magnify(f,u,v){
    const {map,detail}=frame()
    const next=Math.max(.74*map,Math.min(detail*3.4,camera.zoom*f))
    scale(next/camera.zoom,u,v)
    bound()
  }
  resize(width,height)
  return Object.assign(camera,{formation,centre,survey,overview,showMap,
    pan(dx,dy){pan(dx,dy);bound()},scale:magnify,rotate(a){rotate(a);bound()},
    resize(w,h){if(overview()){resize(w,h);showMap()}else{resize(w,h);magnify(1)}}})
}
// A separate shot, never fed into selection, panning or saved camera state.
// The dock's centre, magnification and bearing are all restored at the cut.
function boardingView([w,h,x,z,zoom,yaw],seconds,wide=false){
  function ease(t){
    t=Math.min(1,Math.max(0,t))
    return t*t*(3-2*t)
  }
  if(wide){
    // Cut back to the crew while the boarders are still in the approach
    // lane. Never fly across concealed ranks or track them after the cut.
    const u=ease((seconds-.16)/1.52)
    return [w,h,26.84-4.9*u,-.24,Math.min(w/9.3,h/8.2)*(1-.26*u),-1.29+.53*u]
  }
  const pull=1-ease((seconds-.54)/1.94)
  const close=1-ease((seconds-.38)/1.85)
  const pan=12.8-2.72*ease(seconds/1.26)
  const available=Math.max(h*.4,h-(w<850?346:326))
  const size=Math.min(3.2,available/(5.3*zoom))
  return [w,h,x+(pan-x)*pull,z+(-.16-z)*pull,
          zoom*Math.pow(size,close),yaw+(-1.28-yaw)*close]
}
// Follow the airlock down, then widen to the actual formation. The shot
// uses its own transform so skipping restores the exact playable camera.
function landingView([w,h,x,z,zoom,yaw],seconds,[doorX,doorZ],district=false,aboard=false){
  const ease=(a,b)=>{
    const u=Math.min(1,Math.max(0,(seconds-a)/(b-a)))
    return u*u*(3-2*u)
  }
  // The door opens immediately on a ship. On the surface hold on the
  // shuttle until the ramp is down, then travel with the disembarking file.
  const pull=ease(.66,2.1),cut=ease(aboard?0:district?1.48:2.07,2.84),approach=1-ease(-.25,.78)
  const angle=district ? .55-.29*ease(.08,2) : .66+.43*ease(.08,1.87)
  const head=Math.min(h*.25,w<=585?180:125)
  const foot=h-Math.min(h*.38,w<=585?259:w<=850?206:232)
  const size=Math.min(w/(8.9+3.1*pull),(foot-head)/(6.15+3.27*pull))
  const offset=((head+foot)*.5-h*.4875)/(.78*size)
  const altitude=(aboard ? .84 : 1.22+2.35*approach)+offset+.26*pull
  const centreX=doorX+(aboard ? .74 : -1.94+3.46*pull-.8*approach)-altitude*Math.sin(angle)
  const centreZ=doorZ-altitude*Math.cos(angle)
  const blend=(a,b)=>a+(b-a)*cut
  return [w,h,blend(centreX,x),blend(centreZ,z),blend(size,zoom),blend(angle,yaw)]
}
function trainingScene(width,height,prepared,roster,large=false,resuming=false){
  // Freeze the entire voyage, including discovery, log, pause and heading.
  const snapshot=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  const orbit=snapshot()
  function restore(bytes){
    if(bytes.length>game.saveCapacity())return 0
    new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
    return game.restore(bytes.length)
  }
  const key=large?'astera.training.wide':'astera.training'
  const start=()=>!large?game.start(42,F.TACTICAL):
    historicalExercises?game.startBattle(42,F.SURFACE,0):game.startFormation(42,F.SURFACE,0)
  let storage,resumed=false,basis=roster?.version()
  try{storage=localStorage}catch{}
  if(prepared){
    if(!restore(prepared)||read(F.SCENARIO)!==F.TACTICAL)throw Error('Не удалось принять состав')
  }else start()
  if(!prepared&&storage){
    try{
      // If there is no exercise to resume, use the player's last formation.
      const current=storage.getItem(key),data=current||storage.getItem('astera.crew')
      if(data&&(!restore(Uint8Array.from(atob(data),c=>c.charCodeAt(0)))||
         read(F.SCENARIO)!==F.TACTICAL||read(F.ROSTER_ORIGIN)!==F.TRAINING||(!current&&!read(F.CAN_REORDER))))
        throw Error()
      resumed=!!current
      if(resumed)basis=storage.getItem(key+'.crew')??'initial'
    }catch{
      start()
      note('Не удалось открыть сохранённую тренировку')
    }
  }
  const voyage=read(F.ROSTER_ORIGIN)===F.VOYAGE
  if(voyage)resumed=resuming||!!read(F.REVISION)
  // Older preparation snapshots hold the same crew in a compact fixture.
  // Keep the roster and its equipment, and start a fresh training field.
  if(large&&!voyage&&!resumed&&read(F.COLUMNS)===13)
    game.restartBattle(read(F.SEED),F.SURFACE,0)
  if(!large&&!voyage&&!resumed&&read(F.COLUMNS)>13)
    game.restartEncounter(read(F.SEED),F.REEF,0)
  const wide=read(F.COLUMNS)>13
  function save(){
    if(voyage)return journey.save(orbit)
    if(!storage)return
    try{
      storage.setItem(key,btoa(String.fromCharCode(...snapshot())))
      if(basis)storage.setItem(key+'.crew',basis)
    }
    catch{storage=null;note('Не удалось сохранить тренировку')}
  }

  let district,camera
  const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  let entry=0,door=null,playback=null,aboard=false
  const pending=[]
  function clearPlayback(){
    playback=null
    pending.length=0
    camera.stop()
  }
  function beginEntry(){
    clearPlayback()
    if(wide)showFormation()
    aboard=read(F.SITE)===F.DECK||read(F.SITE)===F.REEF
    const cells=crewCells()
    const x=cells.map(i=>tile(i,F.X)),z=cells.map(i=>tile(i,F.Z))
    door=aboard||!cells.length?null:[Math.min(...x)-2.46,(Math.min(...z)+Math.max(...z))/2]
    if(district&&aboard){
      let sum=0,n=0
      for(let i=0;i<read(F.TILES);i+=read(F.COLUMNS))if(tile(i,F.EXPLORED)&&tile(i,F.DISTRICT_PART)===F.LOT_DOCK){
        sum+=tile(i,F.Z)
        n++
      }
      door=[-34.31,n?sum/n:(Math.min(...z)+Math.max(...z))/2]
    }else if(district&&door)door[0]=Math.min(-33.2,door[0])
    const urban=read(F.URBAN_KIND)>=0
    if(urban)door=null
    entry=!motion?.matches&&(aboard||door||urban) ? .001 : 0
  }
  function tickEntry(dt,rate=1){
    if(motion?.matches){entry=0;clearPlayback();return}
    // Resuming a suspended tab cannot skip a path. Camera and picking
    // stay in sync at each intermediate frame, including at ×2 and ×4.
    const elapsed=document.hidden?0:Math.min(.1,dt)
    const framing=camera.gliding
    camera.tick(elapsed*Math.sqrt(rate))
    // At high speed a long pan could swallow a complete one-hex move.
    // Get the start into view first, unless a manual gesture takes over.
    if(playback&&!framing){
      playback.age+=elapsed*rate
      if(playback.landing!==undefined&&playback.age>=playback.crossing){
        viewFloor(playback.landing)
        delete playback.landing
      }
      if(Math.fround(playback.age)>=playback.length){
        const previous=playback.actor,crossed=playback.pipe
        playback=pending.shift()??null
        if(playback)frameAction(playback)
        else if(crossed&&read(F.ACTIVE)===previous)camera.glide(()=>reveal(unit(previous,F.CELL),true))
        else if(read(F.ACTIVE)!==previous||read(F.CAMERA_FLOOR)>=0)followActive()
      }
    }
    if(!entry)return
    entry+=dt
    if(entry>=(door&&!aboard?2.84:wide&&!door?1.72:2.48))entry=0
  }
  function skipEntry(){entry=0}
  const transfer=downloadPanel(update),shuttle=shuttlePanel(update)
  const quarry=quarryPanel(update,p=>{
    if(locked()||playback||entry)return
    camera.stop()
    camera.centre(p,true)
    if(known(p)&&p!==read(F.SELECTED))select(p)
  })
  const scrap=salvagePanel(update,p=>{
    if(locked()||playback||entry)return
    camera.stop()
    camera.centre(p,true)
    if(!known(p))return note(scrap.ground(p)+' · Гекс '+(p+1)+' пока не разведан')
    if(p!==read(F.SELECTED))select(p)
  })
  const rescue=shiftPanel(update,(cell,upper)=>{
    if(locked()||playback||entry)return
    viewFloor(upper?1:0)
    camera.stop()
    reveal(cell,true)
    if(cell!==read(F.SELECTED))select(cell)
  })
  const controlPoint=read(F.URBAN_KIND)>=0&&!shuttle.active&&!transfer.active
  const city=urbanPanel(cell=>{
    if(locked()||playback||entry)return
    focusFloor(cell)
    camera.stop()
    camera.centre(cell,true)
    paint()
  },controlPoint)
  function draw(time,hover){
    city.project(camera,entry||playback)
    transfer.project(camera,entry)
    shuttle.project(camera,entry,playback)
    quarry.project(camera,entry||playback)
    const salvageMarks=scrap.project(camera,entry,playback)
    rescue.project(camera,entry||playback)
    projectPipe(camera,entry||playback||!district||read(F.AUTOMATIC)||read(F.OUTCOME),orders.pipe(),salvageMarks)
    projectProps(entry||playback||!district||read(F.AUTOMATIC)||read(F.OUTCOME)||orders.pipe(),salvageMarks)
    if(entry){
      // On a bounty, keep the short arrival shot on the player's party.
      // The usual cutaway to the airlock would give away the patrol.
      if((read(F.URBAN_KIND)>=0||read(F.INFILTRATION)>0)&&!door){
        const [w,h,x,z,zoom,yaw]=camera.view
        const t=Math.max(0,1-entry/1.72),k=t*t*(3-2*t)
        const shot=[w,h,x-k*3,z+1.6*k,zoom*(1+.27*k),yaw-.58*k]
        return game.draw(...shot,time,-1,0,0,0,-1)
      }
      const shot=door?landingView(camera.view,aboard?entry*2.84/2.48:entry,door,district,aboard):boardingView(camera.view,entry,wide)
      return game.draw(...shot,time,-1,0,0,entry,-1)
    }
    if(!playback||motion?.matches)return game.draw(...camera.view,time,hover,0,0,0,-1)
    const {revision,age,path,positions}=playback
    if(pending.length)new Int32Array(game.memory.buffer,game.actionCells(),positions.length).set(positions)
    return game.draw(...camera.view,time,hover,0,0,0,age,path.length,
      path[0],path[1],path[2],path[3],read(F.REVISION)-revision,pending.length?1:0)
  }
  // The simulation clears previews on commit. Copy just the affordable
  // prefix (at most four hops) and trim to the actual arrival afterwards.
  function perform(command){
    const actor=read(F.ACTIVE),from=unit(actor,F.CELL)
    // A manually requested AI step can precede its scheduled preview.
    if(read(F.AUTOMATIC)){
      const dest=read(F.AUTO_DESTINATION)
      if(dest>=0&&tile(dest,F.OCCUPANT)<0)game.previewPath(actor,dest)
    }
    const n=game.routeInfo(0,F.PATH_STEPS)
    const cells=n>0&&n<=4?Array.from({length:n+1},(_,i)=>game.routeInfo(i,F.PATH_CELL)):[]
    if(!command())return false
    if(motion?.matches){clearPlayback();return true}
    const log=k=>game.readGame(F.LOG,0,k)
    const moving=[F.MOVED,F.INTERRUPTED,F.EVACUATION].includes(log(F.EVENT))
    const crossing=log(F.EVENT)===F.ACTIVATED_PERK&&[F.PERK_PASSAGE,F.PERK_EXCHANGE].includes(log(F.ITEM_SLOT))
    const last=moving?cells.indexOf(log(F.TARGET)):-1
    const path=crossing||log(F.EVENT)===F.USED_PIPE?[from]:last>0&&cells[0]===from?cells.slice(0,last):[]
    const length=game.actionDuration(path.length,...path)
    if(length>0){
      const revision=read(F.REVISION),frame=path.length?[...path,log(F.TARGET)]:[]
      if([F.DOOR_OPENED,F.DOOR_CLOSED].includes(log(F.EVENT)))frame.push(from,log(F.TARGET))
      for(let i=0;i<read(F.ATTEMPTS)&&game.readGame(F.ACTION,i,F.SEQUENCE)===revision;i++){
        frame.push(game.readGame(F.ACTION,i,F.FROM_CELL),game.readGame(F.ACTION,i,F.TARGET))
      }
      // If the player commits orders for two different actors in rapid
      // succession, hold the second at its former position until its turn
      // to move. Only copy what the squad can see through the public API.
      const positions=Array.from({length:read(F.UNITS)},(_,i)=>unit(i,F.CELL))
      const play={revision,actor,age:0,length,path,frame,positions,pipe:log(F.EVENT)===F.USED_PIPE}
      // Input and saves reflect committed orders immediately. Selecting
      // another tile or issuing a follow-up cannot cut the previous walk.
      if(playback)pending.push(play)
      else {playback=play;frameAction(play)}
    }
    return true
  }
  const crew=read(F.CREW_COUNT),enemyStart=read(F.BATTLE_LIMIT)
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  const crewCells=()=>Array.from({length:crew},(_,i)=>unit(i,F.CELL)).filter(id=>id>=0)
  const known=id=>id>=0&&(!district||tile(id,F.EXPLORED)===1&&tile(id,F.DISTRICT_PART)!==F.LOT_VOID)
  function prepareCamera(){
    const next=read(F.DISTRICT_LAYOUT)===19
    if(next!==district){
      district=next
      const [w,h]=camera?.view??[width,height]
      camera=district?districtCamera(w,h,crew):wide?fieldCamera(w,h,read(F.COLUMNS),read(F.ROWS),crew):dockCamera(w,h)
    }
    if(district)camera.survey(crewCells())
  }
  function showFormation(){
    const cells=crewCells()
    if(!cells.length)return camera.home(0,-.1)
    const middle=k=>{
      const values=cells.map(id=>tile(id,k))
      return (Math.min(...values)+Math.max(...values))/2
    }
    camera.formation(middle(F.X),middle(F.Z))
    if(read(F.URBAN_KIND)===7){
      camera.scale(.68)
      camera.pan(-camera.zoom*3.1,camera.zoom*.48)
    }
    if(read(F.URBAN_KIND)===0){
      camera.scale(.68)
      camera.pan(-camera.zoom*3.2,camera.zoom*.27)
    }
  }
  prepareCamera()
  if(!resumed)beginEntry()
  else if(wide){
    showFormation()
    const active=unit(read(F.ACTIVE),F.CELL)
    if(active>=0)reveal(active,district)
    else if(district)camera.showMap()
    // Keep an uncommitted order in view when restoring a long route.
    const target=read(F.SELECTED)
    if(district&&known(target)&&target!==active){
      const u=game.projectHex(target,F.X,...camera.view)
      const v=game.projectHex(target,F.Y,...camera.view)
      if(u<.09*width||u>.91*width||v<.2*height||v>.68*height)camera.showMap()
    }
  }
  const number=index=>String(index+1).padStart(2,'0')
  const floors=['Палуба','Обломки','Кристаллы']
  const covers=['','Низкое укрытие','Высокое укрытие']
  const name=id=>crewName(game.readGame(F.PERSON,id,F.PERSON_ID))
  const callsign=id=>{
    if(scrap.active)return 'Скат'
    const role=unit(id,F.FOE_ROLE)
    if(role>=F.CHOIR_VOICE)return raiderTitles[role][0]+' '+irtName(irtAboard(),id-enemyStart)
    return role>=F.RAIDER_MINER?raiderTitles[role][0]:role>0?raiderNames[id-enemyStart]:'Пират'
  }
  const pilot=id=>id<crew?'Боец '+number(id)+' '+name(id):
    wide&&unit(id,F.CELL)<0&&unit(id,F.HP)>0?'Вне обзора':
    (faunaName(unit(id,F.SPECIES),unit(id,F.WILD_FORM))||callsign(id))+' '+number(id-enemyStart)
  function floorText(id){
    if(read(F.CAMERA_FLOOR)<0)return ''
    return read(F.URBAN_KIND)===7?' · Этаж '+(41+tile(id,F.STOREY)):tile(id,F.STOREY)?' · Галерея':read(F.URBAN_KIND)===5?' · Проход':' · Шахта'
  }
  function syncFloor(){
    const level=read(F.CAMERA_FLOOR)
    const tower=read(F.URBAN_KIND)===7
    const site=read(F.URBAN_KIND)===5&&level>=0
    $('siteFloorGuide').hidden=!site
    $('lowerName').textContent=site?'Проход':'Шахта'
    $('towerGuide').hidden=!tower
    $('floorGuide').hidden=level<0||tower||site
    $('heightGuide').hidden=level<0
    $('mineFloor').hidden=$('catwalk').hidden=tower
    $('towerStair').hidden=true
    for(const [i,id] of ['towerLow','towerMid','towerHigh'].entries()){
      $(id).hidden=!tower
      if(tower)$(id).setAttribute('aria-pressed',String(level===i))
    }
    $('floorControls').hidden=level<0||!!read(F.OUTCOME)
    if(level<0)return
    if(tower){
      const selected=read(F.SELECTED),other=tile(selected,F.STAIR_TO)
      const stairs=$('towerStair')
      const atStair=other>=0&&tile(selected,F.STOREY)===level&&!read(F.AUTOMATIC)
      $('floorHint').hidden=atStair
      $('floorHint').textContent=['Вестибюль','Техэтаж','Управление'][level]
      if(atStair){
        const next=tile(other,F.STOREY)
        stairs.hidden=false
        stairs.textContent=(level<next?'↑ На этаж ':'↓ На этаж ')+(41+next)
        stairs.onclick=()=>{
          if(playback||locked())return
          viewFloor(next)
          reveal(other,true)
          select(other)
        }
      }
      return
    }
    $('mineFloor').setAttribute('aria-pressed',String(level===0))
    $('catwalk').setAttribute('aria-pressed',String(level===1))
    const label=actor=>(actor<enemyStart?'№':'Враг ')+number(actor<enemyStart?actor:actor-enemyStart)
    let hint='Лестницы пока не найдены'
    const selected=read(F.SELECTED)
    let pair=''
    for(let i=read(F.COLUMNS)*read(F.ROWS);i<read(F.TILES);++i){
      if(tile(i,F.STAIR_TO)>=0)hint=level?'Жёлтые стрелки у лестниц':'Открыт нижний проход'
      const other=tile(i,F.OTHER_FLOOR),top=tile(i,F.OCCUPANT)
      if(other<0||top<0)continue
      const below=tile(other,F.OCCUPANT)
      if(below<0)continue
      pair='Вверху '+label(top)+' · внизу '+label(below)
      if(i===selected||other===selected)break
    }
    $('floorHint').hidden=rescue.active&&!pair
    $('floorHint').textContent=pair||hint
  }
  function viewFloor(level){
    const old=read(F.CAMERA_FLOOR),tower=read(F.URBAN_KIND)===7
    const plan=tower&&camera.overview()
    if(game.setCameraFloor(level)){
      if(tower&&level!==old){
        camera.survey(crewCells())
        if(plan)camera.showMap()
        else camera.pan(0,(level-old)*2.56*.626*camera.zoom)
      }
      hover(-1)
      syncFloor()
    }
  }
  function focusFloor(cell){
    if(read(F.CAMERA_FLOOR)<0||!known(cell))return
    if(read(F.URBAN_KIND)===7)viewFloor(tile(cell,F.STOREY))
    else if(tile(cell,F.STOREY))viewFloor(1)
    else if(tile(cell,F.OTHER_FLOOR)>=0)viewFloor(0)
  }
  function ground(id){
    if(scrap.active&&id>=0){
      const name=scrap.ground(id)
      if(name)return name
    }
    if(id>=0&&id===read(F.URBAN_GOAL)){
      if(controlPoint)return urbanAreas[read(F.URBAN_KIND)][1]
      if(transfer.active)return transfer.raid?'Узел связи':'Терминал'
      if(id>=0&&supplyField()&&id===storyRead(F.STORY_SUPPLY_EXTRA))return supplyBrief(supplyField()).extra
      if(shuttle.active&&id===game.readGame(F.JOB,-1,F.SHUTTLE_CRATE))return supplyBrief(supplyField())?.target||echoBrief(echoField())?.target||convoyBrief(convoyStage())?.target||'Контейнер'
    }
    if(read(F.URBAN_KIND)===7&&known(id)){
      const stair=tile(id,F.STAIR_TO)
      if(stair>=0)return 'Лестница на '+(41+tile(stair,F.STOREY))+'-й'
      return ['','Вестибюль','Грузовой зал','Мастерская','Лазарет','Серверная','Управление','Обход','Площадка','Лестничный холл',
        'Шлюз','Лифт отключён','Окно','Стойка','Груз','Сервер','Привод','Капсула','Табло','','Челнок','Двигатель','Скамья','Пролёт','Эвакуация'][tile(id,F.DISTRICT_ZONE)]||'Перекрытие'
    }
    if(id<0||!tile(id,F.VISIBLE))return district&&known(id)?'Разведано':'Вне обзора'
    const prop=tile(id,F.PROP_KIND)
    if(prop===F.DOOR_OPEN)return 'Дверь открыта'
    if(prop===F.DOOR_SHUT)return 'Дверь закрыта'
    if(prop===F.CONTROL_PANEL)return 'Пульт двери'
    if(prop===F.PULSE_DRUM)return 'Импульсная бочка'
    if(tile(id,F.PROP_SCORCH)===1)return 'Завалы'
    if(tile(id,F.PIPE_END)>=0)return 'Труба '+(tile(id,F.PIPE_END)?'Б':'А')
    if(tile(id,F.STOREY))return tile(id,F.STAIR_TO)>=0?'Галерея · спуск':'Галерея'
    if(tile(id,F.STAIR_TO)>=0)return read(F.URBAN_KIND)===5?'Проход · подъём':'Шахта · подъём'
    if(tile(id,F.OTHER_FLOOR)>=0&&tile(id,F.COVER)===F.OPEN)return 'Под галереей'
    if(read(F.URBAN_KIND)>=0){
      const part=tile(id,F.DISTRICT_PART)
      return covers[tile(id,F.COVER)]||(['','','','','','','Помещение','Двор','Улица','Переход','Вход','Высадка'][part]||'Площадь')
    }
    const floor=read(F.SITE)===F.SURFACE?['Грунт','Осыпь','Разлом']:
      read(F.SITE)===F.ASTEROID?['Реголит','Осыпь','Разлом']:
      read(F.SITE)===F.DECK?['Палуба','Кабели','Решётка']:floors
    const bay=irtAboard()<0&&!read(F.DECK_MODEL)?'':['','Шлюз','Батарея','Привод','Трюм','Жилой блок','Лазарет',
      'Резонатор','Колыбель','Камертон','Мостик','Ангар','Каюты','Галерея','Ядро','Медпункт','Выход'][tile(id,F.DISTRICT_ZONE)]
    return (bay?bay+' · ':'')+(covers[tile(id,F.COVER)]||floor[tile(id,F.TERRAIN)])
  }
  const combat=combatPanel(game,F,read,$,pilot)
  const gear=equipmentPanel(game,F,read,$,pilot,update,()=>{
    combat.hideStatus()
    combat.showJournal(false)
    dismissRetreat()
  })
  let hovered=-1,resetUntil=0,reported=!!read(F.OUTCOME)
  const prompt=$('retreatPrompt')
  let delegate=false
  function dismissRetreat(){
    if(prompt.hidden)return false
    prompt.close?.()
    prompt.hidden=true
    return true
  }
  prompt.hidden=true
  prompt.oncancel=dismissRetreat
  $('skipLanding').onclick=skipEntry
  const menu=$('fightMenu'),guide=$('fightGuide')
  $('roleGuide').innerHTML='<b>Роль меняется вместе с модулем в руках</b>'+
    [F.ROLE_CLOSE,F.ROLE_REACH,F.ROLE_GUARD,F.ROLE_RANGED,F.ROLE_HYBRID].map(role=>
      '<div>'+roleBadge(F,role)+'<span>'+roleTip(game,F,role)+'</span></div>').join('')
  function options(show){
    menu.hidden=!show
    $('fightOptions').setAttribute('aria-expanded',String(show))
    if(show){
      combat.showJournal(false)
      combat.hideStatus()
    }
  }
  options(false)
  $('fightOptions').onclick=()=>options(menu.hidden)
  $('fightHelp').onclick=()=>{
    combat.hideStatus()
    combat.showJournal(false)
    options(false)
    guide.showModal()
    $('closeGuide').focus()
  }
  $('closeGuide').onclick=()=>guide.close()
  guide.onclick=e=>{if(e.target===guide)guide.close()}
  function confirm(auto){
    if(read(F.OUTCOME)||(!auto&&read(F.AUTOMATIC))||(auto&&!voyage))return
    options(false)
    combat.showJournal(false)
    combat.hideStatus()
    delegate=auto
    const defence=defendingDeck()
    $('retreatHull').hidden=!defence
    if(defence)$('retreatHull').textContent=hullRisk()+(auto?' '+hullRiskDetail():
      hullStatus(F.HULL_SURRENDER)&&[F.QUARTERS,F.INFIRMARY].some(id=>hullStatus(F.MODULE_INSTALLED,id))?
        ' Установленные модули выйдут из строя.':'')
    $('retreatTitle').textContent=auto?'Передать бой команде?':'Отступить?'
    $('retreatDetail').textContent=auto?
      'Обе стороны завершат встречу автоматически. Все потери, травмы и расход снаряжения останутся в рейсе.':
      'Бойцы сами пойдут к краю поля. На пути возможны атаки противника. Отменить приказ нельзя.'
    if(scrap.active)$('retreatDetail').textContent+=auto?' Если «Скат» согласен, команда разделит добычу и вывезет медблок.':' Весь груз останется на судне.'
    if(controlPoint)$('retreatDetail').textContent+=auto?' Отряд попробует занять пульт. Если враг удерживает пульт, а атаковать уже нечем, команда отступит.':' Заказ будет сорван.'
    if(echoField()===F.STORY_STAGE_AIR)$('retreatDetail').textContent+=auto?' Отряд попробует закончить трансляцию.':
      ' Эфир прервётся на '+storyRead(F.STORY_AIR_PERCENT)+'%. Посёлок сохранит услышанное. Оплаты не будет.'
    else if(transfer.raid)$('retreatDetail').textContent+=auto?' Отряд попробует отключить узел связи и удержать пост до конца операции.':' Узел связи уцелеет, заказ будет сорван.'
    else if(transfer.active)$('retreatDetail').textContent+=auto?' Отряд попробует подключиться к терминалу и удержать его до конца копирования.':' Копия будет потеряна.'
    if(rescue.active)$('retreatDetail').textContent+=auto?' Отряд попробует поднять смену и провести её к выходу.':' Рабочие останутся в шахте. Заказ будет сорван.'
    if(quarry.active)$('retreatDetail').textContent+=auto?' Отряд попытается вывезти первую порцию.':' Добытый иридий останется в штольнях. Координаты сохранятся.'
    else if(shuttle.active&&supplyField())$('retreatDetail').textContent+=auto?' Отряд попробует добраться до второй точки, пока есть время.':' Заказ сорвётся.'+(supplyField()===F.STORY_STAGE_COLD?' Уцелеет одна колба.':'')
    else if(shuttle.active&&echoField())$('retreatDetail').textContent+=auto?' Отряд попытается успеть к челноку.':
      echoField()===F.STORY_STAGE_PAPERS?' Дело останется в архиве. Ссуду не оформят.':' Кассета останется в студии. Управа не заплатит.'
    else if(shuttle.active&&convoyStage())$('retreatDetail').textContent+=auto?(convoyStage()===F.STORY_STAGE_CRASH&&storyRead(F.STORY_RESULT)<=40?' Первый боец откроет капсулы сразу, не дожидаясь остальных.':' Отряд попробует вывезти находку.'):' Заказ сорвётся, оплата пропадёт.'
    else if(shuttle.active)$('retreatDetail').textContent+=auto?' Команда попробует вывезти груз и взлететь до конца '+game.readGame(F.JOB,-1,F.JOB_DURATION)+'-го раунда.':' Вывоз груза будет сорван.'
    $('cancelRetreat').textContent=auto?'Отмена':'Остаться'
    $('confirmRetreat').textContent=auto?'Автобой':defence&&!hullStatus(F.HULL_SURRENDER)?'Сдать корабль':'Отступить'
    prompt.hidden=false
    prompt.showModal?.()
    $('cancelRetreat').focus?.()
  }
  $('voyageAuto').onclick=()=>confirm(true)
  $('retreat').onclick=()=>confirm(false)
  $('cancelRetreat').onclick=dismissRetreat
  $('confirmRetreat').onclick=()=>{
    if(!dismissRetreat())return
    if(!delegate)return advance(F.RETREAT)
    if(!game.voyageAuto())return note('Автобой не завершён. Продолжайте с прежнего хода.')
    $('autoPanel').hidden=true
    update()
  }
  $('playAgain').onclick=()=>$('restart').onclick()
  $('backToMap').onclick=()=>$('resume').onclick()

  // An explicit one-round instruction. Drive the regular MOVE / END_TURN
  // handlers, including their saves, patrols, fog checks and animation.
  // Never restore permission for a later order from the last checkpoint.
  const marchButton=$('march'),marchDialog=$('marchPrompt')
  let march=null,proposal=null
  function quiet(){
    if(!district||read(F.INFILTRATION)!==1||read(F.WITHDRAWING)||read(F.OUTCOME))return false
    for(let i=enemyStart;i<read(F.UNITS);i++)if(unit(i,F.CELL)>=0)return false
    return true
  }
  function marchCount(){
    let count=0
    for(let i=0;i<read(F.QUEUE_SIZE);i++)if(game.readGame(F.QUEUE,i,F.ACTOR)<enemyStart)count++
    return count
  }
  function refreshMarch(){
    const available=quiet()
    if(march&&(!available||march.round!==read(F.ROUND)||
        game.readGame(F.LOG,0,F.EVENT)===F.INTERRUPTED)){
      if(!available&&!read(F.OUTCOME))note('Контакт · Приказ отряду снят')
      march=null
    }
    marchButton.hidden=!march&&(!available||marchCount()<2)
    $('marchLabel').textContent=march?'Стоп':'Отряд'
    marchButton.setAttribute('aria-pressed',String(!!march))
    if(marchButton.hidden)return
    marchButton.title=march?'Прервать приказ отряду (Esc)':
      'До конца раунда · Выберите путь для сбора или оставьте отряд на месте (G)'
  }
  function stopMarch(){
    if(!march)return false
    march=null
    refreshMarch()
    note('Приказ отряду снят')
    return true
  }
  function cancelMarch(){
    marchDialog.close()
    proposal=null
  }
  $('marchCancel').onclick=marchDialog.oncancel=cancelMarch
  marchButton.onclick=()=>{
    if(stopMarch()||locked()||marchButton.hidden||!quiet()||marchCount()<2)return
    const actor=read(F.ACTIVE),dest=orders.walkTarget(),count=marchCount()
    if((dest<0&&read(F.SELECTED)!==unit(actor,F.CELL))||orders.self())
      return note('Выберите доступный путь или снимите выбор клавишей Esc.')
    if(dest>=0)for(let i=1;i<=game.routeInfo(0,F.PATH_STEPS);i++){
      const to=game.routeInfo(i,F.PATH_CELL)
      if(!tile(to,F.VISIBLE)||tile(to,F.STOREY)!==tile(unit(actor,F.CELL),F.STOREY))
        return note('Для сбора нужен видимый путь на одном этаже.')
    }
    proposal={dest,round:read(F.ROUND),revision:read(F.REVISION),actor}
    $('marchTitle').textContent=dest<0?'Остаться на месте?':'Сбор у гекса '+(dest+1)+'?'
    $('marchDetail').textContent=(dest<0?
      'Оставшиеся бойцы завершат ход на месте. Чтобы собрать их в другой точке, отмените приказ и выберите путь.':
      name(actor)+' пойдёт по выбранному пути. Остальные подойдут ближе, если есть путь по видимым гексам этого этажа. Каждый закончит ход после одного перехода.')+
      ' Патруль продолжит движение. Как только кто-то заметит врага, приказ отменится.'
    $('marchCount').textContent='До конца раунда · Бойцов в очереди '+count+' · Стоп по Esc'
    $('marchConfirm').textContent=dest<0?'Всем стоять':'Собраться'
    marchDialog.showModal()
    $('marchCancel').focus()
  }
  $('marchConfirm').onclick=()=>{
    const order=proposal
    cancelMarch()
    if(!order||!quiet()||order.revision!==read(F.REVISION)||order.actor!==read(F.ACTIVE)||
        order.dest!==orders.walkTarget()||locked())return
    march={...order,elapsed:0,moved:-1}
    if(order.dest>=0){
      march.moved=order.actor
      if(!move())stopMarch()
    }else refreshMarch()
  }
  function tickMarch(dt){
    if(read(F.AUTOMATIC))return false
    march.elapsed+=dt
    if(march.elapsed<.12)return false
    march.elapsed=0
    const actor=read(F.ACTIVE),goal=march.dest
    if(!quiet()||read(F.ROUND)!==march.round){stopMarch();return false}
    if(goal>=0&&actor!==march.moved){
      const dest=tile(goal,F.GATHER_CELL)
      if(dest>=0){
        march.moved=actor
        if(!game.previewPath(actor,dest)||!perform(()=>game.act(F.MOVE,actor,dest,0))){
          stopMarch()
          return false
        }
        update()
        return true
      }
    }
    if(!advance(F.END_TURN,true))stopMarch()
    return true
  }

  // Only a state change needs a search. Neither hovering nor rendering a
  // frame prepares a path, aims a skill or replaces the player's order here.
  let emptyTurn=null,skippedActor=-1,passes=0
  function stalled(actor){
    // Two complete passes with no orders on either side. Give fatigue
    // recovery and temporary effects time to make new actions possible.
    if(actor!==skippedActor||passes<2)return false
    for(let i=0;i<read(F.UNITS);i++){
      if(unit(i,F.HP)>0&&!unit(i,F.EVACUATED)&&
          (unit(i,F.FATIGUE)>0||unit(i,F.STUN_TURNS)>0||unit(i,F.MORALE)===F.FLEEING))return false
    }
    return true
  }
  function showOption(){
    emptyTurn=null
    const cmd=read(F.REMAINING_COMMAND),actor=read(F.ACTIVE)
    if(cmd===-1){
      if(game.readGame(F.LOG,0,F.EVENT)!==F.TURN_ENDED)skippedActor=-1
      return
    }
    const hint=$('turnHint')
    hint.hidden=cmd===F.MOVE||cmd===F.USE_PIPE
    $('apTrack').hidden=!hint.hidden
    $('inHand').classList.toggle('suggested',cmd===F.EQUIP)
    if(cmd===F.END_TURN){
      if(stalled(actor)){
        hint.textContent='Тупик · пауза'
        note('Обе стороны бездействуют. Пробел — продолжить, ☰ — отступить.')
      }else{
        hint.textContent='Нет действий'
        emptyTurn={actor,revision:read(F.REVISION),elapsed:0}
      }
    }else{
      skippedActor=-1
      if(hint.hidden)return
      const id=read(F.REMAINING_ACTION)
      hint.textContent=cmd===F.MINE_ORDER?(id===F.MINE_START?'Запуск · 0':'Взлёт · 0'):cmd===F.USE_PANEL?'Пульт · '+tile(id,F.PANEL_AP)+' ОД':cmd===F.JOB_ORDER?(scrap.active?scrap.hint(id):(shuttle.active||rescue.active?jobHint(id):'Связь')+' · 0'):cmd===F.EQUIP?'Смена · '+read(F.EQUIP_AP)+' ОД':
        cmd===F.USE_PERK?perkCatalog[id][0]:abilityNames[id]
      if(cmd===F.EQUIP)$('inHand').title+=' · '+(id===F.BACKUP?'Смена модуля':'Смена ячейки')+' за '+read(F.EQUIP_AP)+' ОД'
    }
    $('intel').title+=' · '+hint.textContent
  }
  function tickEnd(dt){
    if((!march&&!emptyTurn)||marchDialog.open||$('scrapList').open||playback||camera.gliding||document.hidden||!$('loadout').hidden||
        !$('battleLog').hidden||!$('statusPanel').hidden)return false
    if(march)return tickMarch(dt)
    // Keep the final pose and reason visible, also with reduced motion.
    // Use scene time so a modal, suspended tab or reload cannot fire a timer.
    emptyTurn.elapsed+=dt
    if(emptyTurn.elapsed<.5)return false
    const {actor,revision}=emptyTurn
    emptyTurn=null
    if(read(F.ACTIVE)!==actor||read(F.REVISION)!==revision||read(F.REMAINING_COMMAND)!==F.END_TURN)return false
    if(skippedActor<0){skippedActor=actor;passes=0}
    if(skippedActor===actor)passes++
    return advance(F.END_TURN,true)
  }
  // Only draw a caption for objects currently in sight. The map can
  // remember a silhouette without reporting contacts in that room.
  let markedProps=[]
  function projectProps(hide,salvageMarks){
    const box=$('propMarks')
    box.hidden=!!hide||!markedProps.length
    if(box.hidden)return
    const [w,h]=camera.view
    const occupied=[]
    for(const {cell,label} of markedProps){
      const x=game.projectHex(cell,F.X,...camera.view)
      const y=game.projectHex(cell,F.Y,...camera.view)-camera.zoom*1.14-22
      label.hidden=x<47||x>w-53||y<(w<=585?114:92)||y>h-(w<=585?293:w<=850?228:250)||
        overlapsStep(camera,x,y)||overlapsCargo(salvageMarks,x,y,32)||occupied.some(([u,v])=>Math.abs(u-x)<68&&Math.abs(v-y)<23)
      if(label.hidden)continue
      occupied.push([x,y])
      label.style.left=Math.round(x)+'px'
      label.style.top=Math.round(y)+'px'
    }
  }
  function surveyProps(){
    const visible=[]
    if(district)for(let cell=0;cell<read(F.TILES);cell++){
      const type=tile(cell,F.PROP_KIND)
      if((type===F.CONTROL_PANEL||type===F.PULSE_DRUM)&&tile(cell,F.VISIBLE))visible.push({cell,type})
    }
    if(visible.length===markedProps.length&&visible.every(({cell,type},i)=>
      cell===markedProps[i].cell&&type===markedProps[i].type))return
    const host=$('propMarks')
    host.textContent=''
    markedProps=visible
    for(const item of markedProps){
      const label=item.label=document.createElement('span')
      const drum=item.type===F.PULSE_DRUM
      label.textContent=drum?'Бочка':'Пульт'
      label.className=drum?'drum':''
      host.append(label)
    }
  }
  let queueMarkup=''
  function displayTurn(){
    const teams=[[0,0,0],[0,0,0]]
    for(let id=0;id<read(F.UNITS);id++){
      const side=unit(id,F.SIDE)
      if(side<0)continue // Undeployed slots on either side.
      teams[side][unit(id,F.EVACUATED)?1:unit(id,F.HP)?0:2]++
    }
    $('crewTotal').textContent=teams[0][0]
    $('pirateTotal').textContent=teams[1][0]
    const active=read(F.ACTIVE),auto=!!read(F.AUTOMATIC),outcome=read(F.OUTCOME)
    const locked=auto||!!outcome
    city.refresh()
    transfer.refresh()
    shuttle.refresh()
    quarry.refresh()
    scrap.refresh()
    rescue.refresh()
    // A restore, delegated fight or jump to the next human command can
    // finish an automatic turn before its animation timer ticks again.
    if(!auto)$('autoPanel').hidden=true
    document.body.classList.toggle('automatic',auto)
    document.body.classList.toggle('concluded',!!outcome)
    $('battleResult').hidden=!outcome
    $('voyageAuto').hidden=!voyage||!!outcome
    $('retreat').hidden=!!outcome
    $('retreat').disabled=locked
    $('turn').hidden=$('actionBar').hidden=$('details').hidden=$('selection').hidden=locked
    for(const id of ['acting','endTurn','focusUnit','next','prev'])$(id).disabled=locked
    deckReadout()
    $('round').textContent='Раунд '+read(F.ROUND)
    const state=read(F.INFILTRATION)
    $('marchGuide').hidden=state!==1||!district
    $('approachGuide').hidden=state<=0
    $('surveyGuide').hidden=!district||read(F.URBAN_KIND)>=0
    surveyProps()
    $('propGuide').hidden=read(F.URBAN_KIND)>0||!district||![F.DECK,F.SURFACE].includes(read(F.SITE))||!!read(F.DISTRICT_WILD)||[F.DECK_NEEDLE,F.DECK_MANTLE].includes(read(F.DECK_MODEL))||irtAboard()>=0&&!read(F.DECK_MODEL)
    $('pipeGuide').hidden=game.readGame(F.PIPE,0,F.PIPE_CELL)<0
    const boarding=!scrap.active&&!transfer.active&&!shuttle.active&&voyage&&read(F.SITE)===F.DECK
    const caption=$('mapCaption'),text=quarry.active?mineName():controlPoint?(voyage?urbanAreas[read(F.URBAN_KIND)][1]:'Сменить район'):rescue.active?'Последняя смена':scrap.active?'Право на лом':shuttle.active?'Вывоз груза':transfer.raid?'Налёт на базу':transfer.active?(storyRead(F.STORY_STAGE)===F.STORY_STAGE_ECHO?'Лишний голос':'Выгрузка данных'):state===1?'Скрытно':state===2?'Тревога':boarding?'Абордаж':
      (voyage?'РЕЙС':'СМЕНИТЬ ПОЛЕ')+(wide&&!district?' · '+read(F.COLUMNS)+' × '+read(F.ROWS):'')
    const brief=supplyBrief(supplyField())||echoBrief(echoField())||convoyBrief(convoyStage())
    $('convoyGuide').hidden=!brief
    if(brief){
      $('raidGuide').hidden=$('transferGuide').hidden=$('shuttleGuide').hidden=$('shiftGuide').hidden=true
      $('convoyGuide').textContent=brief.rule+' '+brief.guide
    }
    const label=brief?storyData[storyRead(F.STORY_ACTIVE)].title:text
    if(caption.textContent!==label)caption.textContent=label
    caption.className=state===1?'unseen':state===2||boarding?'alerted':''
    if(outcome){
      battleReport(outcome,teams,!voyage&&roster&&basis!==roster.version(),gear,pilot,roster)
      $('apTrack').innerHTML=$('queue').innerHTML=''
      $('wait').disabled=true
      return
    }
    if(auto){
      const face=$('autoFace')
      face.hidden=unit(active,F.CELL)<0
      if(!face.hidden)outfitPortrait(face,active,true)
    }
    const ap=unit(active,F.AP)
    const allowance=unit(active,F.MAX_AP)
    $('turnName').textContent=active<crew?name(active):pilot(active)
    $('initiative').textContent='Иниц. '+unit(active,F.INITIATIVE)
    const tempo=active<crew&&game.perkInfo(active,F.PERK_TEMPO,F.PERK_KNOWN)
    $('acting').title=pilot(active)+' · Инициатива '+unit(active,F.BASE_INITIATIVE)+
      ' − нагрузка '+unit(active,F.LOAD)+(tempo?' − ½ усталости ':' − усталость ')+unit(active,F.FATIGUE)
    $('ap').textContent=ap+' ОД'
    $('apTrack').innerHTML='<i></i>'.repeat(ap)+'<i class="spent"></i>'.repeat(allowance-ap)
    if(!auto)combat.vitals(active)
    $('fatigue').textContent='Усталость '+unit(active,F.FATIGUE)+'/'+unit(active,F.MAX_FATIGUE)
    $('wait').disabled=!read(F.CAN_WAIT)
    $('wait').title=unit(active,F.HAS_WAITED)?'Ожидание уже использовано':!ap?'Очки действия закончились':
      !read(F.CAN_WAIT)?'В очереди больше никого нет':
      tempo?'Отложить остаток хода до конца раунда без штрафа к инициативе (W)':
      'Отложить остаток хода до конца раунда. В следующем раунде −25% к инициативе для очереди (W)'
    let queue=''
    for(let i=0;i<read(F.QUEUE_SIZE);i++){
      const actor=game.readGame(F.QUEUE,i,F.ACTOR)
      const enemy=actor>=enemyStart,waited=unit(actor,F.HAS_WAITED)
      const score=String(unit(actor,F.ORDER_INITIATIVE)).replace('.',',')
      const hidden=wide&&enemy&&unit(actor,F.CELL)<0
      const role=hidden||unit(actor,F.SPECIES)>0?-1:unit(actor,F.COMBAT_ROLE)
      const signal=!hidden&&role<0?faunaSignal(actor):''
      const label=role<0?(signal?' · '+signal:''):' · '+combatRole(F,role).name+' · '+fieldName(actor,game.itemInfo(actor,F.MODULE,F.KIND))
      const guard=hidden?'':combat.cover(actor)
      const title=hidden?'Противник вне обзора':pilot(actor)+floorText(unit(actor,F.CELL))+label+(guard?' · '+guard:'')+' · Инициатива в очереди '+score+
        (waited?' · Отложенный ход':'')+' · '+unit(actor,F.AP)+' ОД · '+combat.condition(actor)
      const style=(enemy?'enemy':'ally')+(hidden?' unseen':'')+(waited&&!hidden?' deferred':'')+
        (!hidden&&unit(actor,F.MORALE)?' morale'+unit(actor,F.MORALE):'')
      const face=hidden?'?':'<span data-actor="'+actor+'"></span><b>'+number(enemy?actor-enemyStart:actor)+'</b>'+
        (role<0?faunaIcon(actor):roleIcon(F,role))
      const inspected=!auto&&i>0&&unit(actor,F.CELL)===read(F.SELECTED)
      queue+='<button data-unit="'+actor+'" class="'+style+'" title="'+title+'" aria-label="'+title+
        '"'+(i===0?' aria-current="true"':'')+(inspected?' aria-pressed="true"':'')+(hidden?' disabled':'')+'>'+face+'</button>'
    }
    // Keep portrait data URLs out of comparisons and retain keyboard focus
    // while reviewing a queued character or changing the selected hex.
    const row=$('queue')
    if(queueMarkup!==queue||!row.innerHTML){
      const focused=document.activeElement?.closest?.('#queue [data-unit]')?.dataset.unit
      row.innerHTML=queueMarkup=queue
      if(focused)row.querySelector('[data-unit="'+focused+'"]')?.focus()
    }
    for(const element of row.querySelectorAll?.('[data-actor]')||[])
      outfitPortrait(element,Number(element.dataset.actor),true)
  }
  function update(persist=true){
    prepareCamera()
    const id=read(F.SELECTED),actor=tile(id,F.OCCUPANT)
    const target=actor>=enemyStart&&tile(id,F.VISIBLE)?pilot(actor):ground(id)
    const focus=read(F.FOCUS)
    $('focusUnit').textContent=focus<0?'—':focus>=enemyStart?pilot(focus):name(focus)+' '+number(focus)
    $('focusUnit').title=focus<0?'':pilot(focus)+(wide?'':' (F)')
    $('object').textContent=target
    syncFloor()
    $('terrain').textContent=!known(id)?'':'Гекс '+number(id)+(floorText(id)||(tile(id,F.VISIBLE)?' · Ур. '+tile(id,F.LEVEL):''))
    // Only the transition from a live battle can advance the draft.
    // Reopening the report is read-only, even across a page reload.
    if(!voyage&&persist&&read(F.OUTCOME)&&!reported&&roster?.finish(basis))basis=roster.version()
    reported=!!read(F.OUTCOME)
    displayTurn()
    gear.refresh()
    showOption()
    hovered=-1
    combat.refresh()
    if(!read(F.AUTOMATIC)&&!read(F.OUTCOME)){
      orders.refresh()
    }else if(read(F.OUTCOME)){
      combat.showJournal(false)
      note('')
    }
    refreshMarch()
    if(persist)save()
    resetUntil=0
  }
  const locked=()=>!prompt.hidden||marchDialog.open||$('scrapList').open||guide.open||read(F.AUTOMATIC)||read(F.OUTCOME)
  const orders=orderPanel(game,F,read,$,pilot,combat,locked,()=>{
    if(game.act(F.SELECT_UNIT,read(F.ACTIVE),0,0))update()
    else orders.refresh()
  },storage,(voyage?key+'.voyage':key)+'.order',resumed,ground,framePipe,scrap)
  function framePipe(exit){
    // Use the two hatch coordinates printed on the collar. Do not pan
    // based on the height, visible objects or extent of the hidden room.
    const from=unit(read(F.ACTIVE),F.CELL)
    const [w,h]=camera.view
    const head=(w<=585?120:85)+(transfer.active||shuttle.active||scrap.active||quarry.active?56:0)
    const foot=h-(w<=585?276:w<=850?228:250)
    const points=()=>[from,exit].map(id=>camera.project(tile(id,F.X),tile(id,F.Z)))
    const fit=()=>{
      const [[a,b],[x,y]]=points()
      const dx=Math.abs(a-x)+camera.zoom*1.6,dy=Math.abs(b-y)+camera.zoom*2.7
      camera.scale(Math.min(1,(w-174)/dx,Math.max(h*.22,foot-head-25)/dy))
      const [[u,v],[p,q]]=points()
      camera.pan((w-u-p)/2-12,(head+foot-v-q)/2+.52*camera.zoom)
    }
    if(motion?.matches)fit()
    else camera.glide(fit)
  }
  function hover(id){
    if(locked())return
    if(!known(id))id=-1
    if(id===hovered)return
    hovered=id
    orders.hover(id)
  }
  function move(){
    if(locked())return false
    if(!perform(orders.commit))return false
    update()
    const result=combat.report()
    if(result&&!read(F.OUTCOME))note(result,true)
    if(!playback)followActive()
    return true
  }
  // If a committed action would leave a visible participant under the
  // HUD, fit both ends in the playable camera. Never centre a hidden hex.
  // Panning and picking keep using this same camera throughout playback.
  function frameAction(play){
    if(read(F.OUTCOME))return
    const visible=play.frame.filter(id=>id>=0&&tile(id,F.VISIBLE))
    if(!visible.length)return
    if(read(F.CAMERA_FLOOR)>=0){
      if(read(F.URBAN_KIND)===7){
        // Change the cut as the runner clears the riser. Use only a
        // recorded, visible flight, never an unseen enemy destination.
        const end=play.path.length
        let floor=tile(visible[visible.length-1],F.STOREY)
        if(end&&play.frame[end]>=0){
          for(let i=0;i<end;++i){
            const a=play.frame[i],b=play.frame[i+1]
            if(tile(a,F.STOREY)===tile(b,F.STOREY)||!tile(a,F.VISIBLE)||!tile(b,F.VISIBLE))continue
            floor=tile(a,F.STOREY)
            play.landing=tile(b,F.STOREY)
            play.crossing=play.length*(i+(play.landing>floor ? .42 : .58))/end
            break
          }
        }
        viewFloor(floor)
      }
      else if(visible.some(id=>tile(id,F.STOREY)))viewFloor(1)
      else if(visible.some(id=>tile(id,F.OTHER_FLOOR)>=0))viewFloor(0)
    }
    camera.stop()
    if(visible.length<2)return camera.glide(()=>reveal(visible[0]))
    const [w,h]=camera.view
    const head=Math.min(h*.25,w<=585?126:w<=850?85:98)
    const foot=h-Math.min(h*.36,w<=585?204:w<=850?138:158)
    const bounds=axis=>{
      const values=visible.map(id=>game.projectHex(id,axis,...camera.view))
      return [Math.min(...values),Math.max(...values)]
    }
    const [left,right]=bounds(F.X),[top,bottom]=bounds(F.Y)
    if(left>=58&&right<=w-58&&top>head+camera.zoom*1.35+26&&bottom<foot-camera.zoom*.5)return
    const dx=right-left+camera.zoom*.9,dy=bottom-top+camera.zoom*1.96
    camera.glide(()=>{
      camera.scale(Math.min(1,(w-103)/dx,Math.max(h*.18,foot-head-32)/dy))
      const [x0,x1]=bounds(F.X),[y0,y1]=bounds(F.Y)
      camera.pan((w-x0-x1)/2,(head+foot-y0-y1)/2+.43*camera.zoom+13)
    })
  }
  function select(id){
    if(!known(id)||locked())return
    if(id===read(F.SELECTED))return move()
    if(orders.pipe())return note('Труба · Enter для подтверждения или Esc для отмены')
    if(orders.self())return note('Действие на себя · Enter для подтверждения или Esc для отмены')
    if(game.act(F.SELECT,id,0,0))update()
  }
  function reveal(cell,force=false){
    if(!known(cell)||wide&&!district&&!tile(cell,F.VISIBLE))return
    const [w,h]=camera.view
    const u=game.projectHex(cell,F.X,...camera.view)
    const v=game.projectHex(cell,F.Y,...camera.view)
    if(wide){
      const margin=w<=585?126:w<=850?85:98
      const head=Math.min(h*.26,margin+camera.zoom*1.12)
      const foot=Math.min(h*.41,(w<=585?204:w<=850?138:158)+camera.zoom*.67)
      if(force||u<.12*w||u>.88*w||v<head||v>h-foot)camera.centre(cell,force)
      return
    }
    const edge=w<=585?159:117
    if(u<44||v<edge||u>w-44||v>h-Math.max(edge,w<=850?138:158)||force&&camera.ratio>1.3)
      camera.pan(w/2-u,h*.49+camera.zoom*.31-v)
  }
  function followCell(cell){
    if(cell<0||playback)return
    focusFloor(cell)
    if(motion?.matches)return reveal(cell)
    camera.glide(()=>reveal(cell))
  }
  function followActive(){
    if(read(F.ACTIVE)>=0&&!read(F.OUTCOME))followCell(unit(read(F.ACTIVE),F.CELL))
  }
  function focus(id=read(F.FOCUS)){
    if(locked()){
      if(wide&&read(F.AUTOMATIC))reveal(unit(read(F.ACTIVE),F.CELL),true)
      return
    }
    const cell=unit(id,F.CELL)
    if(cell<0||!tile(cell,F.VISIBLE))return wide&&note('Вне обзора отряда')
    if(orders.self()&&id!==read(F.ACTIVE))return reveal(cell,true)
    focusFloor(cell)
    const crewMember=unit(id,F.CONTROLLABLE)
    if(game.act(crewMember?F.SELECT_UNIT:F.SELECT,crewMember?id:cell,0,0))update()
    reveal(cell,true)
  }
  function overview(){
    if(district)return camera.overview()
    const [,,x,z]=camera.view
    return Math.abs(x)<.01&&Math.abs(z+.1)<.01&&camera.angle===0&&Math.abs(camera.ratio-1)<.001
  }
  function locate(){
    const cell=unit(read(F.ACTIVE),F.CELL)
    if(cell>=0){focusFloor(cell);reveal(cell,true)}
    else if(district)reveal(crewCells()[0],true)
    else showFormation()
  }
  function tracker(){
    const indicator=$('followTurn')
    const actor=read(F.ACTIVE),cell=unit(actor,F.CELL)
    const home=overview()?(cell<0?'К отряду':'К ходу'):district?'Разведанная местность':'Всё поле'
    if($('home').title!==home+' (Home)'){
      $('homeText').textContent=home
      $('home').title=home+' (Home)'
      $('home').setAttribute('aria-label',$('home').title)
    }
    if(cell<0||entry||playback?.pipe||(playback?.actor===actor&&playback.path.length)||orders.pipe()||read(F.OUTCOME)){
      indicator.hidden=true
      return
    }
    const [w,h]=camera.view
    const u=game.projectHex(cell,F.X,...camera.view)
    const v=game.projectHex(cell,F.Y,...camera.view)-camera.zoom*.48
    const left=65,top=Math.min(h*.34,w<=585?197:159)
    const right=w-65
    let bottom=h-Math.min(h*.41,w<=585?254:w<=850?216:245)
    indicator.hidden=u>=left-36&&u<=right+36&&v>=top-12&&v<=bottom+17
    if(indicator.hidden)return
    const intent=$('intent')
    if(!intent.hidden&&intent.getBoundingClientRect)
      bottom=Math.max(top+38,Math.min(bottom,intent.getBoundingClientRect().top-25))
    const dx=u-w*.5,dy=v-(top+bottom)*.5
    const amount=Math.max(0,Math.min((right-left)*.5/Math.abs(dx),(bottom-top)*.5/Math.abs(dy)))
    indicator.style.left=w*.5+dx*amount+'px'
    indicator.style.top=(top+bottom)*.5+dy*amount+'px'
    $('turnArrow').style.transform='rotate('+Math.atan2(dy,dx)+'rad)'
    $('activeName').textContent=(actor<crew?name(actor)+' '+number(actor):pilot(actor))+(read(F.URBAN_KIND)===7?floorText(cell):'')
  }
  function cycle(step){
    for(let i=1;i<=crew;i++){
      const id=(read(F.FOCUS)+step*i+crew)%crew
      if(unit(id,F.CONTROLLABLE))return focus(id)
    }
  }
  function nextTarget(step){
    if(locked())return
    const current=tile(read(F.SELECTED),F.OCCUPANT)
    const count=read(F.UNITS)-enemyStart
    const first=current>=enemyStart?current-enemyStart:step===1?-1:0
    for(let i=1;i<=count;i++){
      const id=enemyStart+(first+step*i+count)%count
      const cell=unit(id,F.CELL)
      if(cell>=0&&tile(cell,F.VISIBLE))return focus(id)
    }
    note('В поле зрения нет противников')
  }
  function neighbor(direction){
    if(locked()||orders.self())return
    const dir=(direction+6-Math.round(camera.angle*3/Math.PI))%6
    const from=read(F.SELECTED),level=read(F.CAMERA_FLOOR)
    if(!known(from))return
    // Move the cursor in map coordinates, then pick the visible floor.
    // The upper hex may be known even when its footprint is still in fog.
    const base=id=>game.hexAt(tile(id,F.Q),tile(id,F.R))
    let cell=game.neighbor(level<0?from:base(from),dir)
    if(level===1&&read(F.URBAN_KIND)!==7){
      for(let id=read(F.COLUMNS)*read(F.ROWS);id<read(F.TILES);id++){
        if(known(id)&&base(id)===cell){cell=id;break}
      }
    }
    if(!known(cell))return
    select(cell)
    reveal(cell)
  }
  function advance(command,skipping=false){
    if(!prompt.hidden||!perform(()=>game.act(command,read(F.ACTIVE),0,0)))return false
    if(command===F.END_TURN&&!skipping)skippedActor=-1
    update()
    if(!playback)followActive()
    return true
  }
  function restart(){
    if(voyage)return
    stopMarch()
    dismissRetreat()
    if(!read(F.OUTCOME)&&Date.now()>resetUntil){
      resetUntil=Date.now()+2500
      return note('Нажмите ещё раз, чтобы начать тренировку заново')
    }
    const reset=read(F.INFILTRATION)>0?game.restartApproach:wide?game.restartBattle:game.restartEncounter
    options(false)
    if(read(F.URBAN_KIND)>=0)game.startUrban(read(F.SEED),read(F.URBAN_KIND),1)
    else reset(read(F.SEED),read(F.SITE),read(F.LOCATION))
    combat.showJournal(false)
    update()
    camera.home(0,-.1)
    beginEntry()
    note('Тренировка начата заново')
  }
  function close(){
    if(voyage&&read(F.WORLD_SEED)>=0)return journey.returnToMap()
    if(voyage&&read(F.OUTCOME)){
      if(!game.act(F.RETURN_CREW,0,0,0))return false
      journey.save(orbit)
    }
    return restore(orbit)
  }
  $('restart').hidden=voyage
  $('chooseMap').disabled=voyage
  $('chooseMap').title=voyage?'Место встречи':'Выбрать поле для тренировки (M)'
  if(roster)maps.refresh()
  update(!!prepared)
  if(resumed)focusFloor(read(F.SELECTED))
  return {viewFloor,get camera(){return camera},wide,tracker,overview,locate,gear,orders,hideStatus:combat.hideStatus,showStatus:combat.showStatus,select,focus,cycle,move,advance,hover,restart,update,reveal,pilot,dismissRetreat,report:combat.report,
    stopMarch,nextTarget,neighbor,options,
    draw,beginEntry,skipEntry,tickEntry,tickEnd,followCell,get playing(){return !!playback},get entry(){return entry},
    showJournal:show=>{if(show!==false)dismissRetreat();combat.showJournal(show)},close,
    pick(u,v){
      const id=game.pickObject(u,v,...camera.view)
      // The treads fill the reserved hex beside the boarding point.
      // Clicking either the number or the arrow picks the same landing.
      if(read(F.URBAN_KIND)===7&&id>=0&&tile(id,F.DISTRICT_ZONE)===23){
        for(const d of [0,3]){
          const landing=game.neighbor(id,d)
          if(landing>=0&&tile(landing,F.STAIR_TO)>=0)return landing
        }
      }
      return known(id)?id:-1
    }}
}
