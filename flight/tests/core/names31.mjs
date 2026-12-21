// The release Wasm and actual campaign transactions. Run after ./build.sh.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const engine=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
let g=engine('dist/game.wasm')
const catalog=JSON.parse(file('data/producers.json')).items.filter(x=>x.domain==='ItemKind')
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const offer=(i,k)=>g.readGame(F.MARKET,i+F.SUPPLY_COUNT,k),cargo=(i,k)=>g.readGame(F.CARGO,i,k)
const band=(i,k)=>g.readGame(F.FLEET,i,k),job=(i,k)=>g.readGame(F.JOB,i,k)
const send=(...args)=>assert.equal(g.act(...args),1,'order '+args+' at '+read(F.WORLD_SEED))
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
let loads=0,quotes=0
function load(raw=save(),port=read(F.PORT_OPEN)){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(raw)
  assert.equal(g.restoreCampaign(raw.length,F.GALAXY),raw[4])
  assert.deepEqual(save(),raw)
  if(port)send(F.PORT,1)
  ++loads
}
function tick(){
  if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,3600)
}
function sail(i){
  send(F.SELECT,i)
  for(let n=0;n<40&&ship(F.UNDERWAY);n++)tick()
  assert.equal(read(F.DOCKED),i)
  send(F.PORT,1)
}
function start(seed,origin=0,system=0,station=0){
  assert.ok(g.startCampaign(seed,origin))
  if(system){
    send(F.TRANSFER,system)
    for(let n=0;n<40&&read(F.DESTINATION)>=0;n++)tick()
    assert.equal(read(F.SYSTEM_ID),system)
  }
  sail(station)
}
function sell(i){
  const serial=cargo(i,F.SERIAL),quote=cargo(i,F.SELL_PRICE),cash=read(F.CREDITS)
  assert.ok(quote>0&&quote<cargo(i,F.BASE_PRICE))
  send(F.SELL_CARGO,i,serial)
  assert.equal(read(F.CREDITS),cash+quote)
  const after=save()
  assert.equal(g.act(F.SELL_CARGO,i,serial),0)
  assert.deepEqual(save(),after)
  return quote
}
start(3057)
assert.equal(catalog.length,F.ITEM_KIND_COUNT-1)
for(const {id,code,game:x} of catalog){
  assert.equal(F[code],id)
  for(const [key,value] of [[F.BASE_PRICE,x.price],[F.GEAR_SLOT,F[x.slot]],[F.MAX_CONDITION,x.maximum],
    [F.BURDEN,x.load],[F.GEAR_TIER,x.tier],[F.GEAR_VISION,x.vision]])
    assert.equal(g.readGame(F.CATALOG,id,key),value,code+' '+key)
}
assert.equal(offer(F.EMPTY_GEAR,F.BUY_PRICE),-1)
assert.equal(offer(F.MOD_PRISM,F.BUY_PRICE),480)
assert.equal(offer(F.HELM_1,F.CONDITION),9)
assert.equal(offer(F.HELM_1,F.BUY_PRICE),16)
const initial=save()
for(const kind of [F.HELM_1,F.MOD_PRISM]){
  load(initial,true)
  const cash=read(F.CREDITS),price=offer(kind,F.BUY_PRICE),condition=offer(kind,F.CONDITION)
  send(F.BUY_CARGO,kind+F.SUPPLY_COUNT)
  assert.equal(read(F.CREDITS),cash-price)
  assert.equal(cargo(0,F.CONDITION),condition)
  assert.equal(cargo(0,F.KIND),kind)
  assert.equal(offer(kind,F.STOCK),0)
  const serial=cargo(0,F.SERIAL),slot=offer(kind,F.GEAR_SLOT)
  load()
  assert.equal(g.act(F.BUY_CARGO,kind+F.SUPPLY_COUNT),0)
  send(F.FIT_CARGO,0,slot,serial)
  assert.equal(g.personItem(0,slot,F.SERIAL),serial)
  assert.equal(g.personItem(0,slot,F.CONDITION),condition)
  load()
  send(F.STOW_ITEM,0,slot,serial)
  assert.equal(sell(1),kind===F.MOD_PRISM?72:2)
  load()
}
// The opening payroll must leave room for both front-line roles or a
// medical shipment. Stripping the crew cannot pay for four more berths.
const spans=[]
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  let low=Infinity,high=0
  for(let seed=0;seed<32;seed++){
    start(seed,origin)
    const cash=read(F.CREDITS),pair=offer(F.MOD_PIKE,F.BUY_PRICE)+offer(F.MOD_GUARD,F.BUY_PRICE)
    assert.ok(pair>0&&pair+read(F.DAILY_PAY)<cash)
    assert.ok(g.readGame(F.MARKET,F.MEDICAL_PACK,F.BUY_PRICE)+read(F.DAILY_PAY)<cash)
    const cheapest=Math.min(...Array.from({length:7},(_,i)=>g.readGame(F.APPLICANT,i,F.BUY_PRICE)))
    assert.ok(cheapest+read(F.DAILY_PAY)<cash)
    low=Math.min(low,cheapest)
    high=Math.max(high,cheapest)
    for(let i=0;i<read(F.ROSTER_COUNT);i++)for(let s=0;s<F.SLOT_COUNT;s++){
      const serial=g.personItem(i,s,F.SERIAL)
      if(serial===-1)continue
      send(F.STOW_ITEM,i,s,serial)
      sell(0)
    }
    assert.equal(g.readGame(F.HULL,F.QUARTERS,F.MODULE_BLOCK),F.MODULE_FUNDS)
    load()
  }
  spans.push([low,high])
}
// Average stock by condition of the host district. An industrial port
// supports the product line even if its other imports are scarce.
const states=Array.from({length:4},()=>[]),seen=new Set()
for(let seed=0;seed<24;seed++)for(let system=0;system<7;system++){
  start(seed,0,system)
  const damage=g.readGame(F.TILE,0,F.WAR_STATE),metal=g.readGame(F.TRADE,0,F.PRODUCES)===F.TITANATE
  assert.equal(offer(F.ARC,F.EQUIPMENT_RATE),metal?88:100+5*damage)
  assert.equal(offer(F.MOD_GUARD,F.EQUIPMENT_RATE),damage>=F.WAR_RAVAGED?88:100)
  const before=save()
  let count=0
  for(const {id,game:x} of catalog){
    const stock=offer(id,F.STOCK),price=offer(id,F.BUY_PRICE)
    if(id<=F.CASING||id===F.MOD_PIKE||id===F.MOD_GUARD)assert.ok(stock>0)
    if(stock<0){assert.equal(price,-1);continue}
    const rate=offer(id,F.EQUIPMENT_RATE),condition=offer(id,F.CONDITION)
    assert.ok(price>0&&rate>=88&&rate<=130)
    assert.equal(condition<x.maximum,id>F.EMPTY_GEAR&&x.tier===1)
    assert.equal(offer(id,F.BASE_PRICE),x.price)
    assert.ok(price>Math.max(1,Math.floor(x.price*1.49*0.15*(x.tier===1?1:1.3))))
    assert.equal(offer(id,F.BUY_PRICE),price)
    seen.add(id)
    if(id<=F.MOD_GUARD)count++
    quotes++
  }
  states[damage].push(count)
  assert.deepEqual(save(),before)
}
const averages=states.map(a=>+(a.reduce((x,y)=>x+y)/a.length).toFixed(2))
assert.ok(averages.every((v,i)=>!i||averages[i-1]>v),averages.join(','))
for(const x of catalog)if(x.id<=F.MOD_GUARD)assert.ok(seen.has(x.id),x.code)
// Same launch, different supply chains. Shipyards and metal works
// favour different kits even when both districts are undamaged.
for(const [port,product,local,imported] of [
  [1,F.TITANATE,F.ARC,F.COIL],[2,F.PHOTOFIBER,F.COIL,F.VISOR],
  [5,F.LUMINRESIN,F.VISOR,F.ARC],[6,F.HELIOCLUSTER,F.COIL,F.ARC]
]){
  start(42,0,0,port)
  assert.equal(g.readGame(F.TRADE,port,F.PRODUCES),product)
  assert.equal(offer(local,F.EQUIPMENT_RATE),88)
  assert.equal(offer(imported,F.EQUIPMENT_RATE),100)
  assert.equal(offer(local,F.BASE_PRICE),offer(imported,F.BASE_PRICE))
  assert.ok(offer(local,F.BUY_PRICE)<offer(imported,F.BUY_PRICE))
  for(const [i,p] of [50,200,200,100].entries())assert.equal(g.readGame(F.MARKET,i,F.BASE_PRICE),p)
}
start(0,0,4)
assert.equal(offer(F.ARC,F.EQUIPMENT_RATE),88)
assert.equal(offer(F.VISOR,F.EQUIPMENT_RATE),110)
const arc=offer(F.ARC,F.BUY_PRICE)
assert.ok(arc<offer(F.VISOR,F.BUY_PRICE))
send(F.BUY_CARGO,F.SUPPLY_COUNT+F.ARC)
load()
assert.equal(cargo(0,F.EQUIPMENT_RATE),88)
assert.ok(sell(0)<arc)
// Surviving equipment in an actual interception is only issued once.
start(3,F.START_SETTLERS)
const target=job(F.JOB_HUNT,F.JOB_TARGET)&255
const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(F.JOB_HUNT,k)*1000))
send(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_HUNT,F.JOB_ID))
send(F.PORT)
send(F.COURSE,...course)
for(let i=0;i<60&&band(-1,F.FLEET_PENDING)<0;i++){
  if(band(target,F.FLEET_VISIBLE)===1&&band(-1,F.FLEET_TRACK)!==target)send(F.PURSUE,target)
  tick()
}
assert.equal(band(-1,F.FLEET_PENDING),target)
send(F.INTERCEPT)
assert.equal(g.voyageAuto(),1)
assert.equal(read(F.OUTCOME),F.VICTORY)
const trophies=read(F.TROPHIES)
assert.ok(trophies>0)
load()
send(F.RETURN_CREW)
assert.equal(g.act(F.RETURN_CREW),0)
sail(0)
load()
let sold=0
for(let i=read(F.CARGO_COUNT)-1;i>=0;i--)if(cargo(i,F.DISPOSITION)===F.TROPHY){
  assert.equal(cargo(i,F.BASE_PRICE),g.readGame(F.CATALOG,cargo(i,F.KIND),F.BASE_PRICE))
  sell(i)
  sold++
}
assert.equal(sold,trophies)
load()
const legacy=JSON.parse(gunzipSync(file('tests/core/start17-legacy.json.gz')))
for(const data of Object.values(legacy)){
  load(Buffer.from(data,'base64'),false)
  for(const {id,game:x} of catalog)if(x.legacyPrice)
    assert.equal(g.readGame(F.CATALOG,id,F.BASE_PRICE),x.legacyPrice)
}
console.log('Wasm names31',{loads,quotes,averages,cheapestHire:spans,trophies,sold,legacy:Object.keys(legacy).length})

