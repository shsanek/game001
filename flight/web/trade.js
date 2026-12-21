// Names are indexed by Commodity. Every quote, remaining lot and point of
// origin comes from the same ledger as inventory, payroll and supplies.
const firstCommodity=64
const commodityNames=['Фитогель','Термоткань','Пенокамень','Титанат','Светосмола','Криосоль','Фотонить','Гелиодрузы']
const tradeMarks=[
  // Sealed seed culture, woven roll, cellular blocks, stacked ingots.
  ['#beefad','<path fill="#336746" d="M10 4h12v5l5 4v13l-4 3H9l-4-3V13l5-4Z"/><path fill="#94d668" d="M8 15h16v10H8Z"/><path d="M11 5h10M7 12h18M16 23v-5q0-5 5-5 0 5-5 5-1-3-5-3 0 4 5 4" stroke="#f3f5b5" fill="#416245"/>'],
  ['#ffb099','<path d="M4 13 20 3l8 6-14 12-1 7-10-5Z" fill="#973e48"/><path d="m3 13 10 5 15-9L20 3Z" fill="#d87966"/><path d="m14 19 14-9v8L14 28ZM6 16l4 2v5l-4-2z" fill="#63303d"/><path d="m10 9 10 6m-7-8 10 6" stroke="#ffe8b7"/>'],
  ['#ecd9ae','<path d="M3 11 20 3l9 5v13L12 29l-9-5Z" fill="#ab9368"/><path d="m3 11 9 5 17-8L20 3Z" fill="#ebd9aa"/><path d="m12 16 17-8v13l-17 8Z" fill="#6d553c"/><path d="m3 17 9 5 17-8M6 15v1m3 5v1m7 1-1 1m5-7 1-1m4 2 1-1" stroke="#fff0cc"/>'],
  ['#9ec2e1','<path d="m2 20 16-9 12 6v5l-16 7-12-5Z" fill="#566578"/><path d="m3 20 11 5 15-8-11-6Z" fill="#a9c5df"/><path d="M4 14 19 5l8 3 2 5-16 8-10-4Z" fill="#466886"/><path d="m4 14 9 3 14-9-8-3Z" fill="#d8e6e8"/><path d="m14 17-1 4m1 4v4" stroke="#f3fbff"/>'],
  // Resin ampoules, salt crystals, optical reel, radiant crystal cluster.
  ['#ffcc6a','<path d="M6 6h6v4l3 4v12l-2 2H5l-2-2V14l3-4ZM19 3h7v4l3 4v12l-2 3h-9l-2-3V11l3-4Z" fill="#925423"/><path d="M5 17h8v8H5ZM18 12h9v10h-9Z" fill="#ffb132"/><path d="M6 7h6m7-3h7m-6 12v4M7 19v4" stroke="#fff4b6" stroke-width="2"/>'],
  ['#b2f6ff','<path d="m4 22 5-10 6 3 3-11 7 3 3 14-9 8-9-2Z" fill="#4465ae"/><path d="M15 15 18 4l4 9-5 11ZM5 22l4-10 3 7-2 8Z" fill="#b9f4ff"/><path d="m22 13 3-6 3 14-11 3Z" fill="#62bee6"/><path d="m12 19 3-4m-5 12 7-3 2 5" fill="none"/>'],
  ['#e7b1ff','<path d="M4 9h24v4H4zM4 22h24v4H4z" fill="#b38bbc"/><path d="M7 11h18v12H7Z" fill="#713f9d"/><ellipse cx="16" cy="8" rx="12" ry="5" fill="#bb83e3"/><ellipse cx="16" cy="8" rx="6" ry="2" fill="#28193b"/><path d="m7 15 18 3-18 2 18 2q6 4 3 7" fill="none" stroke="#f2d9ff"/>'],
  ['#ffdf97','<path d="M4 26 2 12l8 4 5-13 6 7 7-3-2 12 4 3-7 6H9Z" fill="#c15b28"/><path d="m10 16 5-13 2 17 4-10 7-3-8 14-4 6Z" fill="#ffd367"/><path d="m4 26 6-10 6 11 8-9 6 4-7 6Z" fill="#853f32"/><path d="m2 12 14 15m5-17-1 11 6-2" stroke="#fff6c1" fill="none"/>']
]
function commodityIcon(kind){
  const [ink,shape]=tradeMarks[kind]
  return '<svg class="itemIcon" aria-hidden="true" viewBox="0 0 32 32"><g fill="none" stroke="'+ink+
    '" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">'+shape+'</g></svg>'
}
const tradeQuote=(port,key,kind=-1)=>game.readGame(F.TRADE,port+16*(1+kind),key)
function tradeSummary(id){
  const made=tradeQuote(id,F.PRODUCES),wanted=tradeQuote(id,F.NEEDS)
  if(made<0||wanted<0)return ''
  const left=tradeQuote(id,F.FULL_BIDS),relief=tradeQuote(id,F.RELIEF_PRODUCT)
  const extra=relief>=0?'  /  Помощь · '+commodityNames[relief]+' ×'+tradeQuote(id,F.DEMAND,relief):''
  return 'Выпуск · '+commodityNames[made]+'   /   Спрос · '+commodityNames[wanted]+
    ' ×'+tradeQuote(id,F.DEMAND,wanted)+extra+(left===0?' · склад заполнен':'')
}
function tradeSupply(id){
  const left=tradeQuote(id,F.FULL_BIDS)
  const relief=tradeQuote(id,F.RELIEF_PRODUCT)
  const help=relief>=0?'<div class="stockNote">Помощь после войны · '+commodityNames[relief]+' ×'+
    tradeQuote(id,F.DEMAND,relief)+'. Принимают до трёх партий в день.</div>':''
  if(left<0||left===4)return help
  const day=game.readGame(F.JOB,-1,F.JOB_SUPPLY_DAY)
  return help+'<div class="stockNote">'+(left?'Партий с прибылью до насыщения — '+left+'.':
    'Склад заполнен. Выкуп не дороже 88% от базы.')+' Пополнение на '+day+'-й день или после внешнего рейса по заказу.</div>'
}
const tradeDelta=n=>(n<0?'−':n>0?'+':'')+Math.abs(n)
const tradeHold=()=>read(F.TRADE_LOAD)+'/'+read(F.TRADE_SLOTS)
function commodityItem(source,index){
  const get=key=>game.readGame(source,index,key),market=source===F.MARKET
  const kind=get(F.TRADE_KIND),local=tradeQuote(read(F.DOCKED),F.PRODUCES)===kind
  const demand=get(F.DEMAND),paid=get(F.PAID_PRICE),price=get(market?F.BUY_PRICE:F.SELL_PRICE)
  const stock=market?get(F.STOCK):1
  const salt=!market&&kind===F.CRYOSALT&&storyRead(F.STORY_SALT_LOT,F.STORY_SALT)===index
  const share=salt?storyRead(F.STORY_SUPPLY_COUNT,F.STORY_SALT):0
  const sealed=share>0&&storyRead(F.STORY_ACTIVE)===F.STORY_SALT
  const status=market?(local?'Местный':'Привозной')+' · ×'+stock:
    price<0?(demand===0?'Спрос исчерпан':'В трюме'):'Разница '+tradeDelta(price-paid)+' кр.'
  return {source,index,commodity:true,market,kind,local,group:'trade',share,sealed,title:commodityNames[kind]+(share?' · '+share+'/4':''),
    id:market?index:get(F.SERIAL),base:get(F.BASE_PRICE),price,paid,demand,stock,status,
    origin:market?'':ground.portName(get(F.SOURCE_PORT)),value:paid+' кр.',allowed:get(market?F.CAN_BUY:F.CAN_SELL)===1}
}
const commodityRefresh=it=>read(F.WORLD_DAY)+game.readGame(F.MARKET,it.index,F.STOCK_REFRESH)
function commodityHelp(item,trade=false){
  const {status,market,local,paid,price,demand,origin}=item
  const heading=stockHeading(item,market?status:origin+' · Торговый груз')
  const hold=stockFact('portCargo','Трюм',tradeHold())
  const offer=market?stockFact('time','Поставка',commodityRefresh(item)+'-й день'):stockFact('coin','Уплачено',paid+' кр.')
  const facts=['<div class="stockFacts">'+hold+offer+'</div>']
  if(item.sealed)return heading+facts.join('')+'<div class="stockNote">Партия для Леи. Расчёт через «Заказы» у получателя.</div>'
  if(trade){
    if(!market){
      const benefit=reputation.sale(item.index)
      if(benefit)facts.push('<div class="stockNote">За поставку · '+benefit+'</div>')
      facts.push('<div class="stockFacts">'+stockFact('demand','Примут',demand)+
        (price<0?'':stockFact('difference','Разница',stockChange(price-paid)+' кр.'))+'</div>')
    }
    const note=!market&&!demand?'Новые заявки на рассвете':local?'Местное производство · выкуп 15%':market?'Наценка за ввоз 50%':''
    if(note)facts.push('<div class="stockNote">'+note+'</div>')
    facts.push(tradeSupply(read(F.DOCKED)),tradeRoute(item))
  }else if(price>=0)facts.push('<div class="stockFacts">'+stockFact('demand','Спрос',demand)+
    stockFact('coin','Выкуп',price+' кр.')+stockFact('difference','Разница',stockChange(price-paid)+' кр.')+'</div>')
  return heading+facts.join('')+stockPrices(item,trade&&price>=0)
}
// Compare one lot at today's quotes. The forecast for a direct journey
// includes wages for the whole crew, not a deduction from every lot.
function tradeRoute(item){
  const n=ground.active?read(F.TOWNS):read(F.TILES)
  let best=-1,bid=0
  for(let id=0;id<n;++id){
    if(id===read(F.DOCKED))continue
    const price=Math.floor(tradeQuote(id,F.SELL_PRICE,item.kind)*(item.share||4)/4)
    if(price>bid){best=id;bid=price}
  }
  if(!item.market&&item.price>0&&item.price>=bid){
    return '<div class="stockCompareHead"><b>Лучшая цена на этой карте</b></div><div class="stockNote">'+
      (item.demand>1?'После продажи цена может снизиться.':'После продажи спрос иссякнет до утра.')+'</div>'
  }
  if(best<0)return '<div class="stockNote">На этой карте нет заявок</div>'
  const cost=item.market?item.price:item.paid
  const plan=routePlan(best)
  const demand=tradeQuote(best,F.DEMAND,item.kind)
  const next=forecast(best,F.WORLD_DAY)>read(F.WORLD_DAY)
  const rows=['<div class="stockCompareHead"><b>'+(best+1)+' · '+ground.name(best)+'</b><span>Покупатель на карте</span></div>',
    '<div class="stockFacts">'+stockFact('coin','Сейчас',bid+' кр.')+stockFact('demand','Примут',demand)+
      stockFact('difference','Разница',stockChange(bid-cost)+' кр.')+'</div>']
  rows.push(tradeSupply(best))
  if(plan){
    const food=forecast(best,F.FOOD_USED),pay=forecast(best,F.PAYROLL)
    const risk=['','низкий','средний','высокий'][forecast(best,F.ROUTE_RISK)]
    rows.push('<div class="stockFacts">'+stockFact('time','В пути',plan.time)+stockFact('route','Прибытие',plan.arrival)+'</div>',
      '<div class="stockFacts">'+stockFact('food','Провизия',food)+stockFact('cash','Оклад',pay+' кр.')+
        (risk?stockFact('risk','Риск',risk):'')+'</div>')
    if(plan.missing)rows.push('<em>Не хватит '+plan.missing+'</em>')
  }
  rows.push('<div class="stockNote">Разница за партию без расходов на рейс. '+
    (next?'До прибытия наступит рассвет, цены изменятся.':'Цены и спрос меняются на рассвете и после продажи.')+'</div>')
  if(!ground.active&&read(F.CAN_DESCEND)){
    let alt=-1,price=0
    for(let i=1;i<read(F.TOWNS);++i){
      const quote=tradeQuote(256+i,F.SELL_PRICE,item.kind)
      if(quote>price){alt=i;price=quote}
    }
    if(alt>=0&&price>cost){
      const name=ground.portName(game.readGame(F.TOWN,alt,F.UID))
      rows.push('<div class="stockFacts">'+stockFact('route','Спуск · '+(alt+1)+' · '+name,price+' кр. '+stockChange(price-cost))+
        stockFact('demand','Примут',tradeQuote(256+alt,F.DEMAND,item.kind))+'</div>')
    }
  }
  return rows.join('')
}
