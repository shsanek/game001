import assert from 'node:assert/strict'
import {loadPage,store} from './packed.mjs'

// Real packed Wasm, page handlers and storage. No browser required.
for (const [w,h] of [[612,672],[1440,900]]) {
  store.clear()
  const page=loadPage(w,h,false,'',false,()=>5)
  const {game,F,$,read,click,advance,key}=page
  const get=(k,n=-1)=>game.readGame(F.JOB,n,k)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  const contents=()=>nodes($('portJobs')).map(n=>n.innerHTML).join(' ')
  const order=label=>{
    const button=nodes($('portJobs')).find(n=>n.onclick && n.innerHTML?.includes(label))
    assert.ok(button,'order control '+label)
    button.onclick()
    page.paint()
  }
  const until=pred=>{
    for(let i=0;i<500;i++){
      advance(1)
      if(pred())return
    }
    assert.fail('course stalled at '+read(F.WORLD_TICKS))
  }
  assert.equal(read(F.WORLD_SEED),5)
  click('firstPort')
  until(()=>read(F.DOCKED)===0)
  click('dock')
  click('portOrders')
  order('Доставить')
  assert.match(contents(),/Риск ◆◆◆/)
  assert.match(contents(),/перехват пиратами/)
  assert.match(contents(),/точку в стороне/)
  assert.equal(get(F.JOB_RATING,F.JOB_DELIVERY),3)
  const total=get(F.JOB_TOTAL,F.JOB_DELIVERY)
  order('Принять заказ')
  order('Вылететь к цели')
  assert.match($('jobDestination').textContent,/К цели.*◆◆◆/)
  assert.match($('courseBill').textContent,/риск высокий/)
  until(()=>!$('pirateContact').hidden)
  assert.equal(game.readGame(F.SHIP,0,F.PAUSED),1)
  assert.equal(game.readGame(F.FLEET,-1,F.FLEET_PENDING),-1)
  assert.match($('pirateOrder').textContent,/смените курс/)
  const warning=page.snapshot()
  key('KeyJ')
  assert.match($('records').innerHTML,/Риск ◆◆◆/)
  key('KeyJ')
  assert.equal(get(F.JOB_TOTAL),total)
  assert.deepEqual(loadPage(w,h).snapshot(),warning)
  key('Space')
  until(()=>$('boardingNotice').open)
  assert.match($('boardingOrigin').textContent,/Корабль/)
  assert.equal(get(F.JOB_TOTAL),total)
  assert.equal(read(F.PORT_OPEN),0)
}
console.log('17 risk UI: fixed contract amount, course grade, warning, journal, reload and contact at both widths')
