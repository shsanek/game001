import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const page=loadPage(w,h)
  const {game,F,$,read,click,advance,key}=page
  const get=(k,n=-1)=>game.readGame(F.JOB,n,k)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  const contents=()=>nodes($('portJobs')).map(n=>n.innerHTML).join(' ')
  const order=label=>{
    const button=nodes($('portJobs')).find(n=>n.onclick && n.innerHTML?.includes(label))
    assert.ok(button,'order control '+label)
    button.onclick();page.paint()
  }
  click('firstPort');advance(64)
  key('KeyJ')
  assert.match($('records').innerHTML,/Дальше · доставка \+55%.*защитой от 40.*12-го дня/)
  key('KeyJ')
  click('dock');click('portOrders')
  assert.match(contents(),/известность 0\/30.*спрос \+20%/)
  assert.equal(get(F.JOB_ID,F.JOB_ARCHIVE),-1)
  for(const id of [2,0]){
    order('Доставить')
    if(id===2)assert.match(contents(),/Фитогель.*20%.*Прямой путь.*45 кр. на оклады/)
    const total=get(F.JOB_TOTAL,F.JOB_DELIVERY)
    order('Принять заказ')
    order('Вылететь к цели')
    for(let i=0;i<500&&read(F.DOCKED)!==id;i++)advance(1)
    assert.equal(read(F.DOCKED),id)
    assert.equal(get(F.JOB_TOTAL),total)
    click('jobRoute');order('Сдать за')
  }
  assert.equal(get(F.JOB_GRADE),1)
  assert.match(contents(),/Дальше · доставка \+125%.*сила 30\/60.*лазарет/)
  order('Доставить')
  assert.match(contents(),/Ставка \+55%/)
  assert.deepEqual(loadPage(w,h).snapshot(),page.snapshot())
  const archive=loadPage(w,h,true,'',false,()=>30,new Map())
  archive.click('firstPort');archive.advance(64)
  archive.click('dock');archive.click('portOrders')
  const controls=()=>nodes(archive.$('portJobs'))
  controls().find(n=>n.onclick&&n.innerHTML?.includes('Забрать звёздный архив')).onclick()
  assert.match(controls().map(n=>n.innerHTML).join(' '),/Прыжки туда и обратно.*провизии.*оклады/)
}
console.log('Pressure18: journal, quote, distance, premium and upgrade verified at 612 and 1440')
