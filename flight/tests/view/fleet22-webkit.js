// Run tests/view/webkit.sh --fleet in a fresh nonpersistent WKWebView.
// All courses, scans, hails and replies use the shipped handlers.
window.uiTest=(()=>{
  const guard=window.packTrip==='mantle',id=guard?14:13
  const get=(k,n=id)=>game.readGame(F.FLEET,n,k)
  const pending=()=>get(F.FLEET_PENDING,-1)
  function check(ok,why){if(!ok)throw Error(window.packTrip+' '+why)}
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'missing '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(r.width&&r.height&&button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered '+selector)
    button.click()
    paint()
  }
  function advance(ticks=3600){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
    check(game.act(F.ADVANCE,ticks,0,0),'stopped')
    journey.checkpoint()
    update()
    paint()
  }
  function focus(near){
    const x=get(F.FLEET_X),z=get(F.FLEET_Z)
    const b=[get(F.FLEET_BEACON_X),get(F.FLEET_BEACON_Z)]
    const p=near?b:craft()
    camera.home((x+p[0])/2,(z+p[1])/2)
    const zoom=near?(innerWidth<800?(guard?59:90):(guard?112:123)):Math.min(73,innerWidth/(Math.abs(x-p[0])+6),(innerHeight-335)/(.78*Math.abs(z-p[1])+3))
    camera.scale(zoom/camera.zoom)
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=guard?'7':'2'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#overview')
    click('#journal')
    const row='#records [data-band="'+id+'"]'
    check(document.querySelector(row)?.innerText.includes(guard?'Мантия':'Игла'),'radio log')
    if(!guard)yield 'beacons'
    click(row)
    for(let i=0;i<30&&!get(F.FLEET_VISIBLE);++i)advance()
    check(get(F.FLEET_VISIBLE)===1&&pending()<0,'distant silhouette')
    check($('pirateTrack').textContent==='Вызвать','hail action')
    focus(false)
    yield 'signal'
    // Before closing, both ship and nursery must be in range.
    for(let i=0;i<36&&(!get(F.FLEET_BASE)||get(F.FLEET_STATE)!==F.HUNTING);++i)advance(100)
    check(get(F.FLEET_BASE)&&pending()<0,'base')
    focus(true)
    yield 'hull'
    if(guard)click('#pirateTrack')
    for(let i=0;i<36&&pending()<0;i++)advance(150)
    check(pending()===id&&$('irtRadio').open&&!$('boardingNotice').open,'wrong dialog')
    check(get(F.FLEET_INVITED)===Number(guard),'initiator')
    const list=$('irtCrew').innerText
    check($('irtCrew').children.length===get(F.FLEET_SIZE),'manifest')
    yield 'call'
    const discoveries=read(F.DISCOVERIES)
    click(guard?'#irtDecline':'#irtAccept')
    check(get(F.FLEET_PASS)===Number(!guard)&&read(F.DISCOVERIES)===discoveries+Number(!guard),'reply')
    check($('irtRadio').open===false&&pending()<0,'no duplicate')
    advance(180)
    check(pending()<0,'clearance')
    click('#pirateTrack')
    for(let i=0;i<30&&pending()<0;i++)advance(300)
    check(pending()===id&&$('irtRadio').open&&get(F.FLEET_VISITS)===1,'repeat')
    check(list===$('irtCrew').innerText,'roster changed')
    check(journey.saveManual()&&journey.save(),'slots')
    yield 'return'
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    if(name==='signal')await new Promise(resolve=>setTimeout(resolve,2600))
    paint()
    check(!$('error').textContent,$('error').textContent)
    return {name:window.packTrip+'-'+name,portraits:[]}
  }
})()
void 0
