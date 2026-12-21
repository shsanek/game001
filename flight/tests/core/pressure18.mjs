// Run from flight/. Optional --before DIR points to the frozen 17Б.1 dist/.
// --survey compares real commands on 64 seeds and three origins.
// --wasm-only runs browser checks without reading the native trace.
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const args=process.argv.slice(2)
const before=args.includes('--before')?args[args.indexOf('--before')+1]:''
const survey=args.includes('--survey')
const wasm=args[0]?.endsWith('.wasm')?args[0]:'dist/game.wasm'
function engine(path,abi){
  const F=runInNewContext(file(abi,'utf8')+';F')
  const g=new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
  const get=(s,id,k)=>g.readGame(s,id,k),r=k=>get(F.GAME,0,k),job=(k,id=-1)=>get(F.JOB,id,k)
  const fleet=(k,id=-1)=>get(F.FLEET,id,k)
  const step=(c,a=0,b=0,d=0)=>assert.equal(g.act(c,a,b,d),1,'command '+[c,a,b,d]+' day '+r(F.WORLD_DAY))
  const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
  function load(bytes,open=true){
    g.start(73,F.ORBIT)
    new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
    assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
    assert.deepEqual(save(),bytes)
    if(open)step(F.PORT,1)
  }
  const check=()=>load(save(),!!r(F.PORT_OPEN))
  function sail(id){
    if(r(F.PORT_OPEN))step(F.PORT)
    step(F.SELECT,id)
    for(let i=0;i<80;i++){
      if(fleet(F.FLEET_PENDING)>=0){
        if(r(F.GROUND_PLANET)<0)return false
        step(F.AVOID)
      }
      if(!get(F.SHIP,0,F.UNDERWAY))break
      if(get(F.SHIP,0,F.PAUSED))step(F.PAUSE_FLIGHT)
      step(F.ADVANCE,3600)
    }
    assert.equal(r(F.DOCKED),id)
    step(F.PORT,1)
    return true
  }
  const town=id=>assert.ok(sail(id),'unexpected intercept before '+id)
  function start(seed,origin,local=false){
    assert.equal(g.startCampaign(seed,origin),1)
    town(0)
    if(local){step(F.PORT);step(F.DESCEND);town(1)}
  }
  function camp(){
    step(F.PORT);step(F.CAMP)
    while(r(F.CAMP_TICKS)>0)step(F.ADVANCE,3600)
    step(F.PORT,1)
  }
  function food(days=2){
    while(r(F.PROVISIONS)<r(F.FOOD_RATE)*days&&get(F.MARKET,F.FOOD_PACK,F.CAN_BUY)===1)
      step(F.BUY_CARGO,F.FOOD_PACK)
  }
  const order=(action,id=job(F.JOB_ID))=>step(F.JOB_ORDER,action,id)
  function work(kind){
    const from=r(F.DOCKED),id=job(F.JOB_ID,kind),target=job(F.JOB_TARGET,kind)
    const pay=job(F.JOB_TOTAL,kind),risk=job(F.JOB_RATING,kind),earned=r(F.REWARDS)
    order(F.JOB_ACCEPT,id)
    if(kind===F.JOB_ARCHIVE){
      town(0);order(F.JOB_COLLECT);town(from)
    }else if(r(F.GROUND_PLANET)>=0){
      const ids=Array.from({length:r(F.TOWNS)},(_,i)=>get(F.TOWN,i,F.UID))
      town(ids.indexOf(target))
    }else if(!sail(target&255))return false
    assert.equal(job(F.JOB_TOTAL),pay)
    assert.equal(job(F.JOB_RATING),risk)
    order(F.JOB_CLAIM)
    assert.equal(r(F.REWARDS),earned+pay)
    assert.equal(g.act(F.JOB_ORDER,F.JOB_CLAIM,id,0),0)
    return true
  }
  function surveyLocal(seed,origin){
    start(seed,origin,true)
    let jobs=0
    // Same priority as audit17. Compare the balance when the hull is
    // affordable or when the calendar first reaches day eight.
    for(let i=0;i<60&&r(F.CREDITS)<4100&&r(F.WORLD_DAY)<8;++i){
      food()
      const a=job(F.JOB_ID,F.JOB_ARCHIVE),b=job(F.JOB_ID,F.JOB_DELIVERY)
      if(a>0||b>0){assert.ok(work(a>0?F.JOB_ARCHIVE:F.JOB_DELIVERY));jobs++}
      else town(r(F.DOCKED)===1?2:1)
    }
    return {jobs,day:r(F.WORLD_DAY),cash:r(F.CREDITS),late:r(F.UNPAID),miss:r(F.HUNGER)}
  }
  return {F,g,get,r,job,step,start,load,save,check,camp,food,order,town,sail,work,surveyLocal}
}
const run=engine(wasm,wasm==='dist/game.wasm'?'dist/abi.js':'build/test-abi.js')
const old=before?engine(before+'/game.wasm',before+'/abi.js'):null
const {F,g,get,r,job,step,start,load,save,check,camp,food,order,town,sail,work}=run
if(old){
  const prior=old.F
  for(const origin of [0,1,2])for(const kind of [0,1,2,3]){
    old.start(42,origin,kind===3)
    const k=kind===3?prior.JOB_ARCHIVE:kind
    old.order(prior.JOB_ACCEPT,old.job(prior.JOB_ID,k))
    if(kind===3){old.town(0);old.order(prior.JOB_COLLECT)}
    if(kind===2){old.step(prior.PORT);old.step(prior.TRAIN_FLIGHT,0)}
    const bytes=old.save()
    load(bytes,kind!==2)
    assert.equal(job(F.JOB_GRADE),-1)
    for(const key of ['JOB_TOTAL','JOB_DUE','JOB_RATING','JOB_GOAL','JOB_SIZE','JOB_RETURNING'])
      assert.equal(job(F[key]),old.job(prior[key]))
    if(kind===3){town(1);order(F.JOB_CLAIM);assert.equal(r(F.REWARDS),old.job(prior.JOB_TOTAL))}
    check()
    console.log('legacy',origin,kind,bytes[4],old.job(prior.JOB_TOTAL))
  }
}
function median(rows,k){
  const a=rows.map(r=>r[k]).sort((a,b)=>a-b)
  return (a[(a.length-1)>>1]+a[a.length>>1])/2
}
if(survey){
  for(const [name,engine] of [['17',old],['18',run]])if(engine){
    for(let origin=0;origin<3;++origin){
      const rows=Array.from({length:64},(_,i)=>engine.surveyLocal(i+1,origin))
      const wins=rows.filter(s=>s.cash>=4100)
      console.log('surface',name,origin,'4100',wins.length,'median',median(rows,'jobs'),median(rows,'day'),
        median(rows,'cash'),'range',Math.min(...rows.map(s=>s.cash)),Math.max(...rows.map(s=>s.cash)),
        'debt/hunger',rows.filter(s=>s.late||s.miss).length, '42',rows[41])
      assert.equal(wins.length,name==='17'?64:0)
    }
  }
}
if(!args.includes('--wasm-only')){
  const lines=file('build/pressure18.trace','utf8').trim().split('\n')
  for(const line of lines){
    const [cmd,a,b,c,hash,level]=line.split(' ').map(Number)
    if(cmd<0)assert.equal(g.startCampaign(a,b),1)
    else step(cmd,a,b,c)
    const data=save()
    assert.equal(data.readUInt32LE(data.length-4),hash)
    assert.equal(job(F.JOB_GRADE),level)
    check()
  }
  console.log('Pressure18 native/Wasm',lines.length,'checksums and binary restores')
}

