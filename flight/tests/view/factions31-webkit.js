// Exercise the packaged UI in isolated desktop WKWebViews. Commands use
// ordinary game coordinates and the public beacons from the journal.
window.uiTest=(()=>{
  const trip=window.packTrip
  const get=(s,i,k)=>game.readGame(s,i,k)
  const pending=()=>get(F.FLEET,-1,F.FLEET_PENDING)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' · '+message)}
  function visible(el){
    const r=el.getBoundingClientRect()
    check(r.width&&r.height&&r.left>=0&&r.right<=innerWidth+1&&r.top>=0&&r.bottom<=innerHeight+1,'clipped '+el.outerHTML.slice(0,110))
    return r
  }
  function separate(a,b){
    const r=visible(a),s=visible(b)
    check(r.right<=s.left||r.left>=s.right||r.bottom<=s.top||r.top>=s.bottom,'overlap '+a.innerText+' / '+b.innerText)
  }
  function click(selector){
    const button=document.querySelector(selector)
    check(button&&!button.disabled,'missing '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=visible(button)
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'covered '+selector)
    button.click()
    paint()
  }
  function tick(ticks=3600){
    if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
    check(game.act(F.ADVANCE,ticks),'advance')
    journey.checkpoint()
    paint()
  }
  function travel(){
    for(let i=0;i<50&&(ship(F.UNDERWAY)||read(F.DESTINATION)>=0)&&pending()<0;i++)tick()
    check(pending()<0&&!ship(F.UNDERWAY)&&read(F.DESTINATION)<0,'interrupted trip')
    home()
    paint()
  }
  function dock(expected,id=0){
    check(read(F.DOCKED)===id,'docked')
    click('#dock')
    const uid=get(ground.active?F.TOWN:F.TILE,id,F.UID)
    const owner=document.querySelector('.portOwner')
    check(factions.port(uid)===expected&&owner.innerText.includes(factions.name(expected))&&
      owner.innerText.includes(factions.role(uid)),'operator '+uid)
    check(owner.title===factions.interest(expected),'operator interest')
    for(const header of ['#portName','.portCondition','.tradeLine','#portReport','#portOrders'])separate(owner,document.querySelector(header))
  }
  function* portsTrip(){
    click('#firstPort');travel()
    dock(F.FCT_SUPPLY)
    yield 'supply'
    click('#leavePort')
    choose(2);travel()
    dock(F.FCT_YARDS,2)
    check(document.querySelector('.portOwner').innerText.includes('стапели'),'orbital shipyards')
    yield 'yard'
    click('#leavePort')
    for(const [system,owner,screen] of [[3,F.FCT_REPAIR,'repair'],[4,F.FCT_FREE,'frontier']]){
      click('#atlas')
      const names=[...document.querySelectorAll('#stars .systemOwner')]
      check(names.length===7,'all systems')
      names.forEach((name,i)=>{
        check(name.innerText===factions.short(factions.system(i)),'star '+i)
        separate(name,$('course'));separate(name,document.querySelector('.utility'))
        for(const other of names)if(other!==name)separate(name,other)
      })
      click('#stars button:nth-child('+(system+1)+')')
      const details=$('atlasInfluence')
      check($('course').innerText.includes(get(F.SYSTEM,system,F.WAR_DAMAGE)+'%'),'damage')
      for(let f=0;f<F.FCT_COUNT;f++){
        const count=factions.ports(system,f)
        if(count)check(details.innerText.includes(factions.short(f)+' '+count),'distribution')
      }
      check(details.innerText.includes('Хор Ирт')&&details.innerText.includes('Рейдеры'),'fleet affiliations')
      separate(details,$('transfer'))
      if(system===4)yield 'atlas'
      click('#transfer');travel()
      check(read(F.SYSTEM_ID)===system,'arrival')
      choose(0);travel()
      dock(owner)
      yield screen
      if(system===4){
        click('#portCourses')
        check($('portRoutes').innerText.includes('ущерб'),'route conditions')
        for(const row of $('portRoutes').children){
          check([0,1,2,3].some(f=>row.innerText.includes(factions.name(f))),'route operator')
          check(row.scrollWidth<=row.clientWidth+1,'route width')
        }
        yield 'routes'
        click('#portBack')
      }
      click('#leavePort')
    }
    click('#descend')
    dock(F.FCT_FREE)
    click('#leavePort')
    const title=document.querySelector('#towns button:nth-child(2)').title
    check(title.includes(factions.name(F.FCT_CHOIR)),'relay caption '+title)
    choose(1);travel()
    dock(F.FCT_CHOIR,1)
    check(!$('irtRadio').open&&!$('boardingNotice').open&&pending()<0,'civilian trading')
    yield 'relay'
    click('#leavePort')
  }
  function* radioTrip(){
    click('#overview');click('#journal');click('#records [data-band="13"]')
    for(let i=0;i<30&&get(F.FLEET,13,F.FLEET_VISIBLE)!==1;i++)tick()
    check($('pirateName').innerText.includes('Хор Ирт')&&$('pirateTrack').innerText==='Вызвать','distant call')
    for(let i=0;i<70&&pending()<0;i++)tick(150)
    check(pending()===13&&$('irtRadio').open&&!$('boardingNotice').open,'peaceful dialogue')
    check($('irtChannel').textContent.includes(factions.name(factions.fleet(13))),'radio affiliation')
    check($('irtRisk').innerText.includes('Если заглушить сигнал'),'conditional attack')
    visible($('irtChannel'));visible($('irtAccept'));visible($('irtDecline'));visible($('irtClash'))
    yield 'radio'
    click('#irtAccept')
    check(!menu.naval.active&&pending()<0&&get(F.FLEET,13,F.FLEET_PASS)===1,'pass')
  }
  function* raidTrip(){
    click('#firstPort');travel()
    dock(F.FCT_SUPPLY)
    click('#portOrders')
    click('[data-job="'+F.JOB_HUNT+'"]')
    click('.jobMain');click('.jobMain')
    for(let i=0;i<60&&get(F.FLEET,0,F.FLEET_VISIBLE)!==1;i++)tick()
    check($('pirateName').innerText.includes('Рейдеры')&&pending()<0,'ship contact')
    visible($('pirateName'))
    click('#jobRoute')
    tick(40)
    check(get(F.FLEET,-1,F.FLEET_TRACK)===0&&pending()<0,'chase')
    yield 'target'
    for(let i=0;i<60&&pending()<0;i++)tick()
    check(pending()===0&&$('boardingNotice').open&&!menu.naval.active,'choice')
    check($('enemyGroup').innerText===factions.name(factions.fleet(0)),'raiders')
    visible($('enemyGroup'));visible($('boardingStart'));visible($('openNaval'))
    yield 'raiders'
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value=trip==='ports'?'42':trip==='radio'?'2':'11'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click(trip==='ports'?'#originCouriers':'#originFounders')
    click('#startWorld')
    yield* (trip==='ports'?portsTrip():trip==='radio'?radioTrip():raidTrip())
    check(journey.save()&&journey.saveManual(),'both slots')
  }
  const route=scenes()
  return async()=>{
    let step
    try{step=route.next()}catch(err){throw Error(err.message+" at "+err.stack)}
    const {value:name,done}=step
    if(done)return null
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    return {name,portraits:[]}
  }
})()
void 0
