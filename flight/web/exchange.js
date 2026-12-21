// Port and roster share item tiles. A market offer is addressed by id,
// cargo by serial. Only the current projection uses an array index.
function gearData(get){
  const kind=get(F.KIND),amount=get(F.CONDITION),max=get(F.MAX_CONDITION)
  const cell=kind===F.POWER_CELL,empty=kind===F.EMPTY_GEAR
  const catalog=k=>game.readGame(F.CATALOG,kind,k),slot=catalog(F.GEAR_SLOT)
  const group=cell?'cells':slot===F.HELMET||slot===F.SUIT?'armor':'modules'
  return {kind,amount,max,cell,empty,group,slot,title:itemNames[kind],value:amount+'/'+max,
    role:empty?F.ROLE_NONE:catalog(F.COMBAT_ROLE),
    tier:catalog(F.GEAR_TIER),base:catalog(F.BASE_PRICE),vision:catalog(F.GEAR_VISION),
    mask:empty?0:catalog(F.ACTION_MASK),burden:get(F.BURDEN),id:get(F.SERIAL)}
}
function stockItems(source){
  const market=source===F.MARKET,items=[]
  const n=market?F.SUPPLY_COUNT+F.ITEM_KIND_COUNT:read(F.CARGO_COUNT)
  for(let index=0;index<n;index++){
    if(market&&index===F.SUPPLY_COUNT){
      for(const field of [F.PRODUCES,F.IMPORTS]){
        const kind=tradeQuote(read(F.DOCKED),field)
        if(kind>=0)items.push(commodityItem(source,firstCommodity+kind))
      }
    }
    if(market&&index===F.SUPPLY_COUNT+F.EMPTY_GEAR)continue
    const get=key=>game.readGame(source,index,key)
    if(market&&get(F.STOCK)<0)continue
    if(!market&&get(F.TRADE_KIND)>=0){items.push(commodityItem(source,index));continue}
    const supply=market&&index<F.SUPPLY_COUNT
    const producer=supply&&index===F.TOOL_PACK&&game.readGame(F.JOB,-1,F.SHIFT_WORKSHOP)===1
    const item=supply?{group:'packs',title:supplyNames[index],amount:get(F.LOT_SIZE),base:get(F.BASE_PRICE)}:gearData(get)
    if(!supply&&(item.kind<0||item.empty))continue
    if(market)item.id=index
    const stock=market?get(F.STOCK):1,price=get(market?F.BUY_PRICE:F.SELL_PRICE)
    const reserved=!market&&get(F.IN_WORKSHOP)===1,repair=!market&&!!get(F.IN_REPAIR)
    const loot=!market&&get(F.DISPOSITION)===F.TROPHY
    const status=market?'Осталось '+stock:reserved?'На разбор':repair?'В ремонте':loot?'Трофей':'На складе'
    const allowed=market?!!get(F.CAN_BUY):!reserved
    const rate=supply?100:get(F.EQUIPMENT_RATE)
    items.push({...item,source,index,market,supply,producer,stock,price,allowed,reserved,repair,loot,status,rate})
  }
  return items
}
function matchStock(it,filter){
  if(filter==='helmets')return it.slot===F.HELMET
  if(filter==='suits')return it.slot===F.SUIT
  if(Object.hasOwn(stockRoles,filter))return it.group==='modules'&&it.role===stockRoles[filter]
  if(filter?.startsWith('tier'))return it.tier===Number(filter.slice(4))
  if(filter==='loot')return it.loot
  if(filter==='repair')return !it.supply&&!it.cell&&it.amount<it.max
  return !filter||filter==='all'||filter===it.group
}
const stockActions=mask=>abilityNames.filter((_,t)=>hasAction(mask,t)).join(', ')||'нет действий'
const itemWear=item=>(item.cell?'заряд ':'прочность ')+item.value
function itemLabel(item){
  if(item.commodity)return item.title+' · Торговый груз'+(item.market?'':' · Уплачено '+item.paid+' кр.')
  if(item.supply)return item.title+' ×'+item.amount+' · '+supplyUse[item.index]
  if(item.empty)return 'Пусто'
  const role=item.mask?' · '+(item.amount?combatRole(F,item.role).name+' · '+moduleRange(game,F,item.mask):'Модуль сломан'):''
  return item.title+' · '+itemWear(item)+' · Нагрузка '+item.burden+role+(item.mask?' · '+stockActions(item.mask):'')
}
// The same symbols and numeric columns are used for hover, inspection and
// the crew's warehouse. Direction and sign stay distinct for lower-is-better
// values such as total encumbrance.
const stockPaths={
  load:'M5 8h14l3 13H2zM9 8V5a3 3 0 0 1 6 0v3M9 13h6',
  stamina:'M14 2 4 14h7l-1 8 10-13h-7z',
  initiative:'M4 13a8 8 0 1 0 16 0 8 8 0 1 0-16 0ZM12 6V2M9 2h6m-3 11 4-4M3 5l2-2',
  sight:'M2 12Q12-3 22 12 12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  head:'M3 12a9 9 0 0 1 18 0v6l-4 3h-2v-7H9v7H7l-4-3zm0 0h18M12 3v4',
  body:'M4 4l4-2q4 6 8 0l4 2v5l-2 2v9l-6 2-6-2v-9L4 9zM8 11l4 2 4-2m-4 2v6',
  durability:'M12 2l9 4v5q0 7-9 11-9-4-9-11V6ZM8 12l3 3 5-6',
  damage:'M12 2l3 6 6-1-3 6 4 4-7 1-3 4-3-4-7-1 4-5-3-5 6 1z',
  damageLow:'M4 5h16M6 10l6 7 6-7M4 21h16',
  damageHigh:'M4 3h16M6 14l6-7 6 7M4 19h16',
  difference:'M3 16l7-7 4 4 7-8m-7 0h7v7',
  charge:'M4 6h15v12H4zM22 10v4M13 8l-4 5h4l-1 3 4-5h-4z',
  price:'M3 4h10l9 9-9 9-10-10ZM7 9a1.5 1.5 0 1 1 3 0 1.5 1.5 0 1 1-3 0',
  cash:'M2 6q10-6 20 0v12q-10 6-20 0ZM2 6q10 6 20 0M2 12q10 6 20 0',
  skill:'M4 4h16v16H4ZM12 7l1.5 3.5L17 12l-3.5 1.5L12 17l-1.5-3.5L7 12l3.5-1.5Z',
  range:'M2 18 18 2l4 4L6 22ZM7 13l3 3m1-7 3 3m1-7 3 3',
  aim:'M4 12a8 8 0 1 1 16 0 8 8 0 1 1-16 0M12 1v6m0 10v6M1 12h6m10 0h6M12 12h.1',
  ap:'M3 7l9-5 9 5v10l-9 5-9-5zM8 12h8M12 8v8',
  fatigue:'M12 2q-7 9-7 13a7 7 0 0 0 14 0q0-4-7-13ZM9 15q0 3 3 3',
  direct:'M3 4v16m6-16v16m-4-8h17m-5-5 5 5-5 5',
  wear:'M10 3 3 6v6q0 6 9 10 9-4 9-10V6l-6-3-5 9h5l-3 5',
  route:'M3 19 10 8l6 8 5-13m-7 3 7-3 1 8',
  time:'M2 12a10 10 0 1 1 20 0 10 10 0 1 1-20 0M12 6v7l5 2',
  supply:'M4 5h16v16H4ZM8 5V2h8v3M8 10h8m-8 5h5',
  risk:'M12 3 2 21h20ZM12 10v4m0 3v.2',
  demand:'M2 21h20M5 17v-4h3v4Zm6 0V9h3v8Zm6 0V3h3v14Z',
  close:'M5 5l14 14m0-14L5 19'
}
function stockIcon(key){
  return '<svg class="stockIcon" data-stat="'+key+'" viewBox="0 0 24 24" aria-hidden="true"><path d="'+
    (stockPaths[key]||portGlyphs[key])+'"/></svg>'
}
const stockFact=(key,label,value='')=>'<span class="stockFact">'+stockIcon(key)+label+
  (value!==''?' <b>'+value+'</b>':'')+'</span>'
