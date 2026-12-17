// Use tests/view/webkit.sh --start in an ephemeral WebKit view.
window.uiTest=(()=>{
  function check(condition,message){if(!condition)throw Error(innerWidth+' · '+message)}
  const get=selector=>document.querySelector(selector)
  function click(selector){
    const el=get(selector)
    check(el&&!el.disabled,'Disabled '+selector)
    const r=el.getBoundingClientRect()
    check(el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    el.click()
    paint()
  }
  function* scenes(){
    click('#titleNew')
    $('worldSeed').value='42'
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    for(const [id,n,c] of [['Couriers',2,700],['Settlers',12,900],['Founders',3,800]]){
      click('#origin'+id)
      check($('originPeople').children.length===n,'count')
      check($('originStock').innerText.includes(c+' кр.'),'budget')
      yield id.toLowerCase()
    }
    click('#startWorld')
    click('#firstPort')
    for(let i=0;i<1000&&read(F.DOCKED)!==0;i++){
      check(game.act(F.ADVANCE,6,0,0),'flight')
      journey.checkpoint()
      if(follow)camera.follow(...craft())
    }
    paint()
    click('#dock')
    click('#portHire')
    check(read(F.CREDITS)===755,'pay')
    check(get('.candidateKit').innerText.includes('Голова 20'),'helmet')
    yield 'hire'
    click('.tryHire')
    click('.signHire')
    check(read(F.CREDITS)===360,'updated amount')
    yield 'hired'
    click('.candidateRow:nth-child(2)')
    check($('portNotice').textContent.includes('47 кр.'),'payroll warning')
    yield 'pay'
    click('#portBack')
    click('#portShip')
    click('#shipYardTab')
    yield 'yard'
    click('#shipClose')
    if($('portPanel').open)click('#leavePort')
    check(journey.saveManual(),'manual slot')
  }
  const run=scenes()
  return async()=>{
    const {value:name,done}=run.next()
    if(done)return null
    paint()
    for(const anim of document.getAnimations())if(anim instanceof CSSTransition)anim.finish()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL2')
    const visible=selector=>Array.from(document.querySelectorAll(selector)).filter(el=>el.clientWidth)
    for(const el of visible('#newWorld,#originPeople,#originStock,#portScroll,.candidateList,.candidateKit,#portNotice')){
      check(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,'overflow '+el.id+' '+el.className)
    }
    const portraits=[]
    await Promise.all(visible('.originFace,.candidateFace').map(async el=>{
      const source=el.style.backgroundImage.match(/url\(["']?(data:image\/png[^"')]+)/)
      check(source,'portrait')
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
