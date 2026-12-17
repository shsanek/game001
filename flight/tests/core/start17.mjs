import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const price=(kind,key=F.BASE_PRICE)=>g.readGame(F.MARKET,F.SUPPLY_COUNT+kind,key)
const candidate=(i,key)=>g.readGame(F.APPLICANT,i,key)
const step=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+[cmd,a,b,c])
const load=data=>{
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.ok(save().equals(data),'binary round-trip v'+data[4])
}
const reload=()=>{
  const port=read(F.PORT_OPEN)
  load(save())
  if(port)step(F.PORT,1)
}
const trace=readFileSync('build/start17.trace','utf8').trim().split('\n')
for(const [i,line] of trace.entries()){
  const [cmd,a,b,c,ok,hash]=line.split(' ').map(Number)
  assert.equal(cmd===-1?g.startCampaign(a,b):g.act(cmd,a,b,c),ok,'command '+i)
  assert.equal(save().reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261),hash,'snapshot '+i)
  reload()
}

// Actual pre-rebalance Wasm snapshots from seed 42. Every origin includes
// an inspection, a hire with a sealed cargo purchase, flight training,
// and a pending battle order. The v39 ship already has 28 berths.
const old=JSON.parse(gunzipSync(readFileSync('tests/core/start17-legacy.json.gz')))
for(const [name,value] of Object.entries(old)){
  const data=Buffer.from(value,'base64')
  load(data)
  const id=read(F.CAMPAIGN_ORIGIN),funds=[2400,1400,1000][id]
  assert.equal(read(F.INITIAL_FUNDS),funds)
  assert.equal(read(F.CREDITS),funds+read(F.REWARDS)+read(F.SALES)-read(F.OUTLAY)-read(F.HIRING)-read(F.PAYROLL))
  assert.equal(g.personItem(0,F.SUIT,F.CONDITION),100)
  assert.equal(g.personItem(0,F.HELMET,F.BASE_PRICE),8)
  assert.equal(g.readGame(F.CATALOG,F.CASING,F.BASE_PRICE),12)
  if(name.startsWith('inspected')){
    step(F.PORT,1)
    assert.equal(price(F.DUPLEX),16)
    assert.equal(candidate(0,F.TRIED),1)
    assert.equal(candidate(0,F.BUY_PRICE),120)
    step(F.HIRE,0)
    assert.equal(read(F.HIRING),157)
    reload()
  }
  if(name==='expanded'||name==='battle'){
    assert.equal(read(F.ROSTER_LIMIT),28)
    assert.equal(read(F.CREDITS),235)
  }
  if(name.startsWith('orders')||name==='battle'){
    assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
    step(F.PLAN_ORDER,read(F.ACTIVE),-1)
    reload()
    assert.equal(g.voyageAuto(),1)
    reload()
    step(F.RETURN_CREW)
    reload()
  }
}
console.log('Start17:',trace.length,'native/Wasm checks,',Object.keys(old).length,'legacy snapshots, orders and battles')
const budgets=[800,700,900]
const worlds=process.argv.includes('--stress')?256:32
for(let id=0;id<3;++id){
  const maxHires=[],liquidation=[],offers=[]
  for(let seed=0;seed<worlds;++seed){
    assert.equal(g.startCampaign(seed,id),1)
    assert.equal(read(F.CREDITS),budgets[id])
    step(F.SELECT,0)
    step(F.ADVANCE,3600)
    if(g.readGame(F.SHIP,0,F.UNDERWAY))step(F.ADVANCE,3600)
    assert.equal(read(F.DOCKED),0)
    step(F.PORT,1)
    const atPort=save(),balance=read(F.CREDITS)
    const prices=Array.from({length:7},(_,i)=>({i,amount:candidate(i,F.BUY_PRICE)})).sort((a,b)=>a.amount-b.amount)
    assert.ok(prices[0].amount+read(F.DAILY_PAY)<balance)
    offers.push(prices[0].amount)
    let hires=0
    for(const {i,amount} of prices){
      if(amount>read(F.CREDITS))break
      const slot=read(F.ROSTER_COUNT)
      step(F.HIRE,i,candidate(i,F.PROFILE_ID))
      for(let s=0;s<F.SLOT_COUNT;++s){
        for(const key of [F.KIND,F.CONDITION,F.BURDEN])assert.equal(g.applicantItem(i,s,key),g.personItem(slot,s,key))
      }
      ++hires
    }
    assert.ok(hires>0&&hires<=4)
    maxHires.push(hires)
    reload()
    load(atPort);step(F.PORT,1)
    for(let i=0;i<read(F.ROSTER_COUNT);++i)for(let s=0;s<F.SLOT_COUNT;++s){
      const serial=g.personItem(i,s,F.SERIAL),kind=g.personItem(i,s,F.KIND)
      if(kind===F.EMPTY_GEAR){assert.equal(serial,-1);continue}
      step(F.STOW_ITEM,i,s,serial)
      assert.ok(g.readGame(F.CARGO,0,F.SELL_PRICE)<g.readGame(F.CARGO,0,F.BASE_PRICE))
      step(F.SELL_CARGO,0,serial)
      assert.equal(g.act(F.SELL_CARGO,0,serial,0),0)
    }
    assert.equal(g.readGame(F.HULL,F.QUARTERS,F.MODULE_BLOCK),F.MODULE_FUNDS)
    liquidation.push(read(F.CREDITS)-balance)
    reload()
  }
  const range=a=>[Math.min(...a),Math.max(...a)].join('..')
  console.log('Origin',id,worlds,'starts, cheapest',range(offers),'maximum hires',range(maxHires),'sale of all initial gear',range(liquidation))
}
