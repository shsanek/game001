import assert from 'node:assert/strict'
import {loadPage,store} from './packed.mjs'
import {hireElements} from './hire-helpers.mjs'

const exercise='astera.training.wide'
const select=(p,id)=>p.$('queue').onclick({target:{closest:()=>({dataset:{unit:id}})}})
const hover=(p,id)=>{
  p.$('queue').onpointerover({target:{closest:()=>({dataset:{unit:id}})}})
  p.paint()
}
const save=p=>p.snapshot().toString('base64')
const text=el=>el.innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
const unit=(p,id,k)=>p.game.readGame(p.F.UNIT,id,k)
const zone=(p,id)=>p.game.readGame(p.F.TILE,id,p.F.ACTION_ZONE)
function wearer(p,kind){
  const {F,game,read}=p
  for(let id=0;id<read(F.CREW_COUNT);id++)if(game.itemInfo(id,F.MODULE,F.KIND)===kind)return id
  assert.fail('Missing module '+kind)
}
function opponent(p,distance){
  const {F,game,read}=p,from=unit(p,read(F.ACTIVE),F.CELL)
  for(let id=read(F.BATTLE_LIMIT);id<read(F.UNITS);id++){
    const cell=unit(p,id,F.CELL)
    if(cell>=0&&game.readGame(F.TILE,cell,F.VISIBLE)&&game.hexDistance(from,cell)===distance)return id
  }
  assert.fail('No visible opponent at distance '+distance)
}
function until(p,round,id){
  const {F,game,read}=p
  for(let n=0;read(F.ACTIVE)!==id||read(F.ROUND)!==round;n++){
    assert.ok(n<250,'missed turn')
    assert.ok(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0))
  }
}

