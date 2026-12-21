// Earn the test budget by delivering cargo. Branch at actual shops and
// compare the projected mesh with the bought, assigned and restored item.
import {loadPage,store} from './packed.mjs'
import {portraitFrame,portraitSheet} from './portrait-frames.mjs'
import {renderFrame} from './render-frame.mjs'
import {moduleBattle} from '../itemskills.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const {game:g,F,read,snapshot}=loadPage()
const send=(command,a=0,b=0,c=0)=>assert.equal(g.act(command,a,b,c),1,'command '+[command,a,b,c])
const ship=k=>g.readGame(F.SHIP,0,k)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
const load=bytes=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),bytes.length).set(bytes)
  assert.ok(g.restore(bytes.length))
  assert.deepEqual(snapshot(),bytes)
}
const portrait=()=>portraitFrame(g,0,F.PERSON)
const preview=(source,offer,slot)=>{
  const was=snapshot(),n=g.drawFitting(0,source,offer,slot)
  assert.ok(n>0&&n<320000)
  assert.deepEqual(was,snapshot())
  return {solid:g.opaqueCount(),data:Buffer.from(new Uint8Array(g.memory.buffer,g.mesh(),n*16))}
}
function trip(town,combat=false){
  send(F.SELECT,town)
  for(let i=0;i<100;i++){
    if(pending()>=0){
      if(combat){
        const before=portrait()
        send(F.INTERCEPT)
        assert.ok(before.data.equals(portraitFrame(g,0,F.UNIT).data))
        return true
      }
      send(F.AVOID)
    }else if(!ship(F.UNDERWAY)){assert.equal(read(F.DOCKED),town);return false}
    else{
      if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,113)
    }
  }
  throw Error('timeout')
}
const market=(kind,k)=>g.readGame(F.MARKET,F.SUPPLY_COUNT+kind,k)
const catalog=(kind,k)=>g.readGame(F.CATALOG,kind,k)
const suits=[F.SUIT_1,F.SUIT_2,F.SUIT_3,F.SUIT_4,F.SUIT_5,F.SUIT_6,F.SUIT_7,F.SUIT_8,F.SUIT_9,F.SUIT_10]
const modules=[F.MOD_TICK,F.MOD_GLINT,F.MOD_COMB,F.MOD_RIPPLE,F.MOD_FORK,
  F.MOD_PRISM,F.MOD_CORE,F.MOD_TIDE,F.MOD_WHIP,F.MOD_NOVA]