// The posted grade, pay and risk survive a new patrol season and a change
// of crew. During a lapse the company can still take mail with no retainer.
start(1,F.START_COURIERS)
while(r(F.WORLD_DAY)<11){food();camp()}
let id=job(F.JOB_ID,F.JOB_DELIVERY)
order(F.JOB_ACCEPT,id)
const contract=()=>[F.JOB_RATING,F.JOB_TOTAL,F.JOB_ADVANCE,F.JOB_MAIL,F.JOB_OFFER_GRADE].map(k=>job(k))
const original=contract()
assert.equal(job(F.JOB_MAIL),0)
camp();check()
assert.equal(job(F.JOB_WAVE),1)
assert.deepEqual(contract(),original)
order(F.JOB_CANCEL)
assert.equal(job(F.JOB_MAIL,F.JOB_DELIVERY),1)
assert.equal(job(F.JOB_ADVANCE,F.JOB_DELIVERY),0)
check()
for(const origin of [0,1,2]){
  start(42,origin,true)
  while(!r(F.UNPAID)){food(2);camp()}
  const prior=[r(F.WORLD_DAY),r(F.UNPAID),r(F.HUNGER)]
  let done=0
  while(done<8&&(!r(F.CREDITS)||r(F.PROVISIONS)<r(F.FOOD_RATE))){
    const a=job(F.JOB_ID,F.JOB_ARCHIVE)
    if(a<0&&job(F.JOB_ID,F.JOB_DELIVERY)<0){town(2);continue}
    assert.ok(work(a>0?F.JOB_ARCHIVE:F.JOB_DELIVERY))
    ++done
    food(1)
    check()
  }
  assert.ok(done<=3&&r(F.UNPAID)===0&&r(F.PROVISIONS)>=r(F.FOOD_RATE)&&r(F.CREDITS)>0)
  console.log('recovery',origin,prior,done,r(F.CREDITS),r(F.PROVISIONS),r(F.UNPAID),r(F.HUNGER))
}