const stockColor=(n,lower=false)=>!n?'':(n>0)!==lower?'gain':'loss'
const stockChange=(n,lower=false)=>'<span class="'+stockColor(n,lower)+'">'+tradeDelta(n)+'</span>'
function stockSkills(owner,mask,charge,expand=false){
  const text=[]
  abilityNames.forEach((_,t)=>{
    if(!hasAction(mask,t))return
    const a=moduleSkill(game,F,t,owner),get=k=>game.readGame(F.ABILITY,t,k)
    const range=skillDistance(a.range)
    const cost=stockFact('ap',a.ap+' ОД')+stockFact('fatigue','+'+a.fatigue+' уст.')+
      (a.charge?stockFact('charge',charge>=a.charge?a.charge+' заряд':'<em>нет заряда</em>'):'')
    const summary='<span class="skillCost"><b>'+a.name+'</b>'+cost+'</span>'+
      '<span class="skillEffect">'+stockFact('range',range)+(a.effect?stockFact(a.bonus===a.effect?'aim':'skill',a.effect):'')+'</span>'
    if(!expand){text.push('<div class="skillSheet">'+summary+'</div>');return}
    const stats=(get(F.EFFECT_MAX)?stockFact('damage','База',get(F.EFFECT_MIN)+'–'+get(F.EFFECT_MAX))+
      stockFact('direct','Напрямую',get(F.EFFECT_DIRECT)+'%')+stockFact('wear','Износ',get(F.EFFECT_ARMOR)+'%'):'')+
      (a.bonus&&a.bonus!==a.effect?stockFact('aim',a.bonus):'')+(a.penalty?stockFact('range',a.penalty):'')
    text.push('<details class="skillSheet"><summary>'+summary+'</summary><div class="skillExtra">'+
      a.note+(stats?'<div class="stockFacts">'+stats+'</div>':'')+'</div></details>')
  })
  return text
}
function gearPower(it){
  if(it.group!=='modules'||!it.mask)return []
  const action=abilityNames.findIndex((_,t)=>hasAction(it.mask,t))
  return [F.EFFECT_MIN,F.EFFECT_MAX].map(k=>game.readGame(F.ABILITY,action,k))
}
function stockGrade(item){
  const type=item.slot===F.HELMET?'Шлем':item.slot===F.SUIT?'Костюм':'Оружие'
  return (item.cell?'':type+' · ')+['','I','II','III'][item.tier]+' класс'
}
const stockSlots=['В руках','В сумке','Подключена','В сумке','Голова','Корпус']
function fitProjection(member,slot,next){
  const prev=gearData(k=>game.personItem(member,slot,k)),stats=[]
  for(const [icon,label,key,project] of [
    ['load','Нагрузка',F.LOAD,F.LOAD_AFTER],['stamina','Запас сил',F.MAX_FATIGUE,F.CAPACITY_AFTER],
    ['initiative','Инициатива',F.INITIATIVE,F.INITIATIVE],['sight','Обзор',F.SIGHT_RANGE,F.SIGHT_RANGE]
  ]){
    const was=portPerson(member,key),then=next(project)
    if(was!==then)stats.push([icon,label,was,then])
  }
  return {member,slot,prev,stats,before:portPerson(member,F.AVAILABLE_ACTIONS),after:next(F.AVAILABLE_ACTIONS),
    currentRole:portPerson(member,F.COMBAT_ROLE),nextRole:next(F.COMBAT_ROLE),
    charge:next(F.CHARGES),burden:next(F.BURDEN)}
}
function fitting(item,member,preferred){
  const slots=[]
  if(item.commodity||item.supply||item.reserved||!read(F.ROSTER_COUNT))return {slots}
  const {source,index}=item
  for(let s=0;s<F.SLOT_COUNT;s++)if(game.fitInfo(source,index,member,s,F.LOAD_AFTER)>=0)slots.push(s)
  if(!slots.length)return {slots}
  const slot=slots.includes(preferred)?preferred:slots[0]
  return {slots,...fitProjection(member,slot,key=>game.fitInfo(source,index,member,slot,key))}
}
function stockSymbol(it){
  if(it.commodity)return commodityIcon(it.kind)
  return it.supply?'<i class="packSymbol '+supplies[it.index]+'">'+portSymbol(supplies[it.index])+'</i>':itemIcon(it.kind)
}
function stockHeading(it,caption){
  const card=it.commodity?products.Commodity[it.kind]:it.supply?products.Supply[it.index]:products.ItemKind[it.kind]
  const label=it.commodity||it.supply?it.title+' · ':''
  const detail=it.commodity||it.supply?'':'<div class="stockNote">'+card.note+'</div>'
  return '<div class="stockHeading">'+stockSymbol(it)+'<div><strong>'+card.name+(it.supply?' ×'+it.amount:'')+
    '</strong><div>'+label+caption+'</div></div></div>'+
    '<div class="stockOrigin" title="Первый выпуск серии · год 0 — прекращение огня">'+
    seriesLabel(card)+' · пок. '+card.generation+'</div>'+detail
}
function stockComparison(item,fit){
  const {member,slot,prev,before,after,stats}=fit
  const rows=[]
  const compact={head:'Защита',body:'Защита',stamina:'Силы',initiative:'Иниц.',damageLow:'Урон мин.',damageHigh:'Урон макс.'}
  function row(icon,label,was,then){
    const difference=stockChange(then-was,icon==='load')
    rows.push('<tr><th scope="row">'+stockIcon(icon)+
      '<span data-short="'+(compact[icon]||label)+'">'+label+'</span></th><td>'+was+'</td><td>'+then+'</td><td>'+difference+'</td></tr>')
  }
  const same=prev.kind===item.kind&&prev.amount===item.amount
  if(item.group==='armor'){
    if(item.slot===F.HELMET)row('head','Защита головы',prev.amount,item.amount)
    else row('body','Защита корпуса',prev.amount,item.amount)
  }else if(item.cell)row('charge','Заряд',prev.amount,item.amount)
  else{
    const [min=0,max=0]=gearPower(prev),[low,high]=gearPower(item)
    row('damageLow','Мин. урон',min,low)
    row('damageHigh','Макс. урон',max,high)
  }
  stats.forEach(values=>row(...values))
  const place=portName(member)+' · '+stockSlots[slot]
  const current=prev.empty?'Пусто':prev.title+(prev.mask?' '+prev.value:'')
  const description=same?'':productTip(products.ItemKind[prev.kind])
  const acting=before!==after&&item.cell?'<div class="stockFacts">'+stockFact('skill','Действия',stockActions(after))+'</div>':''
  const change=fit.currentRole!==fit.nextRole?'<div class="roleComparison">'+roleBadge(F,fit.currentRole,true)+
    ' → '+roleBadge(F,fit.nextRole,true)+'</div>':''
  return '<div class="stockCompareHead"><b>'+place+'</b><span title="'+description+'">'+(same?'Такая же вещь':'Сейчас · '+current)+'</span></div>'+
    change+
    (same&&!stats.length?'<div class="stockNote">Характеристики не изменятся</div>':
    '<table class="stockTable"><thead><tr><th scope="col"><span data-short="Парам.">Показатель</span></th><th scope="col">Сейчас</th>'+
    '<th scope="col">С вещью</th><th scope="col">Разница</th></tr></thead><tbody>'+rows.join('')+'</tbody></table>')+acting
}
function stockPrices(it,trade){
  const base=stockFact('price','База',it.base+' кр.')
  if(!trade||it.reserved)return '<div class="stockPrices">'+base+'</div>'
  const debt=it.market?0:Math.min(read(F.UNPAID),it.price)
  const balance=read(F.CREDITS)+(it.market?-it.price:it.price-debt)
  const price=stockFact('coin',it.market?'Купить':'Продать',it.price+' кр.')
  const sum=it.allowed?stockFact('cash','Остаток',balance+' кр.'):''
  return '<div class="stockPrices">'+base+price+sum+'</div>'+
    (debt?'<div class="stockNote">В счёт долга '+debt+' кр.</div>':'')
}
function stockGear(it,member,fit,trade,expand,place='',repair=''){
  if(it.empty)return '<strong>'+place+'</strong><div class="stockNote">Слот пуст</div>'
  const change=fit?.slot!==undefined
  const grade=stockGrade(it)
  const rate=it.rate>0&&it.rate!==100?
    (it.rate<100?'местная сборка −'+(100-it.rate):'дефицит +'+(it.rate-100))+'%':''
  const value=trade?'':stockFact('price','База',it.base+' кр.')
  const title=stockHeading(it,[place,grade,it.market?'×'+it.stock:it.status,rate,value].filter(Boolean).join(' · '))
  const charge=change?fit.charge:game.personItem(member,F.BATTERY,F.CONDITION)
  const facts=stockFact(it.cell?'charge':'durability',it.cell?'Заряд':'Прочность',it.value)+
    stockFact('load','Вес',change?fit.burden:it.burden)+(it.vision?stockFact('sight','Обзор',tradeDelta(it.vision)):'')
  const rows=[title]
  if(it.mask){
    const role=it.amount?it.role:F.ROLE_NONE
    const text=it.amount?roleTip(game,F,role,it.kind):'Модуль сломан. Нужен ремонт.'
    rows.push('<div class="stockNote">'+roleBadge(F,role)+(it.amount?' · '+moduleRange(game,F,it.mask):'')+'<br>'+text+'</div>')
  }
  rows.push('<div class="stockFacts">'+facts+'</div>')
  if(change)rows.push(stockComparison(it,fit))
  else if(it.mask)rows.push(stockFact('damage','Базовый урон',gearPower(it).join('–')))
  else if(it.group==='armor'){
    rows.push(it.slot===F.HELMET?stockFact('head','Защита головы',it.amount):stockFact('body','Защита корпуса',it.amount))
  }
  if(it.cell)rows.push('<div class="stockNote">'+(it.amount?'Питание дальних действий. Заряд расходуется и при промахе.':'<em>Нет заряда для дальних действий.</em>')+'</div>')
  if(it.mask){
    if(change&&fit.slot===F.BACKUP)rows.push('<div class="stockNote">Умения станут доступны после смены модуля.</div>')
    for(const skill of stockSkills(member,it.mask,charge,expand))rows.push('<div class="shopSkill">'+skill+'</div>')
    if(expand&&change&&fit.prev.mask&&fit.prev.kind!==it.kind){
      rows.push('<details class="oldSkills"><summary>Умения · '+fit.prev.title+'</summary>'+
        stockSkills(member,fit.prev.mask,game.personItem(member,F.BATTERY,F.CONDITION),true).join('')+'</details>')
    }
  }
  if(it.reserved)rows.push('<div class="stockNote">Разбор можно отменить в мастерской.</div>')
  else if(trade&&!it.market)rows.push('<div class="stockNote">Выкуп · 15% местной стоимости с учётом состояния</div>')
  if(!it.cell&&it.amount<it.max&&repair)rows.push('<div class="stockFacts">'+
    stockFact('tools',repair,amountText((it.max-it.amount)/15)+' ремкомпл.')+'</div>')
  if(trade)rows.push(stockPrices(it,trade))
  return rows.join('')
}
function stockHelp(it,member,preferred,trade,expand=false){
  if(it.commodity)return commodityHelp(it,trade)
  if(it.supply){
    const count=read([F.PROVISIONS,F.REPAIR_KITS,F.MEDICINE,F.AMMUNITION][it.index])
    return stockHeading(it,supplyUse[it.index])+(it.producer?'<p>Смена снова выпускает запчасти. Цена ниже на 25%, в продаже до 9 партий в день.</p>':'')+'<div class="stockFacts">'+
      stockFact(supplies[it.index],'На борту',amountText(count))+stockFact('supply','Осталось партий',it.stock)+
      '</div>'+stockPrices(it,trade)
  }
  return stockGear(it,member,fitting(it,member,preferred),trade,expand,'','Ремонт')
}

