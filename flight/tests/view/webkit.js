// Runs in the packed game, in an offscreen WKWebView with ephemeral storage.
// No replacement DOM, rendering code, fake data, or edits to the page source.
window.uiTest=(()=>{
  let scene='boot'
  function check(test,why){
    if(!test)throw new Error(innerWidth+' '+scene+' — '+why)
  }
  const all=selector=>Array.from(document.querySelectorAll(selector))
  const get=selector=>{
    const el=document.querySelector(selector)
    check(el,'Missing '+selector)
    return el
  }
  const label=el=>el?.id||el?.className||el?.tagName
  const drawn=el=>el.getBoundingClientRect().width>0&&getComputedStyle(el).visibility==='visible'
  const center=el=>{
    const r=el.getBoundingClientRect()
    return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
  }
  function inside(el){
    const r=el.getBoundingClientRect()
    check(drawn(el)&&r.left>=-1&&r.top>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
      label(el)+' outside viewport')
  }
  function reachable(el){
    inside(el)
    check(el.contains(center(el)),label(el)+' covered by '+label(center(el)))
  }
  function click(selector){
    const el=get(selector)
    check(!el.disabled,'Disabled '+selector)
    reachable(el)
    el.click()
  }
  function key(code,shiftKey=false){
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{code,shiftKey,bubbles:true,cancelable:true}))
  }
  function change(selector,value,event='change'){
    const el=get(selector)
    reachable(el)
    el.value=value
    el.dispatchEvent(new Event(event,{bubbles:true}))
  }
  function fits(el){
    check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,
      label(el)+' overflow '+(el.scrollWidth-el.clientWidth)+' x '+(el.scrollHeight-el.clientHeight))
  }
  function separate(elements){
    for(const [index,el] of elements.entries()){
      const a=el.getBoundingClientRect()
      for(const other of elements.slice(0,index)){
        const b=other.getBoundingClientRect()
        check(a.left>=b.right||a.right<=b.left||a.top>=b.bottom||a.bottom<=b.top,
          label(el)+' overlaps '+label(other))
      }
    }
  }
  function audit(name){
    scene=name
    paint()
    // WebKit can pause CSS transitions indefinitely on a hidden page.
    for(const t of document.getAnimations())if(t instanceof CSSTransition)t.finish()
    check(!$('error').textContent,$('error').textContent)
    const gl=canvas.getContext('webgl2')
    check(!gl.isContextLost(),'WebGL2 context lost')
    const error=gl.getError()
    check(error===gl.NO_ERROR,'WebGL2 error 0x'+error.toString(16))
    fits(document.documentElement)
    const active=document.elementFromPoint(innerWidth/2,innerHeight/2).closest('dialog')||document.body
    if(active!==document.body){inside(active);fits(active)}
    for(const el of active.querySelectorAll('*')){
      if(!drawn(el)||!(el instanceof HTMLElement))continue
      const style=getComputedStyle(el)
      if(el.clientWidth&&style.overflowX==='hidden')fits(el)
      if(el.matches('button,select,input')){
        // Only part of a long list is onscreen. Its boundaries are exercised
        // separately with the stock grid's own End/Home handlers.
        if(el.closest('.shopList,.shopCargo,#kitList'))continue
        if(el.disabled)inside(el)
        else reachable(el)
      }
    }
  }
  function reachPort(){
    click('#firstPort')
    // The game suspends its clock when hidden. Supply flight ticks through
    // the same Wasm command dispatcher as the animation loop.
    for(let i=0;i<1000&&read(F.DOCKED)!==0;i++){
      game.act(F.ADVANCE,6,0,0)
      journey.checkpoint()
      if(follow)camera.follow(...craft())
    }
    check(read(F.DOCKED)===0,'Failed to reach the port')
    paint()
    click('#dock')
  }
  function* journeyTest(){
    check($('titleContinue').disabled,'Expected a new ephemeral session')
    check(document.title==='Пояс Астеры · Кампания 31'&&$('releaseNumber').textContent==='31','Release number')
    inside($('releaseNumber'))
    separate([$('releaseNumber'),$('titleLinks')])
    yield 'title'
    click('#titleNew')
    change('#worldSeed','42','input')
    for(const [id,n,cash] of [['Couriers',2,700],['Settlers',12,900]]){
      click('#origin'+id)
      check($('originPeople').children.length===n&&$('originStock').innerText.includes(cash+' кр.'),id)
    }
    yield 'origins'
    click('#originFounders')
    click('#startWorld')
    check(read(F.WORLD_SEED)===42&&read(F.ROSTER_COUNT)===3,'Founders')
    check(read(F.CREDITS)===800,'Starting balance')
    yield 'route'
    check(all('#journal svg,#journal span').some(drawn),'Blank journal button')
    click('#journal')
    inside($('records'))
    click('#journal')
    click('#shipOpen')
    click('#shipCrewTab')
    check($('crewReturn').textContent==='К кораблю'&&!$('crewKit').hidden,'Ship roster')
    click('#crewStudyTab')
    check(all('#studyPrograms button').length===3&&all('#studyTree button').length===5,'Training options')
    click('#studyPrograms button:nth-child(2)')
    click('#studyApply')
    const training=key=>game.readGame(F.STUDIES,0,key)
    check(training(F.FLIGHT_ACTIVE)===1,'Flight course')
    yield 'study'
    click('#crewBack')
    click('#shipBack')
    reachPort()
    check(read(F.WORLD_TICKS)===3615&&read(F.CREDITS)===755,'Arrival and payroll')
    check(training(F.FLIGHT_USES)===3,'Completed flight course')
    yield 'port'
    click('#portHire')
    check(all('.candidateRow').length===7&&get('.candidateTraits').innerText.includes('Черты скрыты'),'Recruit list')
    yield 'hire'
    const afterReview=read(F.CREDITS)-game.readGame(F.APPLICANT,0,F.TRYOUT_PRICE)
    click('.tryHire')
    check(get('.tryHire').disabled&&get('.candidateTraits').innerText.includes('Хрупкость')&&read(F.CREDITS)===afterReview,'Inspection')
    yield 'inspected'
    const afterHiring=read(F.CREDITS)-game.readGame(F.APPLICANT,0,F.BUY_PRICE)
    click('.signHire')
    click('.hiredOpen')
    check($('memberName').textContent==='Ян'&&read(F.CREDITS)===afterHiring,'Hiring')
    check(afterHiring===360&&$('xpGoal').innerText.includes('200'),'Cash and XP')
    yield 'stats'
    click('#crewBack')
    click('#portBack')
    click('#portMarket')
    yield 'market'
    const gridHeight=()=>{
      const list=get('.shopList')
      const rowHeight=parseFloat(getComputedStyle(list).gridAutoRows)
      check(list.clientHeight>=rowHeight*6&&list.clientHeight>=innerHeight*.66,'Short market viewport')
      fits(get('.shopDetail'))
      fits(get('#portScroll'))
      return list.clientHeight
    }
    const marketHeight=gridHeight()
    check(!all('.stockInspect').length,'Permanent inspection on market entry')
    click('.shopList [aria-label*="Местный"]')
    check(get('.shopInfo').innerText.includes('Поставка'),'Commodity delivery')
    check(gridHeight()===marketHeight,'Delivery changed grid size')
    key('Escape')
    check(!all('.stockInspect').length&&$('portPanel').open,'Close inspection')
    get('.shopList [tabindex="0"]').focus()
    key('End')
    yield '_last'
    check(document.activeElement.matches('.shopList button:last-child'),'focus '+label(document.activeElement))
    reachable(get('.shopList button:last-child'))
    key('Home')
    yield '_first'
    reachable(get('.shopList button:first-child'))
    change('.exchangeSide .stockFilter','near')
    click('.shopList [aria-label*="Багор БГ-1"]')
    yield 'compare'
    check(gridHeight()===marketHeight,'Comparison changed grid size')
    fits(get('.shopCompare'))
    fits(get('.stockTable'))
    if(innerWidth>=1200)fits(get('.shopInfo'))
    check(all('.stockTable tbody tr').every(row=>row.cells.length===4&&row.querySelector('th svg')),'Missing comparison symbols')
    click('.shopInfo .shopSkill + .shopSkill summary')
    check(get('.shopInfo details[open]').innerText.includes('гекс'),'Skill details')
    const afterPurchase=read(F.CREDITS)-game.readGame(F.MARKET,F.SUPPLY_COUNT+F.MOD_TICK,F.BUY_PRICE)
    click('.shopActions button:nth-child(2)')
    check(read(F.CREDITS)===afterPurchase&&read(F.CARGO_COUNT)===1,'Purchase')
    inside($('kitPreview'))
    yield 'fit'
    click('#kitCancel')
    reachable(get('#kitList .stockTile'))
    yield 'crew'
    click('#crewPerkTab')
    check(all('.perkTier').length===7,'Perk tiers')
    for(const button of all('.perkNode')){
      reachable(button)
      button.click()
      fits($('perkDetail'))
    }
    click('.perkNode')
    yield 'perks'
    click('#crewBack')
    click('#crewBack')
    click('#portBack')
    click('#portShip')
    yield 'ship'
    click('#shipYardTab')
    click('#yardArgos')
    check($('yardReview').disabled&&$('yardTerms').innerText.includes('2300 кр.'),'Cannot afford transport')
    yield 'yard'
    click('#shipClose')
    if($('portPanel').open)click('#leavePort')
    click('#descend')
    yield 'globe'
    const towns=all('#towns button,#groundCompass button').filter(drawn)
    check(towns.length===read(F.TOWNS),'Missing markers')
    separate([...towns,$('supplyHud'),$('dock')])
    key('Escape')
    yield 'continue'
    click('#titleSlots')
    click('#slotSave')
    check(!$('slotLoad').disabled,'Manual slot')
    yield 'slots'
    const top=$('slotSave').getBoundingClientRect().top
    click('#slotSave')
    check(Math.abs(top-$('slotSave').getBoundingClientRect().top)<1,'Confirmation moved its target')
    yield '_confirm'
    click('#slotBack')
    click('#titleTraining')
    if(!$('skipLanding').hidden)click('#skipLanding')
    yield 'fight'
    click('#chooseMap')
    check(all('#shipSites button').length===6,'Missing training decks')
    function checkMaps(city){
      const sites=all('#mapPicker button[aria-pressed]').filter(drawn)
      check(sites.length===(city?8:17),'Visible training fields')
      check($('urbanSites').hidden===!city&&$('approachOption').hidden===city,'Training options')
      check($(city?'urbanMaps':'usualMaps').classList.contains('chosen'),'Training tab')
      separate([$('mapTitle'),$('usualMaps'),$('urbanMaps')])
      for(const button of all('#mapTabs button').concat(sites)){
        fits(button)
        reachable(button)
      }
    }
    checkMaps(false)
    click('#urbanMaps')
    checkMaps(true)
    click('#urbanSites button:nth-child(8)')
    yield 'districts'
    click('#usualMaps')
    checkMaps(false)
    click('#shipSites button:nth-child(4)')
    click('#approachLayout')
    check($('approachLayout').checked,'Training approach')
    audit('picker')
    click('#dockSite button')
    click('#beginMap')
    if(!$('skipLanding').hidden)click('#skipLanding')
    key('Digit0')
    key('KeyD',true)
    key('KeyD',true)
    check(!$('move').disabled,'Route preview')
    yield 'order'
    click('#resume')
    click('#titleNew')
    click('#previousSeed')
    click('#originSettlers')
    audit('replace')
    click('#startWorld')
    reachPort()
    click('#portHire')
    click('.signHire')
    click('.hiredOpen')
    click('#crewEquipment')
    check(read(F.ROSTER_COUNT)===13&&read(F.CREW_COUNT)===12,'Reserve')
    yield 'reserve'
    click('#crewBack')
    click('#portBack')
    click('#leavePort')
    key('Escape')
    click('#titleSlots')
    click('#slotLoad')
    click('#slotLoad')
    check(ground.active&&read(F.ROSTER_COUNT)===4&&read(F.CARGO_COUNT)===1,'Manual load')
    check(training(F.FLIGHT_USES)===3,'Manual slot preserved training')
    check(journey.pursue(0),'Pursuit')
    if(ship(F.PAUSED))key('Space')
    for(let i=0;i<120&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
      check(game.act(F.ADVANCE,72,0,0),'Surface flight')
      journey.checkpoint()
    }
    paint()
    check($('boardingNotice').open&&game.readGame(F.FLEET,-1,F.FLEET_PENDING)===0,'Encounter')
    check($('boardingAllies').innerText==='4'&&$('boardingBounty').innerText.includes('опыта'),'Encounter forecast')
    yield 'encounter'
    click('#boardingStart')
    if(!$('skipLanding').hidden)click('#skipLanding')
    paint()
    const cell=id=>game.readGame(F.UNIT,id,F.CELL)
    for(let i=0;i<100;i++){
      if(automatic.running()){
        automatic.tick(.1)
        click('#autoNext')
      }else{
        // A visible target can still be out of range or behind cover.
        if(cell(12)>=0){
          key('Digit2')
          key('KeyN')
          if(read(F.SELECTED)===cell(12)&&!$('move').disabled)break
        }
        key('Space')
      }
    }
    check(cell(12)>=0&&read(F.SELECTED)===cell(12)&&!$('move').disabled,'Expected an in-range target')
    check(read(F.PLANNED_COMMAND)===F.ATTACK_SKILL,'Missing skill order')
    const target=read(F.SELECTED)
    // Returning through the menu restores committed positions, with no
    // suspended movement animation in this hidden view.
    click('#fightOptions')
    click('#fightTitle')
    click('#titleContinue')
    check(read(F.SELECTED)===target&&!$('move').disabled,'Restore the selected intent')
    yield 'target'
  }
  const run=journeyTest()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    audit(name)
    // The game renders each portrait to a PNG data URL. A snapshot of
    // the same layout turn can precede WebKit's background image decode.
    const portraits=[]
    await Promise.all(all('[style*="data:image/png"]').filter(drawn).map(async el=>{
      const source=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(source,'Missing inline portrait')
      const picture=new Image()
      picture.src=source[1]
      await picture.decode()
      const {x,y,width,height}=el.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }))
    return {name,portraits}
  }
})()
void 0
