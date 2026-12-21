// Проверка каталога без запуска игры. Запуск из любого каталога.
// node tests/catalog29.mjs [--embed]  Перепаковать HTML после правки JSON.
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const path=f=>fileURLToPath(new URL('../'+f,import.meta.url))
const read=f=>readFileSync(path(f),'utf8')
function pick(s,re) {
  const match=s.match(re)
  assert.ok(match,'Изменился формат исходных таблиц '+re)
  return match[1]
}
const ints=s=>s.match(/-?\d+/g).map(Number)
const quoted=s=>[...s.matchAll(/'([^']*)'/g)].map(m=>m[1])
const arr=(s,name)=>pick(s,new RegExp('\\b'+name+'\\s*=\\s*\\[([^\\]]*)\\]'))
const table=(s,name)=>pick(s,new RegExp('\\b'+name+'(?:\\[[^\\]]*\\])?\\s*=\\s*\\{([\\s\\S]*?)\\};'))
const enums=(s,name)=>pick(s,new RegExp('enum '+name+'\\s*\\{([^}]*)\\}')).replace(/\/\/[^\n]*/g,'').split(',').map(t=>t.trim())
const counted=(s,name,last)=>{
  const codes=enums(s,name)
  assert.equal(codes.pop(),last)
  return codes
}
export function tables(){
  const api=read('core/api.h'),goods=read('core/goods.h'),shop=read('core/economy.h')
  const skills=read('core/itemskills.h'),hulls=read('core/hull.h'),yard=read('core/hull_api.h')
  const fleet=read('core/intercept_api.h'),scrap=read('core/salvage26.h')
  const items=[],excluded=[]
  function add(domain,id,code,oldName,game){
    assert.ok(code && oldName,domain+' #'+id)
    const row={domain,id,code,oldName}
    if(game) items.push({...row,game})
    else excluded.push(row)
  }
  const abilitySource=read('web/itemskills.js')
  const abilityNames=quoted(arr(abilitySource.replace(/\.\.\.Array\.from\(\{length:(\d+)\},\(\)=>\[(.*?)\]\)\.flat\(\)/,(_,n,p)=>Array(+n).fill(p).join(',')),'abilityNames'))
  const actionCodes=counted(read('core/itemskills_api.h'),'ActionType','ACTION_COUNT')
  const profiles=[...table(skills,'profiles').matchAll(/(pulse|focus)\((\w+),([^)]*)\)|\{(\w+),\s*\{([^}]+)\},\{([^}]+)\}\}/g)]
  assert.equal(actionCodes.length,profiles.length)
  assert.equal(actionCodes.length,abilityNames.length)
  const actions=profiles.map(([_,preset,key,params,module,cost,effect],id)=>{
    const code=actionCodes[id]
    let values
    if(preset){
      const [limit,low,high,armor]=ints(params)
      values=preset==='pulse'?[4,15,limit-1,0,-4,low,high,35,armor]:[7,20,limit,10,-2,low,high,40,armor,110]
    }else values=[...ints(cost),...ints(effect)]
    const [ap,fatigue,maxRange,accuracy,perHex,low,high,directPct,armorPct,powerPct=100]=values
    const sector=['FAN_SWEEP','SHEAR_CUT','BEAM_ARC','BEAM_LANE'].includes(code)
    const charge=+(sector||!!preset||['IRT_CHORD','DECK_TRIP'].includes(code))
    const self=['WHIP_RETURN','GUARD_WALL'].includes(code)
    const minRange=self?0:sector?1:charge||['PORT_HAUL','IRT_SNARE'].includes(code)?2:1
    const wear=charge&&id>=actionCodes.indexOf('GLINT_PULSE')?2:0
    return {id,code,name:abilityNames[id],profile:key||module,specialist:id>=actionCodes.indexOf('MINE_CHIP')&&id<=actionCodes.indexOf('IRT_BASH'),
      ap,fatigue,minRange,maxRange,self,accuracy,perHex,low,high,directPct,armorPct,powerPct,charge,wear}
  })
  const supplies=counted(api,'Supply','SUPPLY_COUNT')
  const names=quoted(arr(read('web/gear.js'),'itemNames'))
  const former=new Map([...pick(goods,/if\(!modern\)switch\(kind\)\{([^}]*)\}/).matchAll(/case (\w+):return (\d+);/g)].map(([,k,v])=>[k,+v]))
  const ids=counted(api,'ItemKind','ITEM_KIND_COUNT')
  const service=ints(table(goods,'service')),legacy=ints(table(goods,'legacy'))
  const catalogue=table(goods,'catalogue').replace(/\/\/[^\n]*/g,'')
    .replace(/tariff\((\w+)\)/g,(_,k)=>service[ids.indexOf(k)])
  const specs=[...catalogue.matchAll(/module\((\w+),([^)]+)\)|\{([^}]*)\}/g)]
  assert.equal(ids.length,specs.length)
  assert.equal(ids.length,names.length)
  for(const [id,code] of ids.entries()){
    if(code==='EMPTY_GEAR'){
      assert.equal(specs[id][3],'')
      add('ItemKind',id,code,names[id])
      continue
    }
    const [,weapon,stats,other]=specs[id]
    if(weapon)assert.equal(weapon,code)
    const slot=weapon?'MODULE':pick(other,/,(\w+),\d+,\d+/)
    const [maximum,load,tier,price,vision=0]=weapon?ints(stats):ints(other.replace(/,0,([A-Z]+),/,','))
    const game={price,marketId:supplies.length+id,slot,maximum,load,tier,vision}
    if(id<legacy.length)game.legacyPrice=legacy[id]
    if(former.has(code))game.legacyPrice=former.get(code)
    if(weapon){
      game.actions=code==='DUPLEX'?['CONTACT','PULSE']:actions.filter(x=>x.profile===code&&!x.specialist).map(x=>x.code)
      const charges=game.actions.map(c=>actions.find(x=>x.code===c).charge)
      game.role=charges.every(Boolean)?'ROLE_RANGED':charges.some(Boolean)?'ROLE_HYBRID':
        game.actions.includes('GUARD_WALL')?'ROLE_GUARD':game.actions.includes('PIKE_REACH')?'ROLE_REACH':'ROLE_CLOSE'
    }
    add('ItemKind',id,code,names[id],game)
  }
  const supplyNames=quoted(arr(read('web/port.js'),'supplyNames')),commodityNames=quoted(arr(read('web/trade.js'),'commodityNames'))
  const trade=read('core/trade.h'),firstOffer=+pick(trade,/firstOffer=(\d+)/)
  supplies.forEach((code,id)=>add('Supply',id,code,supplyNames[id],{
    price:ints(table(shop,'worth'))[id],marketId:id,bundle:ints(table(shop,'bundle'))[id]}))
  counted(api,'Commodity','COMMODITY_COUNT').forEach((code,id)=>add('Commodity',id,code,commodityNames[id],{
    price:ints(table(trade,'base'))[id],marketId:firstOffer+id}))
  const prices=ints(table(hulls,'newPrices')),old=ints(table(hulls,'oldPrices'))
  const shipNames=quoted(arr(read('web/yard.js'),'shipNames')),modNames=quoted(arr(read('web/hull.js'),'modules'))
  const hullCodes=counted(yard,'HullKind','HULL_COUNT'),N=hullCodes.length
  const decks=enums(fleet,'DeckModel')
  const training=quoted(arr(read('web/maps.js'),'ships'))
  const deck=code=>({deckId:decks.indexOf(code),deckCode:code,training:training[decks.indexOf(code)-1]})
  const seats=ints(table(hulls,'profiles').replace('roster::ordinaryCapacity',pick(read('core/roster.h'),/ordinaryCapacity\s*=\s*(\d+)/)))
  hullCodes.forEach((code,id)=>add('HullKind',id,code,shipNames[id],{
    price:prices[id],legacyPrice:old[id],credit:prices[N+id],legacyCredit:old[N+id],seats:seats[id],...deck('DECK_'+code)}))
  counted(yard,'HullModule','HULL_MODULES').forEach((code,id)=>add('HullModule',id,code,modNames[id],{
    price:prices[2*N+id],legacyPrice:old[2*N+id],seats:ints(table(hulls,'upgrades'))[id],compatible:hullCodes}))
  const wreck=deck('DECK_WRECK')
  add('DeckModel',wreck.deckId,wreck.deckCode,'Сухогруз «'+wreck.training+'»',{price:null,...wreck})
  const radio=read('web/intercept.js').split('function irtRadio')[1],irtNames=quoted(arr(radio,'names')),bases=quoted(arr(radio,'bases'))
  enums(fleet,'IrtHull').forEach((code,id)=>{
    if(!id)return add('IrtHull',id,code,'Нет судна Ирт')
    const design=deck(code.replace('IRT_','DECK_'))
    const callsigns=irtNames.map((name,i)=>({name,base:bases[i],system:Math.floor(i/2)})).filter((_,i)=>i%2===id-1)
    add('IrtHull',id,code,design.training,{price:null,...design,callsigns})
  })
  const parts=quoted(arr(read('web/salvage26.js'),'salvageParts'))
  const partIds=[...pick(scrap,/constexpr int parts=\d+,(.*?);/).matchAll(/(\w+)=(\d+)/g)]
  assert.equal(partIds.length,+pick(scrap,/parts=(\d+)/))
  assert.equal(partIds.length,parts.length)
  const [core,whenTrue,whenFalse]=scrap.match(/part==(\w+) \? (\w+) : (\w+)/).slice(1)
  partIds.forEach(([,key,num])=>add('salvage',+num,'salvage::'+key,parts[num],{
    price:ints(table(scrap,'price'))[num],install:key===core?whenTrue:whenFalse}))
  const recipes=counted(read('core/workshop_api.h'),'Recipe','RECIPE_COUNT')
  const recipeRows=[...table(read('core/workshop.h'),'recipes').replace('gear::spec(POWER_CELL).maximum',items.find(x=>x.code==='POWER_CELL').game.maximum).matchAll(/\{([^}]+)\}/g)]
  const recipeNames=quoted(arr(read('web/workshop.js'),'labels'))
  assert.equal(recipes.length,recipeRows.length)
  const workshop=recipes.map((code,id)=>{
    const [ticks,food,kits,ammo,cells,count]=ints(recipeRows[id][1])
    return {id,code,oldName:recipeNames[id],ticks,inputs:{FOOD_PACK:food,TOOL_PACK:kits,AMMO_PACK:ammo,POWER_CELL:cells},
      result:['POWER_CELL','MEDICAL_PACK','TOOL_PACK'][id],count}
  })
  const bayNames=quoted(arr(read('web/tactical.js').replace(/const bay=.*?\?''\s*:/,'const bay='),'bay'))
  const bays=enums(fleet,'DeckBay').map((code,id)=>({code,id,oldName:bayNames[id]}))
  const layouts=decks.map((code,id)=>({id,code,item:items.find(x=>x.game.deckCode===code)?.code??null}))
  return {items,actions,excluded,workshop,bays,layouts}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const c=JSON.parse(read('data/producers.json')),source=tables()
  const key=x=>x.code??x.key
  const byKey=new Map([...c.items,...c.variants,...c.proposals].map(x=>[key(x),x]))
  assert.equal(byKey.size,c.items.length+c.variants.length+c.proposals.length)
  assert.deepEqual(c.items.map(({domain,id,code,oldName,game})=>({domain,id,code,oldName,game})),source.items)
  for(const name of ['actions','workshop','bays','layouts','excluded']) assert.deepEqual(c[name],source[name],name)
  assert.equal(c.items.filter(x=>x.domain==='ItemKind').length,42)
  assert.equal(c.items.filter(x=>x.game.slot==='MODULE').length,19)
  assert.equal(c.excluded[0].id,7)
  assert.equal(c.excluded[0].code,'EMPTY_GEAR')
  assert.deepEqual(c.specialists.map(s=>s.action),c.actions.filter(a=>a.specialist).map(a=>a.code))
  for(const s of c.specialists){
    assert.ok(read('core/itemskills.h').includes('role=='+s.role+' ? '+s.action))
    assert.ok(read('web/intercept.js').split('\n').some(row=>row.includes("['"+s.name+"'")&&row.includes('F.'+s.action)))
  }
  const seen=new Set(),shortNames=new Set()
  for(const [code,x] of byKey){
    assert.ok(c.categories[x.category]&&c.families[x.family]&&c.manufacturers.some(m=>m.id===x.manufacturer&&c.origins[m.origin]),code)
    assert.equal(x.name,x.kind+' '+x.model)
    assert(!seen.has(x.name),x.name)
    seen.add(x.name)
    assert.ok(x.generation>0&&x.years[0]<=x.years[1]&&x.years[0]>=c.eras[0].from&&x.years[1]<=c.eras.at(-1).to,code)
    assert.ok(x.purpose&&x.change&&x.art.shape&&x.art.materials&&(x.category!=='weapon'||x.art.grip),code)
    for(const parent of x.predecessors)assert.ok(byKey.has(parent)&&byKey.get(parent).years[0]<x.years[0],code+' ← '+parent)
    if(x.source)assert.ok(byKey.get(x.source)?.domain==='ItemKind'&&!x.game,code)
    if(x.status==='proposal')assert.ok(!('id'in x||'code'in x||'game'in x),code)
    if(x.domain==='ItemKind'){
      assert.ok(x.short&&x.short.length<=18&&x.short.includes(x.model.split(' ')[0]),code+' short')
      assert.ok(x.note&&x.note.length<=80,code+' note')
      assert(!shortNames.has(x.short),x.short)
      shortNames.add(x.short)
    }
    if(!x.game)continue
    const g=x.game
    assert.ok(g.price===null?['IrtHull','DeckModel'].includes(x.domain):g.price>0,code)
    if(g.slot==='MODULE')assert.ok(g.actions.length && g.actions.every(k=>c.actions.some(a=>a.code===k&&!a.specialist)),code)
    if(g.install)assert.equal(byKey.get(g.install).domain,'HullModule')
  }
  assert.deepEqual(c.variants.map(x=>byKey.get(x.source).id).sort((a,b)=>a-b),[4,8,9,14,18,19,20,28,29,30,39])
  assert.deepEqual(byKey.get('MOD_PRISM').game.actions,['PRISM_PULSE','PRISM_FOCUS'])
  assert.deepEqual(c.actions.filter(a=>a.profile==='MOD_PRISM').map(a=>[a.minRange,a.maxRange,a.low,a.high,a.armorPct]),[[2,5,40,55,70],[2,6,40,55,70]])
  assert.equal(byKey.get('MOD_PRISM').id,15)
  assert.equal(byKey.get('MOD_PRISM').name,'Импульсный карабин К-3Б «Клин»')
  assert.equal(byKey.get('MOD_PRISM').short,'Карабин К-3Б')
  const hardware=[...table(read('core/ship_rig31.h'),'catalog').matchAll(/\{"([^"]+)","([^"]+)",(\d+)\}/g)]
  assert.deepEqual(c.proposals.map(x=>[x.name,x.manufacturer,x.yardPrice]),
    hardware.filter(m=>+m[3]).map(([,name,maker,price])=>[name,maker,+price]))
  for(const x of c.proposals)assert.ok(x.status==='fitting'&&!('id'in x||'code'in x||'game'in x))
  assert.equal(byKey.get('plan.maneuver').yardPrice,300)
  const template=read('PRODUCERS.html'),marker=/<script type="application\/json" id="catalog">[\s\S]*?<\/script>/
  assert.ok(marker.test(template))
  const output=template.replace(marker,()=>'<script type="application/json" id="catalog">'+JSON.stringify(c).replaceAll('<','\\u003c')+'</script>')
  if(process.argv.includes('--embed'))writeFileSync(path('PRODUCERS.html'),output)
  else assert.ok(output===template,'JSON изменён. Выполните node tests/catalog29.mjs --embed')
  assert.ok(!/<(?:script|img|link|iframe)\b[^>]*\b(?:src|href)\s*=/i.test(output),'Внешний ресурс')
  console.log('Каталог проверен',Object.fromEntries([...new Set(c.items.map(x=>x.domain))].map(d=>[d,c.items.filter(x=>x.domain===d).length])),
    {actions:c.actions.length,variants:c.variants.length,proposals:c.proposals.length,recipes:c.workshop.length,layouts:c.layouts.length,bays:c.bays.length})
}