// Optionally use the preceding campaign build. Cover purchases already
// recorded in a shipment omitted from today's new stock, and inspection
// fees paid when the old gear was worth more.
if(process.argv[2]){
  const current=g,previous=engine(process.argv[2])
  let inspected=0,missing=0,repriced=0
  for(let system=0;system<7;system++)for(let seed=0;seed<12;seed++){
    g=previous
    start(seed,0,system)
    const transfer=()=>{
      const snapshot=save()
      g=current
      load(snapshot,true)
    }
    transfer()
    for(let i=0;i<7;i++){
      const before=previous.readGame(F.APPLICANT,i,F.TRYOUT_PRICE)
      if(before===current.readGame(F.APPLICANT,i,F.TRYOUT_PRICE)||!previous.readGame(F.APPLICANT,i,F.CAN_TRY))continue
      g=previous
      send(F.TRYOUT,i)
      transfer()
      assert.equal(current.readGame(F.APPLICANT,i,F.TRIED),1)
      inspected++
      break
    }
    for(const id of [F.MOD_PRISM,F.MOD_TIDE,F.MOD_RIPPLE,F.HELM_4,F.HELM_6,F.HELM_5,F.SUIT_5,F.SUIT_4]){
      const offerId=F.SUPPLY_COUNT+id
      if(previous.readGame(F.MARKET,offerId,F.CAN_BUY)!==1)continue
      const unavailable=offer(id,F.STOCK)<0
      if(!unavailable&&previous.readGame(F.MARKET,offerId,F.BASE_PRICE)===offer(id,F.BASE_PRICE))continue
      g=previous
      send(F.BUY_CARGO,offerId)
      transfer()
      assert.equal(cargo(0,F.KIND),id)
      assert.equal(cargo(0,F.CONDITION),previous.readGame(F.CARGO,0,F.CONDITION))
      assert.ok(offer(id,F.STOCK)<=0)
      if(unavailable)missing++
      else repriced++
      assert.equal(current.act(F.BUY_CARGO,offerId),0)
      sell(0)
      load()
      break
    }
  }
  g=current
  assert.ok(inspected&&missing&&repriced)
  console.log('Imported orders',{inspected,missing,repriced,loads})
}