const combinations=suits.map((s,i)=>[F.HELM_1+i,s,modules[i]])
const portraits=[],photos=new Set(),looks=new Set(),access=new Set()
function shape(frame){
  // Different pigments alone must not pass a change of cut.
  const hash=createHash('sha256')
  for(let i=0;i<frame.solid*16;i+=16)hash.update(frame.data.subarray(i,i+12))
  return hash.digest('hex')
}
function purchase(kind){
  const offer=kind+F.SUPPLY_COUNT
  const slot=catalog(kind,F.GEAR_SLOT)
  const price=market(kind,F.BUY_PRICE),amount=market(kind,F.CONDITION)
  const front=preview(F.MARKET,offer,slot),cash=read(F.CREDITS)
  assert.ok(price<=cash,'insufficient budget for '+kind+' ('+cash+' / '+price+')')
  const index=read(F.CARGO_COUNT)
  send(F.BUY_CARGO,offer)
  assert.equal(read(F.CREDITS),cash-price)
  assert.equal(g.readGame(F.CARGO,index,F.CONDITION),amount)
  assert.deepEqual(front,preview(F.CARGO,index,slot))
  const next=key=>g.fitInfo(F.CARGO,index,0,slot,key)
  const expected=[next(F.LOAD_AFTER),next(F.CAPACITY_AFTER),next(F.SIGHT_RANGE),next(F.AVAILABLE_ACTIONS)]
  send(F.FIT_CARGO,0,slot,g.readGame(F.CARGO,index,F.SERIAL))
  assert.deepEqual([F.LOAD,F.MAX_FATIGUE,F.SIGHT_RANGE,F.AVAILABLE_ACTIONS].map(k=>g.readGame(F.PERSON,0,k)),expected)
  assert.equal(g.personItem(0,slot,F.CONDITION),amount)
  assert.deepEqual(front,portrait())
  access.add(kind)
}
function field(name){
  send(F.PORT)
  for(let i=1;i<=16;i++)if(trip((read(F.DOCKED)+1)%read(F.TOWNS),true)){
    const get=k=>g.readGame(F.TILE,g.readGame(F.UNIT,0,F.CELL),k)
    const w=590,h=650,angle=1.08
    const n=g.draw(w,h,get(F.X)-.68*Math.sin(angle),get(F.Z)-.68*Math.cos(angle),348,angle,3.8,-1,0,0,0,-1)
    renderFrame(g,n,w,h,'looks-'+name)
    photos.add(name)
    return
  }
  throw Error('could not find a pack')
}
g.start(42,F.GALAXY)
const first=snapshot(),original=portrait()
for(const s of [F.HELMET,F.SUIT,F.MODULE])send(F.STOW_ITEM,0,s,g.personItem(0,s,F.SERIAL))
portraits.push(portrait(),original)
load(first)
trip(0)
send(F.DESCEND)
trip(1)
let from=1,jobs=0
const branches=[]
for(let n=0;n<100;n++){
  send(F.PORT,1)
  if(read(F.PROVISIONS)<10&&g.readGame(F.MARKET,F.FOOD_PACK,F.CAN_BUY))send(F.BUY_CARGO,F.FOOD_PACK)
  if(read(F.CREDITS)>13500){
    for(const [i,set] of combinations.entries()){
      if(branches[i]||!set.every(k=>market(k,F.STOCK)>0))continue
      if(set.reduce((sum,k)=>sum+market(k,F.BUY_PRICE),0)<read(F.CREDITS))branches[i]=snapshot()
    }
    if(branches.filter(Boolean).length===combinations.length)break
  }
  const offer=k=>g.readGame(F.JOB,F.JOB_DELIVERY,k)
  const id=offer(F.JOB_ID)
  if(id<0){send(F.PORT);from=1+from%(read(F.TOWNS)-1);trip(from);continue}
  let to=-1
  for(let i=0;i<read(F.TOWNS);i++)if(offer(F.JOB_TARGET)===g.readGame(F.TOWN,i,F.UID))to=i
  send(F.JOB_ORDER,F.JOB_ACCEPT,id)
  send(F.PORT)
  trip(to)
  send(F.PORT,1)
  send(F.JOB_ORDER,F.JOB_CLAIM,id)
  send(F.PORT)
  from=to
  jobs++
}
assert.equal(branches.filter(Boolean).length,10,'missing outfits '+combinations.filter((_,i)=>!branches[i]))
for(const [i,set] of combinations.entries()){
  load(branches[i])
  send(F.PORT,1)
  for(const kind of set){
    const slot=catalog(kind,F.GEAR_SLOT)
    const frame=preview(F.MARKET,kind+F.SUPPLY_COUNT,slot)
    looks.add(shape(frame))
    assert.equal(g.drawFitting(0,F.MARKET,kind+F.SUPPLY_COUNT,slot===F.SUIT?F.MODULE:F.SUIT),0)
  }
  for(const kind of set)purchase(kind)
  const shot=portrait()
  portraits.push(shot)
  load(snapshot())
  assert.deepEqual(shot,portrait())
  send(F.PORT,1)
  const scene={0:'canvas',5:'bark',9:'titan'}[i]
  if(scene)field(scene)
}
assert.equal(access.size,30)
assert.equal(looks.size,30)
assert.equal(photos.size,3)
portraitSheet(portraits,4,320,'looks-portraits')
console.log('Looks:',jobs,'deliveries,',looks.size,'distinct cuts, 12 portraits and 3 field models OK')

