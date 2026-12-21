// Use tests/view/webkit.sh --market in an ephemeral WebKit view.
window.uiTest=(()=>{
  let scene='boot'
  function check(test,why){
    if(!test)throw new Error(innerWidth+' '+scene+' — '+why)
  }
  const get=selector=>{
    const el=document.querySelector(selector)
    check(el,'Missing '+selector)
    return el
  }
  const all=selector=>Array.from(document.querySelectorAll(selector))
  const label=el=>el?.id||el?.className||el?.tagName
  function key(code){document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true,cancelable:true}))}
  function reachable(el){
    const r=el.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    check(el.contains(hit),'Covered '+label(el)+' by '+label(hit))
  }
  function click(selector){
    const el=get(selector)
    check(!el.disabled,'Disabled '+selector)
    reachable(el)
    el.click()
  }
  function change(selector,value,event='change'){
    const el=get(selector)
    el.value=value
    el.dispatchEvent(new Event(event,{bubbles:true}))
  }
  function point(el,on=true,pointerType='mouse'){
    el.dispatchEvent(new PointerEvent(on?'pointerenter':'pointerleave',{pointerType}))
  }
  function audit(){
    for(const node of all('.shopDetail,.shopCompare,.shopHeading,.stockTable,.stockTip,.shopInfo,#kitInfo,#portScroll,.shopStores')){
      if(!node.clientWidth)continue
      check(node.scrollWidth<=node.clientWidth+1,label(node)+' x '+node.scrollWidth+' / '+node.clientWidth)
      if(!node.matches('#kitInfo,.shopInfo'))check(node.scrollHeight<=node.clientHeight+1,label(node)+' y '+node.scrollHeight+' / '+node.clientHeight)
    }
    for(const node of all('.shopDetail button,.shopDetail select,.stockClose,.visitCrew,.exchangeSide select,#portBack,#kitButtons button')){
      if(node.clientWidth)reachable(node)
    }
    if(!$('portPanel').open)return
    for(const list of all('.shopList,.shopCargo')){
      const rowHeight=parseFloat(getComputedStyle(list).gridAutoRows)
      const rows=Math.floor(list.clientHeight/rowHeight)
      check(rows>=(innerWidth>=1200&&innerHeight>=760?7:6),'Visible rows '+rows)
      check(list.clientHeight>=innerHeight*.66,'Grid height '+list.clientHeight)
    }
  }
  function* journeyTest(){
    click('#titleNew')
    change('#worldSeed','3057','input')
    click('#originFounders')
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<1000&&read(F.DOCKED)!==0;i++){
      game.act(F.ADVANCE,6,0,0)
      journey.checkpoint()
      if(follow)camera.follow(...craft())
    }
    check(read(F.DOCKED)===0,'Failed to reach the port')
    paint()
    click('#dock')
    click('#portMarket')
    yield 'overview'
    const dust='.shopList [aria-label*="Капюшон Р-1Ш"]'
    for(const tile of all('.shopList button')){
      point(tile)
      const box=get('.stockTip')
      check(!/NaN|undefined/.test(box.innerText),'Bad tooltip '+tile.getAttribute('aria-label'))
      audit()
      point(tile,false)
    }
    point(get(dust),true,'touch')
    check(!all('.stockTip').length,'Hover fired on touch')
    point(get(dust))
    check(get('.stockTip').innerText.includes('−61'),'Protection')
    yield 'hover'
    point(get(dust),false)
    click(dust)
    const changes=()=>all('.stockTable td:last-child span').map(node=>node.className+node.textContent).join('/')
    const expected='loss−61/gain−4/gain+4/gain+4'
    check(changes()===expected,'Helmet differences '+changes())
    yield 'compare'
    key('Escape')
    check(!all('.stockInspect').length&&$('portPanel').open,'Close inspection')
    click('.inspectStock')
    change('.compareMember select','1')
    check(get('.stockCompareHead').innerText.includes('Ида'),'Other member')
    change('.compareMember select','0')
    check(changes()===expected,'Return to Lev')
    click('.shopActions button')
    yield 'purchase'
    click('.shopCargo button')
    yield 'sale'
    click('.stockClose')
    click('.shopList [aria-label*="Местный"]')
    yield 'cargo'
    click('.shopActions button')
    click('.shopCargo button:nth-child(2)')
    yield 'quote'
    change('.exchangeSide .stockFilter','near')
    click('.shopList [aria-label*="Багор БГ-1"]')
    yield 'module'
    click('.slotPick:nth-child(2)')
    check(get('.stockCompareHead').innerText.includes('В сумке'),'Spare item')
    click('.slotPick:first-child')
    click('.shopInfo .skillSheet summary')
    yield 'skills'
    click('.shopActions button:nth-child(2)')
    yield 'kit'
    click('#kitCancel')
    click('#kitList .stockTile')
    check(changes()===expected,'Crew helmet differences')
    yield 'helmet'
    click('#kitCancel')
    click('#crewBack')
    click('.shopCargo button:nth-child(3)')
    yield 'resale'
    click('.shopActions button:last-child')
    check(read(F.CARGO_COUNT)===2,'Sale')
    click('#portBack')
    click('#leavePort')
    key('Escape')
    click('#titleSlots')
    click('#slotSave')
    check(!$('slotLoad').disabled,'Manual slot')
    click('#slotBack')
    click('#titleContinue')
  }
  const run=journeyTest()
  return async()=>{
    const result=run.next()
    if(result.done)return null
    scene=result.value
    paint()
    for(const t of document.getAnimations())if(t instanceof CSSTransition)t.finish()
    check(!$('error').textContent,$('error').textContent)
    audit()
    const portraits=[]
    await Promise.all(all('[style*="data:image/png"]').filter(el=>el.clientWidth).map(async el=>{
      const picture=new Image()
      picture.src=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)[1]
      await picture.decode()
      const {x,y,width,height}=el.getBoundingClientRect()
      portraits.push([x,y,width,height])
    }))
    return {name:scene,portraits}
  }
})()
void 0
