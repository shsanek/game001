import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

for(const size of [[612,672],[1440,900]])for(const spend of [false,true]){
  store.clear()
  const page=loadPage(...size)
  const {F,$,advance,click,read,snapshot}=page
  const walk=node=>[node,...node.children.flatMap(walk)]
  const rows=cl=>walk($(cl.startsWith('job')?'portJobs':'portContent')).filter(e=>e.className===cl)
  const action=label=>walk($('portJobs')).find(e=>e.onclick&&e.innerHTML.includes(label))
  const select=label=>{
    assert.ok(action(label),'missing button '+label)
    action(label).onclick()
    page.paint()
  }
  click('firstPort');advance(64);click('dock');click('portOrders')
  select('Забрать звёздный архив')
  select('Принять заказ')
  assert.equal(read(F.CREDITS),1031)
  if(spend){
    click('portBack');click('portMarket')
    const filter=rows('stockFilter')[0]
    filter.value='trade';filter.onchange()
    if(!rows('shopActions').length)rows('inspectStock')[0].onclick()
    for(let i=0;i<3;i++)rows('shopActions')[0].children[0].onclick()
    assert.equal(read(F.CREDITS),119)
    click('portBack');click('portOrders')
  }
  const due=spend?119:276
  select('Отменить заказ')
  const help=()=>rows('jobHelp').map(e=>e.innerHTML).join(' ')
  assert.ok(help().includes('заказчику '+due+' кр.'))
  assert.equal(help().includes('Остаток простят'),spend)
  select('Отменить заказ')
  assert.equal(read(F.CREDITS),spend?0:755)
  assert.ok(rows('jobReceipt')[0].innerHTML.includes('−'+due+' кр.'))
  select('Доставить')
  assert.ok(help().includes('отрицательной известности'))
  select('Торг')
  assert.ok(!action('Увеличить аванс'))
  select('Поднять плату')
  select('Принять заказ')
  assert.equal(read(F.CREDITS),spend?0:755)
  assert.deepEqual(loadPage(...size).snapshot(),snapshot())
}
console.log('Advances17 UI: full and partial refunds, confirmation, history and negotiation at 2 sizes')