// Real-world progression, no edits to the save or invented income.
function invest(){
  const balance=()=>r(F.CREDITS)-Math.max(300,r(F.DAILY_PAY)*3)
  function hire(n){
    for(let i=0;i<7&&r(F.ROSTER_COUNT)<n;++i){
      const fee=get(F.APPLICANT,i,F.BUY_PRICE)
      if(fee<=300&&fee<=balance()&&get(F.APPLICANT,i,F.CAN_BUY))
        step(F.HIRE,i,get(F.APPLICANT,i,F.PROFILE_ID))
    }
  }
  function fit(i,slot,kind){
    const id=F.SUPPLY_COUNT+kind
    if(!get(F.MARKET,id,F.CAN_BUY)||balance()<get(F.MARKET,id,F.BUY_PRICE))return
    step(F.BUY_CARGO,id)
    step(F.FIT_CARGO,i,slot,get(F.CARGO,r(F.CARGO_COUNT)-1,F.SERIAL))
  }
  hire(3)
  if(job(F.JOB_GRADE)<1)return
  hire(6)
  if(!get(F.HULL,F.INFIRMARY,F.MODULE_INSTALLED)&&balance()>=600)step(F.INSTALL,F.INFIRMARY)
  for(let i=0;i<4;i++){
    if(i>=r(F.ROSTER_COUNT))break
    for(const [slot,kind] of [[F.HELMET,F.VISOR],[F.SUIT,F.CASING]])
      if(g.personItem(i,slot,F.CONDITION)<100)fit(i,slot,kind)
  }
  if(job(F.JOB_GRADE)<2)return
  if(r(F.ROSTER_LIMIT)<20&&balance()>=get(F.YARD,F.ARGOS,F.YARD_COST))step(F.BUY_HULL,F.ARGOS,get(F.YARD,-1,F.YARD_SERIAL))
  if(r(F.ROSTER_LIMIT)===20&&balance()>=1400)step(F.INSTALL,F.QUARTERS)
  if(r(F.ROSTER_LIMIT)>=24){
    for(let i=0;i<7&&job(F.JOB_STRENGTH)<130;i++){
      const fee=get(F.APPLICANT,i,F.BUY_PRICE)
      if(fee<=1300&&get(F.APPLICANT,i,F.RANK)>=2&&fee<=balance()&&get(F.APPLICANT,i,F.CAN_BUY))
        step(F.HIRE,i,get(F.APPLICANT,i,F.PROFILE_ID))
    }
    if(job(F.JOB_STRENGTH)>=110&&r(F.ROSTER_COUNT)<12)hire(12)
  }
}
for(const upgrade of (survey?[false,true]:[true]))for(const origin of [0,1,2]){
  start(42,origin)
  let reached=[],diversions=0
  for(let i=0;i<300;++i){
    food(4)
    if(upgrade)invest()
    const grade=job(F.JOB_GRADE)
    if(!reached[grade]){
      const date=r(F.WORLD_DAY)
      reached[grade]=date
      console.log('upgrade',origin,grade,'day',date,'credits',r(F.CREDITS),'people',r(F.ROSTER_COUNT),
        'fame',job(F.JOB_RENOWN),'job',job(F.JOB_TOTAL,F.JOB_DELIVERY),
        'archive',job(F.JOB_TOTAL,F.JOB_ARCHIVE),'bounty',job(F.JOB_TOTAL,0),'pirates',job(F.JOB_SIZE,0))
    }
    check()
    if(!upgrade&&(r(F.HUNGER)||r(F.UNPAID)))break
    assert.equal(r(F.HUNGER)+r(F.UNPAID),0)
    if(r(F.WORLD_DAY)>(survey?355:95))break
    const target=job(F.JOB_TARGET,1)&255
    if(job(F.JOB_ID,1)<0||job(F.JOB_RATING,1)>1){
      let next=-1,time=Infinity
      for(let k=0;k<9;++k)if(k!==r(F.DOCKED)&&get(F.FORECAST,k,F.ROUTE_RISK)===1&&get(F.FORECAST,k,F.DURATION)<time){
        next=k;time=get(F.FORECAST,k,F.DURATION)
      }
      ++diversions
      if(next<0||time>3*6300)camp()
      else if(!sail(next))break
      continue
    }
    if(!work(F.JOB_DELIVERY))break
    assert.equal(r(F.DOCKED),target)
  }
  if(upgrade){
    assert.equal(reached.length,4)
    assert.ok(r(F.WORLD_DAY)>(survey?355:95))
    assert.ok(r(F.ROSTER_LIMIT)>=24&&r(F.CREDITS)>0)
  }
  console.log(upgrade?'develop':'unchanged',origin,reached,r(F.WORLD_DAY),r(F.CREDITS),r(F.ROSTER_COUNT),diversions,r(F.HUNGER),r(F.UNPAID))
}