// Exercise the market from the packaged page. Only the DOM and WebGL readback
// are replaced, commands and prices use the same saves as a normal voyage.
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const {game,$,key,advance,click,snapshot}=loadPage(w,h,false,'',true)
  click('titleNew');click('startWorld')
  key('Digit1');advance(64);key('KeyD');click('portMarket')
  const walk=e=>[e,...e.children.flatMap(walk)]
  const one=cl=>walk($('portContent')).find(e=>e.className===cl)
  const rows=()=>one('shopList').children
  const filter=value=>{
    const f=one('stockFilter')
    f.value=value
    f.onchange()
  }
  const action=prefix=>one('shopActions').children.find(b=>b.textContent.startsWith(prefix))
  const select=name=>{
    const b=rows().find(e=>e.title.includes(' · '+name+' · '))
    assert.ok(b,name)
    b.onclick()
    const detail=one('shopInfo').innerHTML.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ')
    assert.doesNotMatch(detail,/undefined|NaN|\-1\/\-1/)
    return detail
  }
  const opened=snapshot()
  const icon=e=>e.innerHTML.match(/<svg class="itemIcon".+?<\/svg>/)?.[0]
  const icons=rows().map(icon).filter(Boolean)
  assert.equal(icons.length,new Set(icons).size)
  filter('tier3')
  assert.ok(rows().length>0)
  assert.match(select('Сабля А-3С'),/Виток.*Надлом.*Реверс.*Ответ на промах/)
  assert.ok(action('Купить и примерить').disabled)
  filter('far')
  assert.match(select('Винтовка К-4Д'),/Мин. урон 40 50 \+10.*Макс. урон 45 70 \+25.*Импульс.*Фокус.*Мощность 110%/)
  filter('helmets')
  assert.match(select('Шлем Б-3Ш'),/Защита головы 100 250 \+150.*Обзор/)
  filter('suits')
  assert.match(select('Костюм Р-1К'),/Защита корпуса 100 \d+.*Запас сил/)
  filter('repair')
  assert.ok(rows().length&&rows().every(b=>b.innerHTML.includes('stockWear worn')))
  filter('near')
  const item=select('Багор БГ-1')
  assert.match(item,/Вектор.*Сдвиг.*Оттолкнуть на 1 гекс без урона/)
  assert.match(item,/База 150 кр\..*Купить 107 кр\./)
  assert.match(item,/Мин. урон 40 20 −20.*Макс. урон 45 35 −10/)
  assert.equal(snapshot().equals(opened),true)
  const offer=F.SUPPLY_COUNT+F.MOD_TICK
  const expected=game.fitInfo(F.MARKET,offer,0,F.MODULE,F.LOAD_AFTER)
  action('Купить и примерить').onclick()
  assert.match($('kitInfo').innerHTML,/Мин. урон.*−20.*Макс. урон.*−10.*skillSheet.*Вектор.*Сдвиг.*Контакт.*Импульс/)
  assert.equal($('kitPreview').hidden,false)
  assert.equal(game.personItem(0,F.MODULE,F.KIND),F.DUPLEX)
  click('kitAlternate')
  assert.equal($('kitPreview').hidden,true)
  key('Escape')
  assert.equal($('kitCompare').hidden,true)
  $('kitList').children[0].onclick()
  click('kitAlternate')
  assert.equal($('kitPreview').hidden,false)
  click('kitApply')
  assert.equal(game.personItem(0,F.MODULE,F.KIND),F.MOD_TICK)
  assert.equal(game.readGame(F.PERSON,0,F.LOAD),expected)
  assert.match($('crewSkills').textContent,/Вектор · Сдвиг/)
  key('Escape')
  assert.ok($('portPanel').open)
  assert.ok(action('Купить и примерить').disabled)
}
console.log('Looks UI: filters, distinct symbols, action details, projected equipment, ESC and assignment at both sizes OK')

// Every new journal action has a non-empty animation. A self stance
// has no attack vector, a push moves the visible target to another cell.
const frames=new Map([[F.TICK_PUSH,'push'],[F.WHIP_RETURN,'return'],[F.NOVA_FOCUS,'focus']])
let actions=0,samples=0,peak=0
for(const kind of modules){
  const {actor,cell,from,ids}=moduleBattle(g,F,kind)
  const ready=snapshot()
  for(const id of ids){
    load(ready)
    const target=id===F.WHIP_RETURN?from:cell
    send(F.ATTACK_SKILL,actor,target,id)
    const before=snapshot()
    const length=g.actionDuration(0)
    assert.ok(length>0)
    const tile=(i,k)=>g.readGame(F.TILE,i,k)
    const x=tile(from,F.X),z=tile(from,F.Z)
    const end=id===F.TICK_PUSH?g.readGame(F.ACTION,0,F.PUSH_CELL):target
    assert.ok(end>=0)
    const dx=tile(end,F.X)-x,dz=tile(end,F.Z)-z
    const yaw=target===from?1.08:-Math.atan2(dz,dx)+.23
    const width=880,height=560,zoom=Math.min(188,width/(Math.hypot(dx,dz)+3))
    const draw=t=>g.draw(width,height,x+dx/2-.6*Math.sin(yaw),z+dz/2-.6*Math.cos(yaw),zoom,yaw,3.8,-1,0,0,0,t)
    const keyframe=id===F.TICK_PUSH?.49:id===F.WHIP_RETURN?.31:.505
    for(const t of [0,.16,.25,.32,.42,keyframe,length*.63,length*.9]){
      const n=draw(t)
      peak=Math.max(peak,n)
      assert.ok(n>g.opaqueCount()&&n<319990&&n%3===0)
      const points=new Float32Array(g.memory.buffer,g.mesh(),4*n)
      for(let j=0;j<points.length;j+=4){
        assert.ok(Number.isFinite(points[j])&&Number.isFinite(points[j+1]))
        assert.ok(points[j+2]>=0&&points[j+2]<=1)
      }
      if(t===keyframe&&frames.has(id))renderFrame(g,n,width,height,'looks-'+frames.get(id))
      ++samples
    }
    assert.ok(before.equals(snapshot()))
    ++actions
  }
}
assert.equal(actions,F.NOVA_FOCUS-F.TICK_TOUCH+1)
console.log('Looks motion:',actions,'actions,',samples,'frames, peak',peak,'vertices')