for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const training=()=>{
    const page=loadPage(w,h,true,'',true)
    page.click('titleTraining')
    return page
  }
  const first=training(),{F}=first
  assert.equal(first.read(F.DISTRICT_LAYOUT),19)
  assert.deepEqual([0,1,2,3].map(id=>unit(first,id,F.COMBAT_ROLE)),[F.ROLE_GUARD,F.ROLE_REACH,F.ROLE_CLOSE,F.ROLE_RANGED])
  const initial=first.snapshot()
  const at=unit(first,0,F.CELL)
  assert.match(first.$('handRole').innerHTML,/Защитник/)
  assert.match(first.$('orders').innerHTML,/Касание.*Заслон.*На себя/)
  assert.match(first.$('queue').innerHTML,/Вторая линия/)
  assert.match(first.$('queue').innerHTML,/unseen/)
  for(const [,button] of first.$('queue').innerHTML.matchAll(/(<button .*?<\/button>)/g)){
    if(button.includes('unseen'))assert.doesNotMatch(button,/role-icon|data-actor|Стрелок|Вторая линия/)
    else assert.match(button,/role-icon/)
  }
  // An order before the very first move has to survive reopening too.
  first.key('Digit2')
  hover(first,1)
  assert.equal(first.game.actionInfo(F.AIM_CELL),at)
  assert.equal(first.game.actionInfo(F.SELF_TARGET),1)
  assert.equal(zone(first,at),1)
  assert.equal(zone(first,unit(first,1,F.CELL)),0)
  assert.deepEqual(first.snapshot(),initial)
  const p=training()
  assert.equal(p.game.actionInfo(F.ACTION_TYPE),F.GUARD_WALL)
  assert.match(text(p.$('details')),/Заслон.*\+15 → \+30.*Соседям \+15/)
  p.key('Enter')
  assert.deepEqual([0,1].map(id=>unit(p,id,F.PROTECTION)),[30,15])
  assert.equal(unit(p,1,F.GUARD_SOURCE),0)
  assert.match(p.$('latest').textContent,/Заслон.*\+30/)
  assert.doesNotMatch(p.$('latest').textContent,/Бросок|Промах|Реверс/)
  select(p,1)
  assert.match(text(p.$('details')),/Вторая линия.*Заслон \+15.*Лев/)
  p.click('targetFace')
  assert.match(text(p.$('statusPanel')),/Защитник.*Вторая линия.*Заслон \+15.*Лев/)
  p.key('Escape')
  // An incompatible selection is disarmed before any self-target preview.
  p.key('Digit2')
  assert.equal(p.read(F.SELECTED),at)
  assert.equal(p.game.actionInfo(F.REASON),F.ACTIVE_STANCE)
  assert.match(text(p.$('route')),/Уже действует/)
  const spent=p.snapshot()
  assert.ok(p.$('move').disabled)
  p.key('Enter')
  assert.deepEqual(p.snapshot(),spent)
  p.key('Escape')
  const resumed=training()
  assert.equal(unit(resumed,1,F.PROTECTION),15)
  resumed.click('results')
  assert.match(text(resumed.$('battleLog')),/Заслон.*\+30.*соседям \+15/i)
  assert.doesNotMatch(text(resumed.$('battleLog')),/Реверс|Бросок/)
  resumed.key('Escape')
  resumed.click('inHand')
  resumed.click('equipModule')
  assert.match(resumed.$('handRole').innerHTML,/Ближний бой/)
  // A second guard still covers the neighbour passively on this landing.
  assert.equal(unit(resumed,0,F.GUARDING),0)
  const other=unit(resumed,1,F.GUARD_SOURCE)
  assert.ok(other>0&&unit(resumed,other,F.COMBAT_ROLE)===F.ROLE_GUARD)
  assert.ok(resumed.game.contact(unit(resumed,other,F.CELL),unit(resumed,1,F.CELL)))
  assert.equal(unit(resumed,1,F.PROTECTION),5)
  assert.equal(resumed.read(F.REMAINING_COMMAND),F.END_TURN)
  resumed.advance(8)
  assert.equal(resumed.read(F.ACTIVE),wearer(resumed,F.MOD_GLINT))
  assert.match(resumed.$('handRole').innerHTML,/Стрелок/)
  assert.match(text(resumed.$('orders')),/Импульс 4 ОД 2–6.*Фокус 7 ОД 2–7/)
  resumed.key('Digit1')
  assert.match(text(resumed.$('route')),/−1 заряд/)
  resumed.click('restart');resumed.click('restart')
  assert.deepEqual(resumed.snapshot(),initial)
  // Self-targeting must also work in slot three and from an ally's hex.
  const source=loadPage(w,h,true)
  const g=source.game
  assert.ok(g.startFormation(42,F.SURFACE,0))
  const whip=wearer(source,F.MOD_WHIP)
  until(source,1,whip)
  store.set(exercise,save(source))
  const counter=training()
  select(counter,0)
  counter.key('Digit3')
  assert.equal(counter.game.actionInfo(F.ACTION_TYPE),F.WHIP_RETURN)
  assert.equal(counter.read(F.SELECTED),unit(counter,whip,F.CELL))
  counter.key('Enter')
  assert.equal(unit(counter,whip,F.DEFLECTING),1)
  assert.match(counter.$('latest').textContent,/Реверс.*Ответ на промах/)
  assert.ok(g.startFormation(3,F.SURFACE,0))
  until(source,5,wearer(source,F.MOD_PIKE))
  store.set(exercise,save(source))
  const close=training()
  close.key('Digit1')
  select(close,opponent(close,1))
  assert.equal(close.game.actionInfo(F.CONTACT_PENALTY),-15)
  assert.match(text(close.$('details')),/Выпад.*Вплотную −15/)
  close.key('Enter')
  close.click('results')
  assert.match(text(close.$('battleLog')),/Выпад.*вплотную −15/)
  // A real campaign. No fixture memory edits. Replay the first encounter,
  // then complete the order after reloading the same campaign.
  store.clear()
  assert.ok(g.startCampaign(42,F.START_SETTLERS))
  const fly=()=>{
    if(g.readGame(F.SHIP,0,F.PAUSED))assert.ok(g.act(F.PAUSE_FLIGHT,0,0,0))
    assert.ok(g.act(F.ADVANCE,3600,0,0))
  }
  assert.ok(g.act(F.SELECT,0,0,0))
  for(let n=0;g.readGame(F.SHIP,0,F.UNDERWAY);n++){assert.ok(n<5);fly()}
  assert.ok(g.act(F.DESCEND)&&g.act(F.PURSUE,0))
  for(let n=0;g.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;n++){assert.ok(n<5);fly()}
  assert.ok(g.act(F.INTERCEPT))
  assert.equal(source.read(F.DISTRICT_LAYOUT),19)
  const guard=wearer(source,F.MOD_GUARD),pike=wearer(source,F.MOD_PIKE)
  until(source,2,guard)
  const bridge=unit(source,guard,F.CELL)
  assert.ok(g.act(F.ATTACK_SKILL,guard,bridge,F.GUARD_WALL))
  assert.equal(unit(source,pike,F.GUARD_SOURCE),guard)
  until(source,3,pike)
  store.set('astera.stellar',save(source))
  const fight=loadPage(w,h,true)
  fight.key('Digit1')
  assert.match(text(fight.$('orders')),/Выпад 6 ОД 1–2/)
  const before=fight.snapshot()
  const foe=opponent(fight,2)
  hover(fight,foe)
  assert.equal(fight.game.actionInfo(F.REACH_CELL),bridge)
  assert.match(text(fight.$('details')),/Выпад 52%.*Через союзника · Лев/)
  assert.equal(fight.$('move').disabled,true)
  fight.key('Enter')
  assert.deepEqual(fight.snapshot(),before)
  fight.key('KeyN')
  const pinned=fight.snapshot()
  const target=unit(fight,foe,F.CELL)
  assert.equal(fight.read(F.SELECTED),target)
  assert.equal(zone(fight,target),1)
  hover(fight,guard)
  assert.equal(fight.game.actionInfo(F.AIM_CELL),target)
  assert.equal(fight.game.actionInfo(F.CHARGE_COST),0)
  assert.equal(fight.read(F.PLANNED_ACTION),F.PIKE_REACH)
  assert.deepEqual(fight.snapshot(),pinned)
  const loaded=loadPage(w,h,true)
  assert.deepEqual(loaded.snapshot(),pinned)
  assert.equal(loaded.game.actionInfo(F.REACH_CELL),bridge)
  assert.equal(loaded.game.readGame(F.TILE,bridge,F.OCCUPANT),guard)
  assert.equal(loaded.$('move').disabled,false)
  loaded.key('Enter')
  assert.equal(loaded.read(F.OUTCOME),F.VICTORY)
  assert.equal(loaded.game.readGame(F.ACTION,0,F.REACH_CELL),bridge)
  assert.equal(loaded.game.readGame(F.ACTION,0,F.VICTIM),foe)
  loaded.click('reportJournal')
  assert.match(text(loaded.$('battleLog')),new RegExp('Выпад.*через гекс '+(bridge+1)+'\\b'))
  // Market, cargo and hire use the same role label but different sources.
  store.clear()
  const port=loadPage(w,h,true)
  const {$,click,advance}=port
  click('firstPort');advance(80);click('dock');click('portHire')
  const labels=['Без модуля','Ближний бой','Вторая линия','Защитник','Стрелок','Гибрид']
  for(let i=0;i<port.read(F.APPLICANTS);i++){
    hireElements($).rows[i].onclick()
    const {rows,find}=hireElements($)
    const role=port.game.readGame(F.APPLICANT,i,F.COMBAT_ROLE)
    assert.ok(rows[i].title.includes(labels[role]))
    assert.ok(text(find('candidateRole')).includes(labels[role]))
    if(role===F.ROLE_RANGED)assert.match(text(find('candidateRole')),/2–[5-7] гексов.*Заряд/)
  }
  click('portBack');click('portMarket')
  const walk=e=>[e,...e.children.flatMap(walk)]
  const all=cl=>walk($('portContent')).filter(e=>e.className===cl)
  function filter(key,source=0){
    const select=all('stockFilter')[source]
    select.value=key
    select.onchange()
    return all(source?'shopCargo':'shopList')[0].children
  }
  assert.ok(filter('far').every(b=>b.title.includes('Стрелок')))
  assert.ok(filter('near').every(b=>b.title.includes('Ближний бой')))
  assert.ok(filter('hybrid').every(b=>b.title.includes('Гибрид')))
  const icons=new Set()
  for(const [key,name,detail] of [['reach','Пика',/Вторая линия.*1–2 гекса.*−15/],['guard','Щит',/Защитник.*Заслон.*\+30/]]){
    const rows=filter(key)
    assert.equal(rows.length,1)
    assert.ok(rows[0].title.includes(name))
    icons.add(rows[0].innerHTML.match(/<svg class="itemIcon".*?<\/svg>/)[0])
    rows[0].onclick()
    assert.match(text(all('shopInfo')[0]),detail)
    all('shopActions')[0].children[0].onclick()
    assert.equal(filter(key,1).length,1)
    assert.equal(filter('far',1).length,0)
  }
  assert.equal(icons.size,2)
  click('portBack');click('portCrew')
  const selectKit=$('kitFilter')
  selectKit.value='reach'
  selectKit.onchange()
  assert.equal($('kitList').children.length,1)
  $('kitList').children[0].onclick()
  assert.match(text($('kitInfo')),/Вторая линия.*Защита → 2-я линия/)
  click('kitApply')
  assert.equal(port.game.readGame(F.PERSON,0,F.COMBAT_ROLE),F.ROLE_REACH)
}
console.log('Roles UI 18 · 612 and 1440 · two self actions, guards, roles, range, real encounter, target, save, market and hiring OK')
