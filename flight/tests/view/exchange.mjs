import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const legacy=JSON.parse(gunzipSync(readFileSync('tests/core/start17-legacy.json.gz')))

// Keep the two scrollable panels, the current selection and the actions
// separate. All balances, inventory and fit projections use the packed Wasm.
const walk=node=>[node,...node.children.flatMap(walk)]
const prevent={preventDefault(){}}
for(const [w,h] of [[612,672],[1241,761],[1440,900]]){
  store.clear()
  // Keep the 50-item stress case on the pre-rebalance settlers save.
  // The next case uses a new company with its actual starting outfit.
  store.set('astera.stellar',legacy.start2)
  const {game,F,$,read,key,advance,click,snapshot}=loadPage(w,h,false,'',true)
  click('titleContinue')
  key('Digit1');advance(64);key('KeyD')
  assert.ok($('portPanel').open)
  click('portMarket')
  const rows=name=>walk($('portContent')).filter(e=>e.className===name)
  const one=name=>rows(name)[0]
  const at=(column,i)=>one(column?'shopCargo':'shopList').children[i]
  const filter=(side,value)=>{
    const control=rows('stockFilter')[side]
    control.value=value
    control.onchange()
  }
  const action=text=>{
    const button=one('shopActions').children.find(e=>e.textContent.includes(text))
    assert.ok(button&&!button.disabled,text)
    button.onclick()
  }
  const drag=(tile,side)=>{
    let started=false,accepted=false
    tile.ondragstart({dataTransfer:{setData(){started=true}},...prevent})
    const panel=rows('exchangeSide')[side]
    panel.ondragover({preventDefault(){accepted=true}})
    panel.ondrop(prevent)
    tile.ondragend()
    return started&&accepted
  }
  function hover(button){
    let box
    const saved=button.title
    button.closest=()=>({append(tip){
      box=tip
      box.offsetWidth=250;box.offsetHeight=136
      box.remove=()=>{box=null}
    }})
    button.getBoundingClientRect=()=>({left:w-98,right:w-33,y:h-130,height:63})
    button.onpointerenter({pointerType:'mouse'})
    assert.equal(box.role,'tooltip')
    assert.ok(parseInt(box.style.left)+box.offsetWidth<w)
    assert.ok(parseInt(box.style.top)+box.offsetHeight<h)
    const text=box.innerHTML
    button.onpointerleave()
    assert.equal(box,null)
    assert.equal(button.title,saved)
    return text
  }
  const arc=F.SUPPLY_COUNT+F.ARC,initial=read(F.CREDITS)
  const cost=game.readGame(F.MARKET,arc,F.BUY_PRICE)
  assert.equal(rows('exchangeSide').length,2)
  const available=Array.from({length:F.SUPPLY_COUNT+F.ITEM_KIND_COUNT},(_,i)=>i)
    .filter(i=>game.readGame(F.MARKET,i,F.STOCK)>=0)
  const local=game.readGame(F.TRADE,read(F.DOCKED),F.PRODUCES),imported=game.readGame(F.TRADE,read(F.DOCKED),F.IMPORTS)
  assert.ok(local>=0&&imported>=0&&local!==imported)
  assert.equal(one('shopList').children.length,available.length+2)
  const arcTile=()=>one('shopList').children.find(e=>e.title.includes(' · Тесак А-1 · '))
  assert.ok(!one('shopCargo').children.length)
  assert.match(one('compareMember').children[0].style.backgroundImage,/portrait:0\//)
  const saved=snapshot()
  assert.equal(one('shopInfo'),undefined)
  assert.match(hover(arcTile()),/Абордажный тесак А-1 «Лоцман».*Карабин К-2Ш.*Сейчас.*С вещью.*Разница.*Контакт.*ОД.*Купить/)
  assert.equal(hover(one('shopList').children.find(e=>e.title.includes(' · Карабин К-2Ш · '))).match(/Карабин со штыком К-2Ш «Десант»/g).length,1)
  assert.match(hover(at(0,F.FOOD_PACK)),/Рейсовый паёк П-25 «Смена» ×25.*Провизия.*Питание.*кр\./)
  assert.equal(drag(arcTile(),0),false)
  assert.deepEqual(snapshot(),saved)
  assert.equal(drag(arcTile(),1),true)
  assert.equal(read(F.CREDITS),initial-cost)
  assert.equal(read(F.CARGO_COUNT),1)
  const value=game.readGame(F.CARGO,0,F.SELL_PRICE)
  assert.match(hover(at(1,0)),/Абордажный тесак А-1 «Лоцман».*Продать/)
  assert.equal(drag(at(1,0),0),true)
  assert.equal(read(F.CREDITS),initial-cost+value)
  assert.equal(read(F.CARGO_COUNT),0)
  filter(0,'modules')
  filter(1,'cells')
  assert.ok(!one('shopCargo').children.length)
  at(0,F.ARC).onclick()
  const member=one('compareMember').children[1]
  member.value='2';member.onchange()
  one('slotTitle').children[1].onclick()
  assert.match(one('compareMember').children[0].style.backgroundImage,/portrait:2\//)
  const cash=read(F.CREDITS)
  action('Купить и примерить')
  assert.equal(read(F.CREDITS),cash-cost)
  assert.match($('kitApply').textContent,/В сумку/)
  assert.match(hover($('kitList').children[0]),/Абордажный тесак А-1 «Лоцман».*В сумке.*Винтовка К-2Д.*С вещью/)
  assert.match(hover($('crewModule')),/Абордажный тесак А-1 «Лоцман».*В руках.*Карабин К-2Ш.*С вещью/)
  key('Escape');key('Escape')
  assert.equal(at(0,F.ARC).getAttribute('aria-pressed'),'true')
  assert.equal(one('slotTitle').children[1].getAttribute('aria-pressed'),'true')
  assert.equal(rows('stockFilter')[1].value,'cells')
  assert.equal(one('shopCargo').children.length,0)
  filter(1,'all')
  assert.equal(one('shopCargo').children.length,1)
  assert.equal(drag(at(0,F.ARC),1),true)
  assert.equal(read(F.CREDITS),cash-2*cost)
  assert.equal(drag(at(0,F.ARC),1),false)
  at(0,F.ARC).onclick()
  assert.ok(one('shopActions').children.every(b=>b.disabled))
  assert.match(one('shopShort').textContent,/Нет в наличии/)
  click('portBack');click('portMarket')
  assert.equal(at(0,F.ARC).getAttribute('aria-pressed'),'true')
  assert.equal(rows('stockFilter')[0].value,'modules')

  // Strip eight complete loadouts through the normal roster controls.
  // This exercises repeated kinds, price by serial, filtering, and scrolling
  // with fifty physical items, without introducing fictitious game content.
  key('KeyI')
  for(let i=0;i<8;i++){
    $('crewLine').children[i].onclick()
    for(const slot of ['crewBackup','crewSpare','crewModule','crewBattery','crewHelmet','crewSuit']){
      click(slot)
      click(['crewBackup','crewSpare'].includes(slot)?'kitAlternate':'kitApply')
    }
  }
  assert.equal(read(F.CARGO_COUNT),50)
  assert.equal($('kitList').children.length,50)
  assert.equal($('crewLine').children.length,12)
  const win=$('kitFilter')
  win.value='armor';win.onchange()
  assert.equal($('kitList').children.length,16)
  click('crewBack')
  const hold=one('shopCargo')
  assert.equal(hold.children.length,50)
  assert.match(at(1,49).innerHTML,/itemIcon.*stockPrice.*stockWear/)
  hold.clientWidth=w===612?264:560
  const cols=w===612?4:8
  let focus
  hold.children.forEach((b,i)=>{b.offsetWidth=hold.clientWidth/cols-2;b.focus=()=>{focus=i}})
  at(1,0).onkeydown({...prevent,code:'ArrowDown'})
  assert.equal(focus,cols)
  at(1,cols).onkeydown({...prevent,code:'End'})
  assert.equal(focus,49)
  hold.scrollTop=117;hold.onscroll()
  at(1,49).onclick()
  action('К снаряжению')
  assert.match($('kitInfo').innerHTML,/Корпус/)
  click('crewBack')
  assert.equal(one('shopCargo').scrollTop,117)
  assert.equal(at(1,49).getAttribute('aria-pressed'),'true')
  const sold=game.readGame(F.CARGO,49,F.SERIAL),credit=read(F.CREDITS)
  const resale=game.readGame(F.CARGO,49,F.SELL_PRICE)
  filter(1,'armor')
  assert.equal(one('shopCargo').children.length,16)
  action('Продать')
  assert.equal(read(F.CREDITS),credit+resale)
  assert.equal(read(F.CARGO_COUNT),49)
  for(let i=0;i<49;i++)assert.notEqual(game.readGame(F.CARGO,i,F.SERIAL),sold)
  assert.deepEqual(loadPage(w,h).snapshot(),snapshot())
  filter(0,'packs')
  at(0,F.TOOL_PACK).onclick()
  while(!one('shopActions').children[0].disabled)action('Купить')
  const before=snapshot()
  assert.match(one('shopShort').textContent,/Не хватает/)
  assert.equal(drag(at(0,F.TOOL_PACK),1),false)
  one('shopActions').children[0].onclick()
  assert.deepEqual(snapshot(),before)
}
// The worn helmet in the first merchant's catalogue has an exact test
// case in this seed. Compare a preview, a pinned card and a real purchase.
store.clear()
{
  const {game,F,$,read,key,advance,click,snapshot}=loadPage(1241,761,false,'',false,()=>3057)
  const one=cl=>walk($('portContent')).find(el=>el.className===cl)
  key('Digit1');advance(100);key('KeyD');click('portMarket')
  const dust=()=>one('shopList').children.find(tile=>tile.title.includes(' · Капюшон Р-1Ш · '))
  const inspect=()=>one('inspectStock').onclick()
  const check=html=>{
    assert.match(html,/Защитный капюшон Р-1Ш.*Шлем · I класс.*Прочность.*9\/20.*Лев · Голова.*Сейчас · Каска Р-3Ш/)
    assert.equal(html.match(/9\/20/g).length,1)
    assert.match(html,/Сейчас<\/th><th[^>]*>С вещью<\/th><th[^>]*>Разница/)
    const table=html.match(/<tbody>(.*)<\/tbody>/)[1]
    const rows=[...table.matchAll(/<tr>(.*?)<\/tr>/g)].map(m=>m[1])
    const marks=new Set()
    const expected=[
      ['head','Защита головы',70,9,'loss','−61'],
      ['load','Нагрузка',18,14,'gain','−4'],
      ['stamina','Запас сил',83,87,'gain','+4'],
      ['initiative','Инициатива',79,83,'gain','+4']
    ]
    assert.equal(rows.length,expected.length)
    expected.forEach(([icon,label,was,then,color,delta],i)=>{
      const row=rows[i]
      assert.ok(row.includes('data-stat="'+icon+'"')&&row.includes(label))
      assert.ok(row.includes('<td>'+was+'</td><td>'+then+'</td><td><span class="'+color+'">'+delta+'</span>'))
      marks.add(row.match(/<path d="([^"]+)"/)[1])
    })
    assert.equal(marks.size,4)
    assert.doesNotMatch(table,/Цена|База|Купить|кр\./)
    assert.match(html,/data-stat="price".*База.*30 кр\./)
    return table
  }
  const initial=snapshot(),cash=read(F.CREDITS)
  dust().onclick()
  const card=one('shopInfo').innerHTML
  const table=check(card)
  assert.match(card,new RegExp('Купить.*16 кр.*Остаток.*'+(cash-16)+' кр'))
  assert.equal(dust().getAttribute('aria-expanded'),'true')
  one('stockClose').onclick()
  assert.equal(one('shopInfo'),undefined)
  assert.equal(dust().getAttribute('aria-pressed'),'true')
  inspect()
  assert.equal(one('shopInfo').innerHTML,card)
  $('portPanel').onkeydown({code:'Escape',target:{},preventDefault(){},stopPropagation(){}})
  assert.equal(one('shopInfo'),undefined)
  assert.ok($('portPanel').open)
  assert.deepEqual(initial,snapshot())
  one('shopActions').children[1].onclick()
  assert.equal(read(F.CREDITS),cash-16)
  assert.equal(check($('kitInfo').innerHTML),table)
  click('kitApply')
  for(const [key,value] of [[F.LOAD,14],[F.MAX_FATIGUE,87],[F.INITIATIVE,83],[F.HEAD_ARMOR,9]]){
    assert.equal(game.readGame(F.PERSON,0,key),value)
  }
}
console.log('Exchange UI: grids, keyboard, 50 items, serials, helmet preview, fitting and signed differences OK')