// A single transient, non-interactive tooltip in the current dialog. The
// pinned version opens with a click, a tap or Enter and contains the details.
let stockTip
function closeStockTip(){
  if(!stockTip)return
  stockTip.owner.title=stockTip.title
  stockTip.owner.removeAttribute?.('aria-describedby')
  stockTip.box.remove()
  stockTip=null
}
function stockHint(button,describe){
  function show(){
    closeStockTip()
    if(button.getAttribute('aria-expanded')==='true')return
    const host=button.closest('dialog')
    if(!host)return
    const box=portElement(host,'aside','stockTip')
    stockTip={box,owner:button,title:button.title}
    button.title=''
    box.setAttribute('role','tooltip')
    box.id='itemDescription'
    button.setAttribute('aria-describedby',box.id)
    box.innerHTML=describe()
    const r=button.getBoundingClientRect(),width=box.offsetWidth,height=box.offsetHeight
    const grid=button.closest('.exchangeSide .holdGrid')?.getBoundingClientRect?.()
    const right=r.left+r.width/2<innerWidth/2
    const left=grid?innerWidth-(grid.left+grid.right+width)/2:right?r.right+8:r.left-width-8
    const inset=grid&&height<=grid.height?grid.top:4
    const bottom=grid&&height<=grid.height?grid.bottom:innerHeight-4
    box.style.left=Math.max(4,Math.min(innerWidth-width-4,left))+'px'
    box.style.top=Math.max(inset,Math.min(bottom-height,r.y+r.height/2-height/2))+'px'
  }
  button.onpointerenter=e=>{if(e.pointerType!=='touch'&&!e.buttons)show()}
  button.onpointerleave=button.onblur=()=>{if(stockTip?.owner===button)closeStockTip()}
  button.onfocus=()=>{if(button.matches(':focus-visible')&&(button.getAttribute('aria-pressed')!=='true'||button.closest('.exchangeSide')))show()}
  button.onpointerdown=closeStockTip
}
function stockTile(list,it,pressed,trade,select,help){
  const price=trade&&!it.reserved&&it.price>=0
  const button=portButton(list,'stockTile','',select)
  button.title=it.status+' · '+itemLabel(it)+(price?' · '+it.price+' кр.':'')
  button.setAttribute('aria-label',button.title)
  button.setAttribute('aria-pressed',String(pressed))
  const mark=it.reserved?'⚙':it.repair?'↻':it.loot?'✦':it.market&&!it.supply?'×'+it.stock:''
  const worn=it.amount<it.max
  if(it.commodity)button.classList.add('tradeTile')
  const amount=it.supply?'+'+it.amount:it.value
  const state=it.supply||it.commodity?'':('<span class="stockWear '+(it.cell?'charged':worn?'worn':'')+'">'+
    '<i style="width:'+100*it.amount/it.max+'%"></i></span>')
  const label=trade&&it.commodity&&it.price<0?'Нет спроса':it.reserved?'Разбор':!it.stock?'Нет':price?it.price+' кр.':amount
  const delta=it.commodity&&price&&!it.market?'<i class="stockMark">'+stockChange(it.price-it.paid)+'</i>':''
  button.innerHTML=stockSymbol(it)+(it.mask?roleIcon(F,it.amount?it.role:F.ROLE_NONE):'')+delta+(mark?'<i class="stockMark">'+mark+'</i>':'')+
    (price&&(worn||it.supply)?'<i class="stockAmount">'+amount+'</i>':'')+
    '<span class="stockPrice">'+label+'</span>'+state
  button.classList.toggle('soldOut',!it.stock)
  button.classList.toggle('overBudget',it.market&&read(F.CREDITS)<it.price)
  button.tabIndex=-1
  stockHint(button,help)
  return button
}
function stockNavigation(list,selected,leftEdge,rightEdge){
  const buttons=Array.from(list.children)
  const initial=selected&&!selected.disabled?selected:buttons.find(b=>!b.disabled)
  if(initial)initial.tabIndex=0
  list.onscroll=()=>{
    if(!stockTip)return
    const {owner}=stockTip
    // Focus can scroll its own row into view. Keep the keyboard preview
    // in this case, and dismiss a preview scrolled out of its list.
    if(owner===document.activeElement&&owner.matches(':focus-visible')){
      const row=owner.getBoundingClientRect(),area=list.getBoundingClientRect()
      if(row.top>=area.top-1&&row.bottom<=area.bottom+1)return
    }
    closeStockTip()
  }
  buttons.forEach((b,i)=>{
    b.onkeydown=e=>{
      const columns=Math.max(1,Math.round(list.clientWidth/b.offsetWidth))
      if(e.code==='Home'||e.code==='End'){
        e.preventDefault()
        const item=e.code==='Home'?buttons.find(item=>!item.disabled):buttons.findLast(item=>!item.disabled)
        if(item){b.tabIndex=-1;item.tabIndex=0;item.focus()}
        return
      }
      const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns}[e.code]
      if(!step)return
      e.preventDefault()
      let pos=i+step
      while(buttons[pos]?.disabled)pos+=step
      if(buttons[pos]){
        b.tabIndex=-1
        buttons[pos].tabIndex=0
        buttons[pos].focus()
      }else if(e.code==='ArrowLeft')leftEdge?.()
      else if(e.code==='ArrowRight')rightEdge?.()
    }
  })
}
function stockEmpty(note,filtered){
  const crate='<svg viewBox="0 0 64 58" aria-hidden="true"><path d="M5 18 31 4l28 14v25L32 55 5 43zM5 18l27 13 27-13M32 31v24M14 13l27 14v14l9-4V23L23 9M12 28l10 5m-10 2 6 3"/></svg>'
  note.innerHTML=crate+(filtered?'<b>Нет совпадений</b>Смените фильтр':
    oreRead(F.ORE_CARGO)>0?'<b>Иридий в опечатанных ящиках</b>Откройте «Руда» для продажи или переработки':
    '<b>Склад пуст</b>Перетащите вещь сюда')
}

