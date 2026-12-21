// Offscreen WKWebView with the packed campaign and its own save slots.
window.uiTest=(()=>{
  function check(ok,why){if(!ok)throw Error(innerWidth+' · '+why)}
  const one=sel=>document.querySelector(sel)
  const all=sel=>[...document.querySelectorAll(sel)]
  function click(sel){
    const b=one(sel)
    check(b&&!b.disabled,'Missing or disabled '+sel)
    b.scrollIntoView({block:'nearest'})
    const r=b.getBoundingClientRect()
    check(r.width&&r.height&&b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+sel)
    b.click()
    paint()
  }
  function checkLayout(){
    for(const node of all('.stockTip,.stockHeading,.shopInfo,.stockTable,.stockPrices,.shopDetail,.shopHeading,.gearLabel b,#kitInfo,#kitPreview,#shipHull,.hullFittings button,#yardProducer,#rigShop,#rigOffer,#rigMaker,#rigTitle')){
      if(!node.clientWidth)continue
      const label=node.id||node.className||node.innerText
      check(node.scrollWidth<=node.clientWidth+1,label+' width '+node.scrollWidth+' / '+node.clientWidth)
      if(!node.matches('.shopInfo,#kitInfo'))check(node.scrollHeight<=node.clientHeight+1,label+' height '+node.scrollHeight+' / '+node.clientHeight)
    }
  }
  const bytes=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  const mouse=(node,over)=>node.dispatchEvent(new PointerEvent(over?'pointerenter':'pointerleave',{pointerType:'mouse'}))
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='3057'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<60&&ship(F.UNDERWAY);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,3600),'Stopped')
    }
    update()
    paint()
    click('#dock')
    click('#portMarket')
    const original=bytes(),catalog=stockItems(F.MARKET)
    for(const [i,tile] of all('.shopList button').entries()){
      const it=catalog[i],c=it.commodity?products.Commodity[it.kind]:it.supply?products.Supply[it.index]:products.ItemKind[it.kind]
      mouse(tile,true)
      const tip=one('.stockTip')
      check(tip&&tip.innerText.includes(c.name)&&tip.innerText.includes(c.maker)&&tip.innerText.includes(c.years),c.name)
      check(!/undefined|NaN/.test(tip.innerText)&&tip.innerText.includes(it.price+' кр.'),'Missing quote '+c.name)
      checkLayout()
      mouse(tile,false)
    }
    click('.shopList [aria-label*="Карабин К-3Б"]')
    const text=one('.shopInfo').innerText
    check(text.includes('Импульсный карабин К-3Б «Клин»')&&text.includes('Северная электромеханика')&&
      text.includes('Война')&&text.includes('−7…+2')&&text.includes('70%')&&text.includes('400 кр.')&&text.includes('480 кр.'),text)
    check(one('.shopInfo .stockPrices').getBoundingClientRect().bottom<=one('.shopInfo').getBoundingClientRect().bottom+1,'Prices below card')
    check(bytes()===original,'Hover or preview wrote to the campaign')
    yield 'prism'
    click('.shopActions button:nth-child(2)')
    check($('kitInfo').innerText.includes('Клин')&&$('kitInfo').innerText.includes('Щит ЩП-2'),'Comparison')
    yield 'fitting'
    click('#kitApply')
    check(game.personItem(0,F.MODULE,F.KIND)===F.MOD_PRISM,'Not equipped')
    click('#crewModule')
    check($('kitInfo').innerText.includes('Клин')&&$('kitInfo').innerText.includes('Северная электромеханика'),'Equipped series')
    yield 'equipped'
    click('#kitCancel')
    click('#crewBack')
    click('.shopCargo button')
    check(one('.shopInfo').innerText.includes('Выкуп')&&one('.shopInfo').innerText.includes('ЩП-2'),'Missing bid')
    yield 'resale'
    click('#portBack')
    click('#portShip')
    click('#hullInfirmary')
    check($('hullProducer').innerText.includes('Общий борт')&&$('hullWardName').innerText.includes('М-3'),'Ward model')
    yield 'module'
    click('#hullToYard')
    click('#yardSwift')
    check($('yardProducer').innerText.includes('Курьер Ф-12 «Стриж»')&&$('yardProducer').innerText.includes('Фарватер'),'Shipyard')
    yield 'ship'
    click('#yardRig')
    for(const slot of all('#rigRack button')){
      click('#'+slot.id)
      checkLayout()
      check($('rigMaker').innerText.includes('…'),'No production dates on '+slot.id)
    }
    click('#rigManeuver')
    check($('rigTitle').innerText.includes('Маневровые двигатели ФМ-2')&&$('rigMaker').innerText.includes('Фарватер'),'Thrusters')
    yield 'rig'
    click('#shipBack')
    click('#shipClose')
    click('#leavePort')
    check(journey.saveManual(),'Manual save')
  }
  const trip=scenes()
  return async()=>{
    const {value:name,done}=trip.next()
    if(done)return null
    for(const animation of document.getAnimations())if(animation instanceof CSSTransition)animation.finish()
    check(!$('error').textContent,$('error').textContent)
    checkLayout()
    return {name}
  }
})()
void 0
