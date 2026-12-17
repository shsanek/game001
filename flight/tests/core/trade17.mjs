import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance(process.argv[2])
const save=(core=g)=>Buffer.from(new Uint8Array(core.memory.buffer,core.savePtr(),core.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const ship=key=>g.readGame(F.SHIP,0,key)
const cargo=(id,key)=>g.readGame(F.CARGO,id,key)
const market=(id,key)=>g.readGame(F.MARKET,id,key)
const quote=(id,key,k=-1)=>g.readGame(F.TRADE,id+16*(1+k),key)
const forecast=(id,key)=>g.readGame(F.FORECAST,id,key)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
let restored=0
function reload(bytes=save(),same=true){
  const wasOpen=read(F.PORT_OPEN)===1
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4],'restore '+restored)
  if(same)assert.ok(save().equals(bytes))
  if(wasOpen)send(F.PORT,1)
  ++restored
}
const tape=readFileSync('build/trade17.trace','utf8').trim().split('\n')
for(const [i,line] of tape.entries()){
  const [cmd,a,b,c,ok,hash]=line.split(' ').map(Number)
  const before=save()
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command '+i)
  const data=save()
  if(!ok)assert.deepEqual(data,before)
  assert.equal(data.reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261),hash,'C++ checksum at '+i)
  if(read(F.TRADE_LOAD)){
    assert.equal(data[4],40)
    let n=0
    for(let i=0;i<read(F.CARGO_COUNT);i++)if(cargo(i,F.TRADE_KIND)>=0){
      ++n
      assert.ok(cargo(i,F.PAID_PRICE)>0 && cargo(i,F.SOURCE_PORT)>=0)
      assert.equal(cargo(i,F.KIND),-1)
      if(read(F.PORT_OPEN))assert.equal(cargo(i,F.CAN_SELL),+(cargo(i,F.DEMAND)>0))
    }
    assert.equal(n,read(F.TRADE_LOAD))
  }
  reload(data)
}
console.log('Trade17 Wasm: '+restored+' replayed C++ states with reloads')
const legacy=process.argv.indexOf('--legacy')
if(legacy>=0){
  const old=instance(process.argv[legacy+1])
  const base=restored
  const go=(cmd,a=0,b=0,c=0)=>assert.equal(old.act(cmd,a,b,c),1)
  const check=()=>{
    g.start(1,F.ORBIT)
    reload(save(old))
    assert.equal(read(F.TRADE_LOAD),0)
    assert.equal(read(F.TRADE_SALES),0)
    assert.equal(read(F.TRADE_OUTLAY),0)
  }
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    old.startCampaign(42,origin);check()
    go(F.SELECT);go(F.ADVANCE,250);go(F.PORT,1)
    go(F.BUY_CARGO,F.SUPPLY_COUNT+F.ARC);check()
    go(F.TRYOUT,0);go(F.HIRE,0);check()
    go(F.JOB_ORDER,F.JOB_ACCEPT,old.readGame(F.JOB,F.JOB_DELIVERY,F.JOB_ID));check()
    go(F.PORT);go(F.DESCEND);check()
    const id=old.readGame(F.JOB,-1,F.JOB_ID)
    assert.equal(g.readGame(F.JOB,-1,F.JOB_ID),id)
    const total=old.readGame(F.JOB,-1,F.JOB_TOTAL)
    send(F.PORT,1)
    send(F.BUY_CARGO,64,market(64,F.BUY_PRICE),market(64,F.STOCK))
    reload()
    assert.equal(g.readGame(F.JOB,-1,F.JOB_TOTAL),total)
    assert.equal(cargo(0,F.KIND),F.ARC)
    assert.equal(cargo(1,F.TRADE_KIND),F.PHYTOGEL)
    go(F.PURSUE);go(F.PAUSE_FLIGHT);go(F.ADVANCE,3600);check()
    go(F.INTERCEPT);check()
    while(old.readGame(F.GAME,0,F.AUTOMATIC))go(F.AUTO_STEP,old.readGame(F.GAME,0,F.ACTIVE))
    go(F.PLAN_ORDER,old.readGame(F.GAME,0,F.ACTIVE),F.MOVE)
    assert.equal(save(old)[4],39);check()
    assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
  }
  console.log('Legacy campaigns: '+(restored-base)+' checks, old jobs, gear, battles and upgraded purchases')
}
if(!process.argv.includes('--stress'))process.exit(0)

