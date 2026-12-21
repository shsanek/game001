// WKWebView offscreen. Send DOM events only to this page. Synthetic
// pointers have no OS-level capture, so observe the capture request.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(why)}
  const scene=menu.naval
  function click(id){
    const button=$(id)
    const r=button.getBoundingClientRect()
    check(!button.disabled&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),id+' unavailable')
    button.click()
    paint()
  }
  const bytes=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  const get=(k,s=0,g=0)=>game.readNaval(s,g,k)
  function gesture(){
    const heading=get(F.NAV_HEADING),camera=[scene.yaw,scene.pitch,scene.scale]
    const look=$('navalLook')
    const captures=[]
    look.setPointerCapture=id=>captures.push(id)
    function pointer(type,x,y,id=1,target=look){
      target.dispatchEvent(new PointerEvent('pointer'+type,{clientX:x,clientY:y,pointerId:id,
        pointerType:id===1?'mouse':'touch',buttons:1,bubbles:true,cancelable:true}))
    }
    const p=[innerWidth/2,innerHeight*.42]
    check(document.elementFromPoint(...p)===look,'camera hit region')
    pointer('down',...p)
    pointer('move',p[0]+122,p[1]+24)
    pointer('up',p[0]+122,p[1]+24)
    check(scene.yaw<0&&scene.pitch>camera[1],'mouse orbit')
    look.dispatchEvent(new WheelEvent('wheel',{deltaY:-80,cancelable:true}))
    check(scene.scale>1,'wheel')
    click('navalHome')
    pointer('down',141,232,2)
    pointer('move',47,302,2)
    check(scene.yaw>0&&scene.pitch>camera[1],'touch orbit')
    const yaw=scene.yaw
    pointer('down',153,302,3)
    pointer('move',200,302,3)
    check(scene.scale>1&&scene.yaw===yaw,'pinch')
    pointer('cancel',200,302,3)
    pointer('up',47,302,2)
    check(captures.join(',')==='1,2,3','capture')
    pointer('down',5,4,4,$('navalCamera'))
    pointer('move',121,105,4,$('navalCamera'))
    pointer('up',121,105,4,$('navalCamera'))
    check(scene.yaw===yaw,'control gestures leaked')
    delete look.setPointerCapture
    click('navalHome')
    click('navalIn')
    check(scene.scale>1,'button zoom')
    dispatchEvent(new KeyboardEvent('keydown',{code:'Home',bubbles:true,cancelable:true}))
    check(camera.join()=== [scene.yaw,scene.pitch,scene.scale].join(),'reset')
    check(get(F.NAV_HEADING)===heading&&get(F.NAV_SECONDS)===0,'camera changed simulation')
    click('navalTarget')
    check(scene.yaw===get(F.NAV_RELATIVE),'target lock')
    click('navalHome')
  }
  function* tour(){
    click('titleNew')
    $('worldSeed').value='155'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('startWorld')
    check(journey.saveManual(),'manual slot')
    menu.show()
    const original=bytes()
    click('titleNaval')
    check(scene.active&&get(F.NAV_PAUSED),'paused launch')
    yield 'stern'
    gesture()
    scene.look(-1.1,.49)
    yield 'side'
    scene.start(31,F.NAV_ARGOS,F.NAV_SWIFT)
    yield 'argos'
    scene.start(31,F.NAV_VESPER,F.NAV_MANTLE)
    const order=(cmd,a)=>check(game.navalOrder(cmd,a,0),'naval order '+cmd)
    order(F.NAV_AUTOFIRE,0)
    order(F.NAV_FIRE,0)
    order(F.NAV_TRACK,1)
    order(F.NAV_PAUSE,0)
    game.navalStep(1000)
    game.navalStep(620)
    order(F.NAV_FIRE,1)
    game.navalStep(100)
    order(F.NAV_PAUSE,1)
    check(get(F.NAV_SALVO_FLYING,0,1),'starboard salvo')
    scene.look(.38,.31)
    yield 'shot'
    order(F.NAV_PAUSE,0)
    game.navalStep(820)
    order(F.NAV_PAUSE,1)
    check(get(F.NAV_HIT_SHIELD,1,3)>0,'shield absorption')
    scene.look(-.39,.38)
    yield 'hit'
    order(F.NAV_PAUSE,0)
    for(let i=0;i<3;i++)game.navalStep(1000)
    order(F.NAV_PAUSE,1)
    check(get(F.NAV_HIT_HULL,1,3)>0,'penetration')
    scene.look(-.69,.55)
    yield 'damage'
    click('navalExit')
    check(!scene.active&&bytes()===original,'campaign changed')
    // Test the controller boundary without binding to a campaign mission.
    game.startNaval(43,F.NAV_SWIFT,F.NAV_NEEDLE)
    let result=0
    check(scene.openEncounter(value=>result=value),'open prepared encounter')
    check(scene.encounter&&$('navalExit').hidden&&!scene.close()&&!scene.start(),'locked encounter')
    order(F.NAV_ESCAPE,0)
    order(F.NAV_PAUSE,0)
    for(let i=0;i<180&&get(F.NAV_RESULT)===F.NAV_LIVE;i++)game.navalStep(1000)
    check(scene.close()&&result===get(F.NAV_RESULT)&&!scene.encounter&&!scene.close(),'finish exactly once')
    click('titleContinue')
  }
  const flow=tour()
  return async()=>{
    const {value:name,done}=flow.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    for(const id of ['navalTarget','navalCamera','navalTools']){
      const r=$(id).getBoundingClientRect()
      check(r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight,id+' clipped')
    }
    return {name}
  }
})()
void 0
