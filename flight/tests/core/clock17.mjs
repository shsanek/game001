import {readFileSync as file,existsSync} from 'node:fs'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
const path=process.argv[2]||'dist/game.wasm'
const parse=text=>JSON.parse(text.match(/const F=Object\.freeze\((\{[^\n]+?\})\)/)[1])
const F=parse(file('build/test-abi.js','utf8')),binary=file(path),html=join(dirname(path),'index.html')
if(existsSync(html)){
  const page=file(html,'utf8')
  assert.ok(binary.equals(Buffer.from(page.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')))
  assert.deepEqual(F,parse(page))
}
const engine=new WebAssembly.Module(binary)
const g=new WebAssembly.Instance(engine).exports
const get=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const estimate=(id,k)=>g.readGame(F.FORECAST,id,k)
const act=(command,a=0,b=0,c=0)=>g.act(command,a,b,c)
const data=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const restore=blob=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(blob)
  return g.restoreCampaign(blob.length,F.GALAXY)
}
const reopen=()=>{
  const saved=data()
  assert.equal(restore(saved),saved[4])
  assert.ok(saved.equals(data()))
}
const day=6300
const tape=file('build/clock17.trace')
let count=0
for(let offset=0;offset<tape.length;){
  const line=tape.indexOf(10,offset)
  const [cmd,a,b,ok,n]=tape.toString('utf8',offset,line).split(' ').map(Number)
  offset=line+1+n
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():act(cmd,a,b),ok)
  assert.ok(data().equals(tape.subarray(line+1,offset)),'C++ vs Wasm step '+count)
  const t=get(F.WORLD_TICKS)
  assert.equal(get(F.WORLD_DAY),1+Math.floor(t/day))
  assert.equal(get(F.WORLD_HOUR),Math.floor(t*24/day)%24)
  assert.equal(get(F.WORLD_MINUTE),Math.floor(t*1440/day)%60)
  count++
}
// Direct pre-17 Wasm snapshots from seed 42. Arrival0 = SELECT 0, ADVANCE
// 46. Beacon0 = same flight to docking at tick 99, DESCEND, SELECT 1,
// PAUSE_FLIGHT 0, ADVANCE 46. Jump1 = new game, TRANSFER 1, ADVANCE 46.
const old=JSON.parse(gunzipSync(file('tests/core/clock17-legacy.json.gz')))
for(const [id,value] of Object.entries(old)){
  const blob=Buffer.from(value,'base64')
  assert.equal(restore(blob),blob[4])
  const t=id==='Beacon0'?145:46
  assert.equal(get(F.WORLD_TICKS),t)
  assert.equal(get(F.CREDITS),2400)
  assert.equal(get(F.PROVISIONS),50)
  assert.equal(ship(F.UNDERWAY),1)
  if(id==='Jump1'){
    assert.equal(get(F.TRANSIT_TICKS),46*60)
    assert.equal(get(F.TRANSIT_TOTAL),367*60)
    assert.equal(data()[4],40)
  }
  const left=estimate(-1,F.DURATION)
  assert.ok(left>0)
  reopen()
  assert.equal(act(F.ADVANCE,37),1)
  reopen()
  for(let guard=0;ship(F.UNDERWAY)&&guard<30;guard++){
    if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
    assert.equal(act(F.ADVANCE,3600),1)
  }
  assert.equal(get(F.WORLD_TICKS),t+left)
  assert.equal(ship(F.UNDERWAY),0)
  reopen()
}
const save15=JSON.parse(gunzipSync(file('tests/core/save15-legacy.json.gz')))
for(const [version,value] of Object.entries(save15)){
  assert.equal(restore(Buffer.from(value,'base64')),+version)
  assert.equal(get(F.WORLD_TICKS),+version>=27?366:250)
  reopen()
}
// The entire crew eats in every origin. Check deadlines and balances in an
// independent calculation, with varying start times and batched ADVANCE.
let cases=0
for(let seed=0;seed<32;seed++)for(let origin=0;origin<3;origin++){
  g.startCampaign(seed,origin)
  const n=get(F.ROSTER_COUNT),money=get(F.CREDITS),stock=get(F.PROVISIONS),pay=get(F.DAILY_PAY)
  const eta=estimate(0,F.DURATION)
  assert.ok(eta>day/3&&eta<day)
  assert.equal(act(F.SELECT,0),1)
  assert.equal(act(F.ADVANCE,3600),1)
  if(ship(F.UNDERWAY))assert.equal(act(F.ADVANCE,3600),1)
  assert.equal(get(F.DOCKED),0)
  assert.equal(get(F.WORLD_TICKS),eta)
  assert.equal(get(F.CREDITS),money-pay*Math.floor((eta+day/2)/day))
  assert.equal(get(F.PROVISIONS),stock-Math.floor(2*n*eta/day))
  assert.ok(get(F.CREDITS)>0&&get(F.PROVISIONS)>0&&ship(F.PAUSED))
  const id=1+seed%6,dist=g.readGame(F.SYSTEM,id,F.DISTANCE)
  const time=60*(90+Math.ceil(5.5*dist)),total=eta+time
  assert.equal(estimate(100+id,F.DURATION),time)
  assert.equal(estimate(100+id,F.PAYROLL),pay*(Math.floor((total+day/2)/day)-Math.floor((eta+day/2)/day)))
  assert.equal(estimate(100+id,F.FOOD_USED),Math.floor(total*n*2/day)-Math.floor(eta*n*2/day))
  assert.equal(act(F.TRANSFER,id),1)
  assert.equal(act(F.PAUSE_FLIGHT),1)
  for(let guard=0;ship(F.UNDERWAY)&&guard<30;guard++){
    assert.equal(act(F.ADVANCE,3456),1)
    if(!guard)reopen()
  }
  assert.equal(get(F.WORLD_TICKS),total)
  assert.equal(get(F.CREDITS),money-pay*Math.floor((total+day/2)/day))
  assert.equal(get(F.FOOD_USED)+get(F.HUNGER),Math.floor(total*2*n/day))
  assert.equal(get(F.SYSTEM_ID),id)
  assert.equal(ship(F.PAUSED),1)
  reopen()
  ++cases
}
console.log('Clock 17 Wasm:',count,'exact C++ snapshots,',cases,'first ports and stellar legs, 8 legacy snapshots OK')

if(process.argv.includes('--stress')){
  // Include all eight orbital destinations, not only the charted links.
  // Stop before combat since casualties can legitimately change the budget.
  const approach=[],local=[],direct=[],ports=[],stars=[]
  let docked=0,interrupted=0,belts=0
  for(let seed=0;seed<64;seed++){
    g.startCampaign(seed,0)
    approach.push(estimate(0,F.DURATION))
    act(F.SELECT,0);act(F.ADVANCE,3600);act(F.ADVANCE,3600)
    assert.equal(get(F.DOCKED),0)
    const port=data()
    for(let i=1;i<7;i++)stars.push(estimate(100+i,F.DURATION))
    for(let i=0;i<get(F.LANES);i++){
      const a=g.readGame(F.LANE,i,F.PORT_A),b=g.readGame(F.LANE,i,F.PORT_B)
      if(!a||!b)direct.push(estimate(a||b,F.DURATION))
    }
    for(let i=1;i<9;i++){
      const t=get(F.WORLD_TICKS),eta=estimate(i,F.DURATION)
      const pay=estimate(i,F.PAYROLL),food=estimate(i,F.FOOD_USED)
      const money=get(F.CREDITS),stock=get(F.PROVISIONS)
      ports.push(eta)
      assert.ok(eta>0)
      act(F.SELECT,i)
      assert.equal(estimate(-1,F.DURATION),eta)
      for(let n=0;n<100&&ship(F.UNDERWAY);n++){
        if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)break
        if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
        assert.equal(act(F.ADVANCE,500+(seed+i)*41),1)
        assert.equal(estimate(-1,F.DURATION),t+eta-get(F.WORLD_TICKS))
        assert.equal(estimate(-1,F.FOOD_USED),food-stock+get(F.PROVISIONS))
        assert.equal(estimate(-1,F.PAYROLL),pay-money+get(F.CREDITS))
      }
      if(get(F.DOCKED)===i){
        docked++
        if(food>Math.ceil(eta*6/day))belts++
        assert.equal(get(F.WORLD_TICKS),t+eta)
        assert.equal(get(F.CREDITS),money-pay)
        assert.equal(get(F.PROVISIONS),stock-food)
      }else{
        assert.ok(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)
        interrupted++
      }
      assert.equal(restore(port),port[4])
    }
    act(F.DESCEND)
    for(let i=1;i<get(F.TOWNS);i++)local.push(estimate(i,F.DURATION))
  }
  for(const [name,values] of Object.entries({approach,local,direct,ports,stars})){
    values.sort((a,b)=>a-b)
    const percentile=q=>(values[Math.floor((values.length-1)*q)]/day).toFixed(3)
    console.log(name,values.length,'elapsed days, min/p10/p50/p90/max', [0,.1,.5,.9,1].map(percentile))
  }
  assert.ok(docked+interrupted===512&&belts>0)
  console.log({docked,interrupted,belts})
}