const stockRoles={near:F.ROLE_CLOSE,reach:F.ROLE_REACH,guard:F.ROLE_GUARD,far:F.ROLE_RANGED,hybrid:F.ROLE_HYBRID}
const stockFilters={all:'Все вещи',packs:'Припасы',trade:'Грузы',modules:'Оружие',
  ...Object.fromEntries(Object.entries(stockRoles).map(([key,id])=>[key,combatRole(F,id).name])),cells:'Ячейки',
  armor:'Защита',helmets:'Шлемы',suits:'Костюмы',tier1:'I класс',tier2:'II класс',tier3:'III класс',repair:'Износ',loot:'Трофеи'}
function stockFilter(select,merchant,value){
  for(const [key,name] of Object.entries(stockFilters)){
    if(merchant?key==='loot':key==='packs')continue
    const option=portElement(select,'option','',name)
    option.value=key
  }
  select.value=value
}
function exchangeState(cargo){
  return {source:cargo?F.CARGO:F.MARKET,id:cargo?-1:F.SUPPLY_COUNT,slot:-1,
    [F.MARKET]:{filter:'all',offset:0},[F.CARGO]:{filter:'all',offset:0}}
}
function exchangeDesk(root,state,{member,changeMember,crew,commit,refresh}){
  const desk=portElement(root,'section','exchangeDesk')
  const top=portElement($('portMeta'),'div','shopStores')
  const summary=portElement(top,'div','')
  summary.innerHTML=stockFigures(true)
  const visit=portButton(top,'visitCrew','Команда · I',()=>crew())
  visit.innerHTML=portSymbol('portCrew')+'Команда <kbd>I</kbd>'
  const panes=[F.MARKET,F.CARGO].map(source=>{
    const all=stockItems(source),side=state[source]
    return {source,side,all,items:all.filter(item=>matchStock(item,side.filter))}
  })
  const chosen=panes.find(p=>p.source===state.source).items
  const current=chosen.find(it=>it.id===state.id)||chosen[0]
  state.id=current?.id??-1
  const focusGrid=n=>Array.from(panes[n].list.children).find(b=>b.tabIndex===0)?.focus()
  let dragging
  function stop(){
    dragging=null
    for(const pane of panes){
      pane.landing.hidden=true
      pane.root.classList.remove('landing')
    }
  }
  function transact(it){
    if(!it.allowed)return false
    state.focus='item'
    state.inspect=false
    if(it.market&&it.commodity)return commit(F.BUY_CARGO,it.index,it.price,it.stock)
    return it.market?commit(F.BUY_CARGO,it.index):commit(F.SELL_CARGO,it.index,it.id)
  }
  function drag(b,it,n){
    b.draggable=it.allowed
    b.ondragstart=e=>{
      if(!it.allowed)return e.preventDefault()
      closeStockTip()
      dragging=it
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('text/plain',it.title)
      const target=panes[1-n]
      target.landing.textContent=(it.market?'Купить':'Продать')+' · '+it.title+' · '+it.price+' кр.'
      target.landing.hidden=false
      target.root.classList.add('landing')
    }
    b.ondragend=stop
  }
  panes.forEach((pane,n)=>{
    const {source,side,all,items}=pane,market=source===F.MARKET
    const panel=pane.root=portElement(desk,'section','exchangeSide')
    const heading=portElement(panel,'div','holdTop')
    const title=market?'Торговец':oreRead(F.ORE_CARGO)>0?'Вещи':'Склад'
    portElement(heading,'b','',title+' · '+(items.length===all.length?all.length:items.length+'/'+all.length))
    if(!market&&oreRead(F.ORE_CARGO)>0)
      portButton(heading,'mineLink','Руда · '+oreRead(F.ORE_CARGO),()=>openOreMarket(commit))
    const adjustment=market&&reputation.commerce()
    if(adjustment)portElement(heading,'span','repMarket',adjustment)
    const select=portElement(heading,'select','stockFilter')
    select.setAttribute('aria-label',title+' · Фильтр')
    stockFilter(select,market,side.filter)
    select.onchange=()=>{
      side.filter=select.value
      side.offset=0
      state.source=source
      state.slot=-1
      state.inspect=false
      refresh('filter')
    }
    if(source===state.source&&state.focus==='filter')select.focus({preventScroll:true})
    const grid=pane.grid=portElement(panel,'div','holdGrid')
    const list=pane.list=portElement(grid,'div',market?'shopList':'shopCargo')
    list.setAttribute('role','group')
    list.setAttribute('aria-label',market?'Купить у торговца':'Продать или выдать')
    if(!items.length)stockEmpty(portElement(grid,'div','stockEmpty'),all.length)
    let selected
    for(const item of items){
      const b=stockTile(list,item,item===current,true,()=>{
        state.inspect=item!==current||!state.inspect
        state.source=source
        state.id=item.id
        refresh('item')
      },()=>stockHelp(item,member,state.slot,true))
      b.setAttribute('aria-expanded',String(item===current&&!!state.inspect))
      if(item===current&&state.inspect)b.setAttribute('aria-controls','inspectItem')
      if(item===current)selected=b
      drag(b,item,n)
    }
    stockNavigation(list,selected,n?()=>focusGrid(0):null,n?null:()=>focusGrid(1))
    const scroll=list.onscroll
    list.onscroll=()=>{scroll();side.offset=list.scrollTop}
    if(selected&&state.focus==='item'){
      selected.focus({preventScroll:true})
      closeStockTip()
    }
    const landing=pane.landing=portElement(grid,'div','stockLanding')
    landing.hidden=true
    panel.ondragover=e=>{if(dragging&&dragging.source!==source)e.preventDefault()}
    panel.ondrop=e=>{
      if(!dragging||dragging.source===source)return
      e.preventDefault()
      const item=dragging
      stop()
      transact(item)
    }
  })
  // Restore after layout, including on return from a fitting when the
  // dialog is still closed during render. Each pane scrolls independently.
  const restore=()=>{
    for(const {list,side} of panes)list.scrollTop=side.offset
  }
  restore()
  if(!$('portPanel').open)globalThis.queueMicrotask?.(restore)
  const detail=portElement(desk,'article','shopDetail')
  if(!current){
    portElement(detail,'b','shopPrompt',state.source===F.CARGO?'Выберите товар у торговца':'Выберите вещь на складе или смените фильтр')
    state.inspect=false
    state.focus=''
    return
  }
  const item=current,{market,price,index,id}=item
  const reason=item.allowed?'':item.reserved?'Разбор в мастерской':!market?(item.demand?'Продажа недоступна':'Заявки на рассвете'):
    !item.stock?'Нет в наличии':read(F.CREDITS)<price?'Не хватает '+(price-read(F.CREDITS))+' кр.':
      item.supply?'Запас полон':item.commodity?'Трюм заполнен':'Склад заполнен'
  const heading=portElement(detail,'div','shopHeading')
  portElement(heading,'i','').innerHTML=stockSymbol(item)
  const name=portElement(heading,'div','')
  portElement(name,'strong','',item.title+(item.supply?' ×'+item.amount:''))
  if(!item.supply&&!item.commodity)name.title=productTip(products.ItemKind[item.kind])
  if(item.mask)portElement(name,'span','shopRole').innerHTML=roleBadge(F,item.amount?item.role:F.ROLE_NONE)
  portElement(name,'span',reason?'shopShort':'shopUse',reason||
    (item.producer?'Цех · местные запчасти −25%':item.supply?supplyUse[index]:item.commodity?item.status:item.status+' · '+item.value))
  const inspect=portButton(detail,'inspectStock','Осмотр',()=>{
    state.inspect=!state.inspect
    refresh('inspect')
  })
  inspect.setAttribute('aria-expanded',String(!!state.inspect))
  inspect.setAttribute('aria-label','Осмотр · '+item.title)
  inspect.innerHTML=stockIcon('sight')+'<span>Осмотр</span>'
  if(state.focus==='inspect')inspect.focus({preventScroll:true})
  const fit=fitting(item,member,state.slot),{slot}=fit
  state.slot=slot??-1
  const compare=portElement(detail,'div','shopCompare')
  if(slot!==undefined){
    const label=portElement(compare,'label','compareMember')
    const portrait=portElement(label,'span','crewPortrait')
    portrait.style.backgroundPosition=portraitPosition(portPerson(member,F.PERSON_ID))
    const visible=slot!==F.SPARE&&slot!==F.BACKUP
    portrait.title=visible?'После замены · '+item.title:'Снаряжение без изменений'
    if(visible)fittingPortrait(portrait,member,item.source,index,slot)
    else outfitPortrait(portrait,member)
    const select=portElement(label,'select','stockFilter')
    select.setAttribute('aria-label','Сравнить с экипировкой бойца')
    for(let i=0;i<read(F.ROSTER_COUNT);i++){
      const role=i<read(F.CREW_COUNT)?'строй':'резерв'
      const opt=portElement(select,'option','',portName(i)+(innerWidth>810?' · '+role:''))
      opt.title=portName(i)+' · '+role
      opt.value=String(i)
      opt.selected=i===member
    }
    select.onchange=()=>{state.inspect=true;changeMember(Number(select.value))}
    if(state.focus==='member')select.focus({preventScroll:true})
    const block=portElement(compare,'div','swapSlot')
    const choices=portElement(block,'div','slotTitle')
    for(const s of fit.slots){
      if(fit.slots.length===1){portElement(choices,'b','',stockSlots[s]);continue}
      const b=portButton(choices,'slotPick',stockSlots[s],()=>{state.slot=s;state.inspect=true;refresh('slot')})
      b.setAttribute('aria-pressed',String(s===slot))
      if(s===slot&&state.focus==='slot')b.focus({preventScroll:true})
    }
  }else if(item.commodity){
    compare.innerHTML=stockFact('portCargo','Трюм',tradeHold())+(market?
      stockFact('time','Поставка',commodityRefresh(item)+'-й день'):
      stockFact('coin','Уплачено',item.paid+' кр.')+stockFact('demand','Спрос',item.demand))
  }else if(item.supply){
    compare.innerHTML=stockFact('supply','Осталось партий',item.stock)
  }
  const action=portElement(detail,'div','shopActions')
  if(market){
    const buy=portButton(action,'portGold','Купить · '+price+' кр.',()=>transact(item),!item.allowed)
    if(!item.supply)buy.title='Купить на склад'
    if(slot!==undefined)portButton(action,'','Купить и примерить',()=>{
      if(transact(item))crew(game.readGame(F.CARGO,read(F.CARGO_COUNT)-1,F.SERIAL),member,slot)
    },!item.allowed).title='Покупка останется на складе, если отменить примерку'
  }else if(!item.reserved){
    if(slot!==undefined){
      const swap=portButton(action,'','Заменить',()=>{
        state.inspect=false
        commit(F.FIT_CARGO,member,slot,id)
      })
      swap.setAttribute('aria-label',portName(member)+' · '+stockSlots[slot]+' · заменить на «'+item.title+'»')
      portButton(action,'','К снаряжению',()=>crew(id,member,slot))
    }
    if(!item.cell&&item.amount<item.max)portButton(action,'',item.repair?'Снять с ремонта':'В ремонт',()=>commit(F.REPAIR_CARGO,id))
    portButton(action,'sellItem',price<0?'Нет спроса':'Продать · '+price+' кр.',()=>transact(item),!item.allowed)
  }
  if(state.inspect){
    const opposite=panes[market?1:0].grid
    const popup=portElement(opposite,'section','stockInspect')
    popup.id='inspectItem'
    inspect.setAttribute('aria-controls',popup.id)
    popup.setAttribute('aria-label','Осмотр · '+item.title)
    const close=portButton(popup,'stockClose','×',()=>{state.inspect=false;refresh('item')})
    close.setAttribute('aria-label','Закрыть осмотр')
    const content=portElement(popup,'div','shopInfo')
    content.tabIndex=0
    content.innerHTML=stockHelp(item,member,slot,true,true)
    if(state.focus==='inspect')content.focus({preventScroll:true})
  }
  state.focus=''
}
