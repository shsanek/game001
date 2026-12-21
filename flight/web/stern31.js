// The title owns the modal and the one animation loop. The drill owns
// neither the campaign clock nor its camera, shortcuts or save buffer.
function sternView(overview){
  const title=$('titleScreen'),stage=$('navalStage'),look=$('navalLook')
  const pause=$('navalPause')
  const get=(k,id=0)=>game.readNaval(id,0,k)
  const markers=[$('navalTarget'),$('navalTarget2'),$('navalTarget3')]
  const visible=id=>game.readPower(id,0,F.PW_HULL)>0&&!game.readPower(id,0,F.PW_HIDDEN)
  const selected=()=>get(F.NAV_SELECTED)
  const opponents=()=>get(F.NAV_OPPONENTS)
  const pointers=new Map()
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n))
  const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle))
  let drillSeed,yaw,pitch,scale,lock,sector,stamp,fraction,hud,view,onResult,onSuspend
  // Drills never write either campaign slot. The same fixed-step engine
  // can recover a tab after a reload from just its formation and orders.
  const storageKey='astera.drill31.'+location.pathname
  const caption=$('titleNaval').querySelector('small'),original=caption.textContent
  let log
  function forget(){
    log=null
    caption.textContent=original
    try{sessionStorage.removeItem(storageKey)}catch{}
  }
  function order(command,a=0,b=0){
    if(!game.navalOrder(command,a,b))return false
    if(log)log.orders.push([get(F.NAV_ELAPSED_MS),command,a,b])
    return true
  }
  function checkpoint(){
    if(!log||stage.hidden)return
    if(get(F.NAV_RESULT)!==F.NAV_LIVE)return forget()
    log.time=get(F.NAV_ELAPSED_MS)
    try{sessionStorage.setItem(storageKey,JSON.stringify(log))}catch{}
  }
  addEventListener('pagehide',checkpoint)
  document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint()})
  function recoverDrill(){
    if(!title.open||!stage.hidden)return false
    try{
      const data=JSON.parse(sessionStorage.getItem(storageKey))
      if(!data)return false
      const {formation,time,orders}=data
      if(formation.length!==6||!formation.every(Number.isSafeInteger)||
         !Number.isSafeInteger(time)||time<0||time>180000||
         !Array.isArray(orders)||orders.length>32768||!game.startNavalGroup(...formation))return false
      function advance(to){
        if(!Number.isInteger(to)||to>time||to<get(F.NAV_ELAPSED_MS))return false
        for(let ms=to-get(F.NAV_ELAPSED_MS);ms>0;ms-=1000)
          if(get(F.NAV_PAUSED)||!game.navalStep(Math.min(ms,1000)))return false
        return get(F.NAV_ELAPSED_MS)===to
      }
      for(const step of orders){
        if(!Array.isArray(step)||step.length!==4||!step.every(Number.isFinite)||
           !advance(step[0])||!game.navalOrder(step[1],step[2],step[3]))return false
      }
      if(!advance(time)||get(F.NAV_RESULT)!==F.NAV_LIVE)return false
      log=data
      drillSeed=formation[0]
      if(!get(F.NAV_PAUSED))order(F.NAV_PAUSE,1)
      return open()
    }catch{return false}
  }
  try{
    if(sessionStorage.getItem(storageKey))caption.textContent='Продолжить учения'
  }catch{}
  function rotate(x,y){
    yaw=wrap(x)
    pitch=clamp(y,-1.47,1.53)
    lock=false
  }
  function home(){
    rotate(0,.27)
    scale=1
  }
  function overviewCamera(){
    rotate(0,.39)
    scale=get(F.NAV_LENGTH)*1.5/280
  }
  function zoom(k){scale=clamp(scale*k,opponents()>1?.13:.28,1.69)}
  function choose(id){
    if(visible(id)&&(selected()===id||order(F.NAV_TARGET,id)))target()
  }
  function cycle(){
    for(let i=0;i<opponents();++i){
      const id=(selected()+i)%opponents()+1
      if(visible(id))return choose(id)
    }
  }
  function target(){
    lock=true
    // Bring a distant target back from a steep overhead view.
    if(opponents()>1)pitch=clamp(pitch,-.12,.24)
  }
  function project(x,z,height=0){
    const dx=x-view[0],dy=z-view[1],dz=height-view[2]
    const dot=i=>dx*view[i]+dy*view[i+1]+dz*view[i+2]
    const depth=dot(12),f=view[3]/Math.max(depth,.01)
    return [W/2+dot(4)*f,H*view[7]-dot(8)*f,depth]
  }
  let hulls=[]
  function locate(){
    const many=opponents()>1
    const used=[]
    hulls=[]
    // Give the selected ship first choice of space. Separate coincident
    // projections along the free edge and keep the arrow on the true hull.
    for(let i=0;i<markers.length;i++){
      const id=(selected()-1+i)%markers.length+1,beacon=markers[id-1]
      beacon.hidden=id>opponents()||!visible(id)||get(F.NAV_RESULT)!==F.NAV_LIVE
      if(beacon.hidden)continue
      const length=get(F.NAV_LENGTH,id)
      const at=h=>project(get(F.NAV_X,id),get(F.NAV_Z,id),h*length)
      const [x,y,z]=at(0)
      if(z>0)hulls.push({id,x,y,z,r:clamp(view[3]*length*.49/z,16,92)})
      const top=scene.top+25,bottom=Math.max(top,H-scene.bottom-(many?79:22))
      const side=wrap(get(F.NAV_BEARING,id)+Math.PI-get(F.NAV_HEADING)-yaw)
      const pad=many?65:54
      const u=z<=0?(side<0?pad:W-pad):clamp(x,pad,W-pad)
      const below=z>0&&x===u&&y>=scene.top-10&&y<top+22
      const edge=u<350?scene.port:u>W-350?scene.starboard:0
      const limit=Math.max(top,Math.min(bottom,edge||bottom))
      const v=clamp(z<=0?H*.37:below?at(-.13)[1]+23:at(.19)[1]-21,top,limit)
      let best=Infinity,left=u,height=v
      for(const dx of [0,2*pad,-2*pad])for(const dy of [0,46,-46,92,-92,138,-138]){
        const a=u+dx,b=v+dy,cost=dx*dx+dy*dy
        if(a<pad||a>W-pad||b<top||b>limit||cost>=best)continue
        if(used.some(p=>Math.abs(p.a-a)<2*pad&&Math.abs(p.b-b)<46))continue
        best=cost;left=a;height=b
      }
      used.push({a:left,b:height})
      beacon.style.left=left+'px'
      beacon.style.top=height+'px'
      beacon.classList.toggle('below',z>0&&height>y)
      const angle=z<=0?(side<0?135:-45):Math.atan2(y-height,x-left)*180/Math.PI-45
      beacon.style.setProperty('--bearing',angle+'deg')
      const label=(many?id+' · ':'')+navalDistance(get(F.NAV_DISTANCE,id))
      if(beacon.textContent!==label)beacon.textContent=label
      beacon.setAttribute('aria-pressed',String(many?id===selected():lock))
      beacon.classList.toggle('group',many)
      beacon.classList.toggle('selected',many&&id===selected())
    }
  }
  function draw(now){
    if(now!==undefined){
      if(document.hidden){stamp=undefined;return}
      if(!get(F.NAV_PAUSED)&&get(F.NAV_RESULT)===F.NAV_LIVE){
        fraction+=clamp(now-(stamp??now),0,150)
        const step=Math.floor(fraction)
        fraction-=step
        if(step)game.navalStep(step)
      }
      stamp=now
    }
    if(lock&&visible(selected()))yaw=get(F.NAV_RELATIVE)
    const count=game.drawNaval(W,H,yaw,pitch,scale,sector,scene.offset)
    // Copy once. Portrait renderers may reuse the Wasm camera buffer.
    view=new Float32Array(game.memory.buffer,game.worldView(),48).slice()
    gpu.paint(count)
    const live=get(F.NAV_RESULT)===F.NAV_LIVE
    if(onSuspend)$('navalExit').hidden=!live||!get(F.NAV_PAUSED)
    const label=!live?'Итог':get(F.NAV_PAUSED)?'В бой':'Пауза'
    pause.disabled=!live
    if(pause.textContent!==label)pause.textContent=label
    locate()
    hud?.paint?.()
  }
  function start(seed=31,hull=F.NAV_VESPER,enemy=F.NAV_MANTLE,count=1,second=F.NAV_NEEDLE,third=F.NAV_VESPER){
    if(!title.open||onResult||!game.startNavalGroup(seed,hull,count,enemy,second,third))return false
    forget()
    log={formation:[seed,hull,count,enemy,second,third],orders:[]}
    drillSeed=seed
    return open()
  }
  function openEncounter(done,onSave,suspend){
    if(!title.open||!stage.hidden||typeof done!=='function'||get(F.NAV_RESULT)===F.NAV_IDLE)return false
    onSuspend=suspend
    return open(done,onSave)
  }
  function open(done,onSave){
    onResult=done
    $('navalExit').hidden=!!done
    stage.hidden=false
    title.classList.add('naval')
    title.setAttribute('aria-labelledby','titleNaval')
    stamp=undefined
    pointers.clear()
    fraction=0
    sector=-1
    if(opponents()>1)overviewCamera()
    else home()
    if(!hud&&typeof navalHUD==='function')hud=navalHUD(scene)
    hud?.start?.(onSave)
    draw()
    pause.focus()
    return true
  }
  function close(){
    const result=get(F.NAV_RESULT)
    if(stage.hidden)return false
    if(onResult&&result===F.NAV_LIVE){
      if(!onSuspend||!get(F.NAV_PAUSED))return false
      onSuspend()
    }
    const finish=result===F.NAV_LIVE?undefined:onResult
    if(!onResult)forget()
    pointers.clear()
    hud?.close?.()
    stage.hidden=true
    title.classList.remove('naval')
    title.setAttribute('aria-labelledby','mainTitle')
    onResult=onSuspend=undefined
    $('navalExit').hidden=false
    if(finish)finish(result)
    else{
      overview()
      $('titleNaval').focus()
    }
    return true
  }
  const shortcuts={
    Home:home,Equal:()=>zoom(1.2),Minus:()=>zoom(1/1.2),Escape:close,
    ArrowRight:()=>rotate(yaw+.105,pitch),ArrowLeft:()=>rotate(yaw-.105,pitch),
    ArrowUp:()=>rotate(yaw,pitch+.075),ArrowDown:()=>rotate(yaw,pitch-.075),
    Space:()=>pause.onclick()
  }
  function key(e){
    if(e.ctrlKey||e.altKey||e.metaKey||hud?.key?.(e))return
    if(e.code==='Space'&&e.target.matches?.('button:focus-visible'))return
    const action=shortcuts[e.code]
    if(!action)return
    e.preventDefault()
    if(!e.repeat||e.code.startsWith('Arrow'))action()
  }
  $('navalHome').onclick=home
  $('navalOut').onclick=shortcuts.Minus
  $('navalIn').onclick=shortcuts.Equal
  $('navalExit').onclick=close
  markers.forEach((marker,i)=>marker.onclick=()=>choose(i+1))
  $('navalWide').onclick=overviewCamera
  pause.onclick=()=>{
    if(!get(F.NAV_PAUSED))hud?.center()
    order(F.NAV_PAUSE,+!get(F.NAV_PAUSED))
    stamp=undefined
  }
  look.onwheel=e=>{
    e.preventDefault()
    zoom(Math.exp(clamp(-e.deltaY*(e.deltaMode?18:1),-240,240)*.002))
  }
  look.oncontextmenu=e=>e.preventDefault()
  let pick
  look.onpointerdown=e=>{
    pick=pointers.size===0&&e.button===0?[e.clientX,e.clientY]:null
    if(pointers.size>=2)return
    pointers.set(e.pointerId,[e.clientX,e.clientY])
    look.setPointerCapture(e.pointerId)
  }
  look.onpointermove=e=>{
    if(!pointers.has(e.pointerId))return
    const [x,y]=pointers.get(e.pointerId)
    const dx=e.clientX-x,dy=e.clientY-y
    if(pick&&Math.hypot(e.clientX-pick[0],e.clientY-pick[1])>5)pick=null
    if(pointers.size===2){
      const other=[...pointers.keys()].find(id=>id!==e.pointerId)
      const [u,v]=pointers.get(other)
      const a=Math.max(12,Math.hypot(u-x,v-y)),b=Math.max(12,Math.hypot(u-e.clientX,v-e.clientY))
      zoom(b/a)
    }else if(dx||dy)rotate(yaw-dx*5/W,pitch+dy*3/H)
    pointers.set(e.pointerId,[e.clientX,e.clientY])
  }
  look.onpointercancel=look.onlostpointercapture=e=>pointers.delete(e.pointerId)
  look.onpointerup=e=>{
    if(!pointers.delete(e.pointerId)||!pick||Math.hypot(e.clientX-pick[0],e.clientY-pick[1])>5)return
    const hit=hulls.sort((a,b)=>a.z-b.z).find(h=>Math.hypot(e.clientX-h.x,e.clientY-h.y)<=h.r)
    if(hit)choose(hit.id)
    pick=null
  }
  const scene={start,order,recoverDrill,openEncounter,close,draw,key,home,zoom,target,choose,cycle,project,look:rotate,
    offset:0,top:58,bottom:0,get seed(){return drillSeed},get encounter(){return !!onResult},
    guides(group){sector=group},get active(){return !stage.hidden},
    get yaw(){return yaw},get pitch(){return pitch},get scale(){return scale}}
  return scene
}

