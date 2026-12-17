import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Both sides of the actual packed market. Leave the engine, cash, prices,
// serials and save layer in place. The DOM and drawing use packed.mjs.
const walk=node=>[node,...node.children.flatMap(walk)]
for(const size of [[612,672],[1241,761],[1440,900]]){
  store.clear()
  const {game,F,$,read,key,advance,click,snapshot}=loadPage(...size)
  const rows=cl=>walk($('portContent')).filter(e=>e.className===cl)
  const one=cl=>rows(cl)[0]
  const detail=()=>{
    if(!one('shopInfo'))one('inspectStock').onclick()
    return one('shopInfo').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
  }
  const filter=(n,value)=>{
    const el=rows('stockFilter')[n];el.value=value;el.onchange()
  }
  const action=()=>{
    const [button]=one('shopActions').children
    assert.ok(button&&!button.disabled)
    button.onclick()
  }
  const drag=(tile,n)=>{
    const dest=rows('exchangeSide')[n]
    let ok=false
    tile.ondragstart({dataTransfer:{setData(){}}})
    dest.ondragover({preventDefault(){ok=true}})
    dest.ondrop({preventDefault(){}})
    assert.ok(ok)
  }
  key('Digit1');advance(64)
  assert.equal(read(F.DOCKED),0)
  assert.match($('supplyHud').innerHTML,/Запас на /)
  key('KeyD')
  assert.match($('portMarket').title,/Фитогель.*Гелиодрузы/)
  click('portMarket')
  filter(0,'trade')
  const shop=()=>one('shopList').children,hold=()=>one('shopCargo').children
  assert.equal(shop().length,2)
  assert.notEqual(shop()[0].innerHTML,shop()[1].innerHTML)
  assert.match(shop()[0].title,/Местный.*×3.*Фитогель.*304 кр/)
  assert.match(shop()[1].title,/Привозной.*Титанат/)
  assert.match(detail(),/0\/8.*4-й день.*Алькор.*314 кр.*Примут 4.*Разница \+10.*В пути.*Прибытие.*Провизия 6.*Оклад 45 кр.*Риск.*рассвет.*Маяк.*331 кр/)
  const before=read(F.CREDITS)
  action()
  drag(shop()[0],1)
  assert.equal(read(F.CREDITS),before-608)
  assert.equal(read(F.CARGO_COUNT),2)
  assert.equal(read(F.TRADE_LOAD),2)
  assert.equal(snapshot()[4],40)
  assert.deepEqual(loadPage(...size).snapshot(),snapshot())
  filter(1,'trade')
  assert.equal(hold().length,2)
  assert.match(detail(),/Приют.*Уплачено 304.*Разница −259.*выкуп 15%.*Продать 45/)
  assert.equal(one('shopActions').children.length,1)
  key('KeyI')
  assert.match($('kitInfo').innerHTML,/Фитогель.*Уплачено.*304/)
  assert.ok($('kitApply').hidden&&$('kitRepair').hidden)
  assert.equal($('kitList').children.length,2)
  key('Escape');key('Escape')
  click('portBack');click('leavePort');key('KeyL')
  assert.equal(read(F.GROUND_PLANET),0)
  key('KeyD');click('portMarket')
  filter(0,'trade')
  assert.match(shop()[0].title,/×1/)
  click('portBack');click('leavePort')
  key('Digit2');advance(28)
  assert.equal(read(F.DOCKED),1)
  key('KeyD')
  assert.match($('portMarket').title,/Светосмола.*Фитогель ×3/)
  click('portCargo')
  assert.match(detail(),/Уплачено 304.*Примут 3.*Разница \+27.*Продать 331/)
  drag(hold()[0],0)
  assert.equal(read(F.CREDITS),before-608+331)
  assert.match($('portNotice').textContent,/Фитогель.*разница \+27/)
  assert.match(detail(),/Примут 2.*Разница \+7.*Продать 311/)
  action()
  assert.equal(read(F.CREDITS),before+34)
  assert.equal(read(F.TRADE_LOAD),0)
  assert.equal(hold().length,0)
  click('portBack')
  assert.match($('portMarket').title,/Фитогель ×1/)
  click('portAccount')
  const ledger=walk(one('portLedger')).map(e=>e.textContent).filter(Boolean).join(' ')
  assert.match(ledger,/Продажа грузов \+642.*Покупка грузов −608/)
  assert.deepEqual(loadPage(...size).snapshot(),snapshot())
  assert.equal(game.readGame(F.TRADE,1,F.NEEDS),F.PHYTOGEL)
}
console.log('Trade17 UI: orbital and surface markets, cards, bill, cargo, filtering, drag, balances and reload at three sizes')
