// Real docks in the packaged campaign, with isolated storage in webkit.m.
window.uiTest=(()=>{
  const trip=window.packTrip
  const get=selector=>document.querySelector(selector)
  const check=(ok,message)=>{if(!ok)throw Error(trip+' · '+message)}
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const data=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).join(',')
  function click(selector){
    const button=get(selector)
    check(button&&!button.disabled,'Disabled '+selector)
    button.scrollIntoView({block:'nearest'})
    const r=button.getBoundingClientRect()
    check(button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),'Covered '+selector)
    button.click();paint()
  }
  function travel(){
    for(let i=0;i<60&&(ship(F.UNDERWAY)||read(F.DESTINATION)>=0);i++){
      if(ship(F.PAUSED))game.act(F.PAUSE_FLIGHT)
      check(game.act(F.ADVANCE,3600),'Stopped')
      journey.checkpoint()
    }
    update();paint()
  }
  function* scenes(){
    const seed=trip==='wreck'?17:1
    click('#titleNew')
    $('worldSeed').value=String(seed)
    $('worldSeed').dispatchEvent(new Event('input',{bubbles:true}))
    click('#originFounders');click('#startWorld')
    if(trip==='relief'){
      check(game.act(F.TRANSFER,3),'Jump')
      travel()
      choose(8)
    }else if(trip==='empty')choose(4)
    else click('#firstPort')
    travel()
    click('#dock')
    const count=Number(get('#portOrders b').innerText)
    click('#portOrders')
    const rows=[...document.querySelectorAll('.jobChoice')]
    check(count===rows.length&&count===(trip==='empty'?0:2),'Board count '+count)
    for(const row of rows)check(row.querySelector('.jobNeed')&&job(F.JOB_NEED,Number(row.dataset.job))>0,'Reason')
    if(trip==='empty'){
      check(get('.jobTip')&&job(F.JOB_TIP_KIND)===F.JOB_DELIVERY&&job(F.JOB_TIP_PORT)%256===1,'Tip')
      check(get('.jobBody').innerText.includes('свободных заказов нет'),'No work')
      yield 'empty'
      click('#portBack');click('#leavePort')
    }else{
      const k=trip==='relief'?F.JOB_DELIVERY:trip==='wreck'?F.JOB_SALVAGE:F.JOB_DOWNLOAD
      const label='[data-job="'+k+'"]',before=data()
      const why=get(label+' .jobNeed').innerText
      yield trip
      click(label)
      check(get('.jobNeed').innerText===why,'Matching terms')
      if(trip==='relief')check(job(F.JOB_RELIEF,k)===1,'Relief')
      yield trip+'-terms'
      click('#portBack')
      check(data()===before,'Read only')
      const price=job(F.JOB_TOTAL,k)
      click(label);click('.jobMain')
      check(job(F.JOB_TOTAL)===price&&job(F.JOB_KIND)===k,'Terms signed')
      click('#portBack');click('#leavePort')
    }
    check(journey.save()&&journey.saveManual(),'Store voyage')
  }
  const route=scenes()
  return async()=>{
    const {value:name,done}=route.next()
    if(done)return null
    paint()
    check(!$('error').textContent,$('error').textContent)
    check(!canvas.getContext('webgl2').getError(),'WebGL')
    for(const node of document.querySelectorAll('#portScroll,.jobChoice,.jobNeed,.jobTip,.jobMain'))
      check(node.scrollWidth<=node.clientWidth+1&&(node.id==='portScroll'||node.scrollHeight<=node.clientHeight+1),'Clipped '+node.className)
    return {name,portraits:[]}
  }
})()
void 0