// Load two lots, or the whole local batch. No free inventory or funds.
// For a failed landing the intercept is counted instead of inventing loot
// or a cash value for unsold cargo.
const report={}
function trip(id,record){
  if(read(F.PORT_OPEN))send(F.PORT)
  send(F.SELECT,id)
  for(let n=0;n<100;n++){
    if(pending()>=0){
      if(record)record.encounters++
      if(read(F.GROUND_PLANET)<0)return false
      send(F.AVOID)
    }
    if(read(F.DOCKED)===id){send(F.PORT,1);return true}
    if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
    send(F.ADVANCE,3600)
  }
  throw Error('route timeout')
}
for(const origin of [0,1,2])for(let seed=1;seed<=180;seed++){
  g.startCampaign(seed,origin)
  if(!trip(0))continue
  const base=save()
  for(const route of ['planet','station','all','wrong','surplus']){
    g.start(1,F.ORBIT);reload(base);send(F.PORT,1)
    const key=origin+'/'+route
    const row=report[key]??={launched:0,arrived:0,complete:0,positive:0,profit:0,encounters:0,risk:[0,0,0]}
    const id=route==='planet'?1:route==='wrong'||route==='surplus'?3:2
    const k=quote(0,F.PRODUCES),offer=64+k
    const cost=market(offer,F.BUY_PRICE)
    const limit=route==='all'?market(offer,F.STOCK):route==='wrong'?1:2
    const cash=read(F.CREDITS),rate=market(F.FOOD_PACK,F.BUY_PRICE),food=read(F.FOOD_USED)
    if(cash<limit*cost)continue
    for(let i=0;i<limit;i++)send(F.BUY_CARGO,offer,cost,market(offer,F.STOCK))
    send(F.PORT)
    if(route==='planet')send(F.DESCEND)
    const risk=forecast(id,F.ROUTE_RISK)
    assert.ok(risk>=1&&risk<=3)
    ++row.risk[risk-1]
    row.launched++
    if(!trip(id,row))continue
    row.arrived++
    reload()
    let last=Infinity
    while(read(F.TRADE_LOAD)>0 && cargo(0,F.CAN_SELL)>0){
      const price=cargo(0,F.SELL_PRICE)
      assert.ok(price<=last)
      send(F.SELL_CARGO,0,cargo(0,F.SERIAL));last=price
    }
    if(read(F.TRADE_LOAD)){
      assert.equal(cargo(0,F.DEMAND),0)
      assert.equal(g.act(F.SELL_CARGO,0,cargo(0,F.SERIAL),0),0)
      continue
    }
    row.complete++
    const net=read(F.CREDITS)-read(F.UNPAID)-cash-(read(F.FOOD_USED)-food)*rate/25
    if(net>0)row.positive++
    row.profit+=net
  }
}
for(const [name,row] of Object.entries(report)){
  row.meanNet=row.complete?(row.profit/row.complete).toFixed(2):null
  delete row.profit
  console.log(name,JSON.stringify(row))
}
assert.ok(report['0/station'].positive>0&&report['0/station'].positive<report['0/station'].complete)
// Full batches are often beyond the new starting budget. Check a
// saturated market with two units sent to a single-lot destination.
assert.ok(report['0/planet'].positive>0&&report['0/all'].complete>0)
assert.ok(report['0/all'].launched<report['0/station'].launched)
assert.ok(report['0/surplus'].arrived>report['0/surplus'].complete)
console.log('Trade17 stress: '+restored+' reloads')