// Same 16-byte vertex stream, depth target and premultiplied blend function
// as renderer.js. Compile only when launching the exercise.
function navalRenderer(gl,program,batch,light){
  const source=`/*stern31*/`
  const shader=program('#define VERTEX\n'+source,source)
  const [camera,pass,shadows,solid]=['s[0]','pass','shadows','solid'].map(k=>gl.getUniformLocation(shader,k))
  return function(game,view,count){
    const opaque=game.opaqueCount()
    gl.useProgram(shader)
    gl.uniform4fv(camera,new Float32Array(view.buffer,view.byteOffset,80))
    gl.uniform1i(solid,opaque)
    gl.bindVertexArray(batch)
    gl.bufferData(gl.ARRAY_BUFFER,new Uint8Array(game.memory.buffer,game.mesh(),count*16),gl.STREAM_DRAW)
    gl.enable(gl.DEPTH_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER,light)
    gl.viewport(0,0,1536,1536)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(pass,1)
    gl.uniform1i(shadows,0)
    gl.drawArrays(gl.TRIANGLES,0,opaque)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    gl.uniform1i(shadows,1)
    gl.uniform1i(pass,-1)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.uniform1i(pass,0)
    gl.drawArrays(gl.TRIANGLES,0,opaque)
    gl.depthMask(false)
    gl.enable(gl.BLEND)
    gl.drawArrays(gl.TRIANGLES,opaque,count-opaque)
    gl.disable(gl.BLEND)
    gl.depthMask(true)
    gl.bindVertexArray(null)
  }
}
