// Public Wasm orders only. Match exact firing times, power and targets.
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.argv[2]||'dist'
const F=Function(file(dir+'/abi.js','utf8')+';return F')()
const module=new WebAssembly.Module(file(dir+'/game.wasm'))
const fresh=()=>new WebAssembly.Instance(module).exports
let game=fresh()
const n=(k,g=0,s=0)=>game.readNaval(s,g,k),p=(k,id=0)=>game.readPower(0,id,k)
const order=(c,a=0,b=0)=>assert.ok(game.navalOrder(c,a,b),'order '+[c,a,b])
const groups=[F.NAV_BOW,F.NAV_RIGHT,F.NAV_STERN,F.NAV_LEFT]
const charge=()=>p(F.PW_CHARGE,F.PW_CAPACITOR)
const banks=key=>groups.map(g=>n(key,g))
const shots=()=>banks(F.NAV_SHOTS)
const sum=()=>shots().reduce((a,b)=>a+b)
const ms=()=>n(F.NAV_ELAPSED_MS)
function drill(count=1,hull=F.NAV_VESPER){
  assert.ok(game.startNavalGroup(31,hull,count,F.NAV_SWIFT,F.NAV_NEEDLE,F.NAV_VESPER))
  assert.equal(n(F.NAV_AUTO_ENABLED),1)
  assert.deepEqual(banks(F.NAV_ARMED),[1,1,1,1])
  assert.equal(n(F.NAV_PAUSED),1)
}
function step(time,chunk=1000){
  for(let t=0;t<time;t+=chunk)assert.ok(game.navalStep(Math.min(chunk,time-t)))
}
for(const count of [1,2,3]){
  drill(count)
  for(const [a,b] of [[NaN,0],[-1,0],[2,0],[.2,0],[0,1]]){
    assert.equal(game.navalOrder(F.NAV_AUTOFIRE,a,b),0)
    assert.equal(n(F.NAV_LAST),F.NAV_INVALID)
    assert.equal(n(F.NAV_AUTO_ENABLED),1)
  }
  // A cancelled manual plan cannot go off when the player resumes.
  order(F.NAV_FIRE)
  order(F.NAV_AUTOFIRE,0)
  assert.equal(n(F.NAV_RESERVED),0)
  order(F.NAV_PAUSE)
  step(200)
  assert.equal(sum(),0)
  order(F.NAV_PAUSE,1)
  order(F.NAV_TARGET,count)
  order(F.NAV_AUTOFIRE,1)
  const g=[0,F.NAV_BOW,F.NAV_LEFT,F.NAV_RIGHT][count]
  assert.equal(n(F.NAV_REASON,g),F.NAV_OK)
  const full=charge(),cost=p(F.PW_SHOT_COST,g)+(count>1?p(F.PW_SHOT_COST,F.NAV_BOW):0)
  step(8000)
  assert.equal(ms(),200)
  assert.equal(charge(),full)
  order(F.NAV_PAUSE)
  step(19)
  assert.equal(sum(),0)
  step(1)
  const first=[null,[1,-1,-1,-1],[1,-1,-1,2],[1,3,-1,-1]][count]
  assert.deepEqual(banks(F.NAV_SHOT_TARGET),first)
  assert.deepEqual(shots(),first.map(id=>+(id>0)))
  assert.equal(n(F.NAV_SELECTED),count)
  assert.equal(n(F.NAV_SHOT_TARGET,g),count)
  assert.equal(charge(),full-cost)
  assert.equal(n(F.NAV_SHOT_AGE,g),.02)
  // Change sights during flight. The third bank needs one more MJ,
  // which it can only get after capacitor recovery and recharging.
  order(F.NAV_TARGET,1)
  if(count===3)assert.equal(n(F.NAV_REASON,F.NAV_LEFT),F.NAV_POWER+F.PW_SPENT)
  step(800)
  assert.equal(n(F.NAV_SHOT_TARGET,g),count)
  assert.equal(n(F.NAV_SHOT_TARGET,0),1)
  assert.equal(sum(),count)
  if(count===3){
    assert.equal(n(F.NAV_SHOT_TARGET,F.NAV_LEFT),2)
    assert.ok(n(F.NAV_SHOT_AGE,F.NAV_LEFT)<.3)
  }
  order(F.NAV_AUTOFIRE,0)
  const before=shots()
  step(4200)
  assert.deepEqual(shots(),before)
  order(F.NAV_AUTOFIRE,1)
  step(2000)
  assert.ok(sum()>before.reduce((a,b)=>a+b))
  // Active cloaking suppresses all automatic banks but keeps the setting.
  drill(count)
  order(F.NAV_DISTRIBUTE,F.PW_CLOAK,1)
  order(F.NAV_CLOAK,1)
  order(F.NAV_PAUSE)
  step(4000)
  assert.ok(n(F.NAV_CAN_LEAVE)&&p(F.PW_HIDDEN)&&n(F.NAV_AUTO_ENABLED))
  assert.equal(sum(),0)
  order(F.NAV_CLOAK,0)
  step(20)
  assert.ok(!n(F.NAV_CAN_LEAVE)&&sum()===Math.min(count,2))
}

// Selecting #2 gives port priority over starboard in the first pulse.
// Once the lock moves to #3, a shortage on that mount must not block
// the cheaper port shot in the next cycle.
drill(3)
order(F.NAV_TARGET,2)
order(F.NAV_PAUSE)
step(20)
assert.deepEqual(banks(F.NAV_SHOT_TARGET),[1,-1,-1,2])
order(F.NAV_TARGET,3)
step(3580)
assert.deepEqual(shots(),[2,1,0,1])
assert.equal(n(F.NAV_REASON,F.NAV_RIGHT),F.NAV_POWER+F.PW_SPENT)
assert.equal(n(F.NAV_REASON,F.NAV_LEFT),F.NAV_OK)
step(20)
assert.deepEqual(shots(),[2,1,0,2])
assert.equal(n(F.NAV_SELECTED),3)

// Paused manual orders also find targets per sector. Disarming one
// battery cancels only that reservation. F still permits a single shot.
drill(3)
for(const [g,on] of [[-1,0],[4,0],[.5,1],[NaN,1],[1,-1],[1,2],[1,NaN]]){
  assert.equal(game.navalOrder(F.NAV_ARM,g,on),0)
  assert.equal(n(F.NAV_LAST),F.NAV_INVALID)
  assert.deepEqual(banks(F.NAV_ARMED),[1,1,1,1])
}
assert.deepEqual(banks(F.NAV_AIM_TARGET),[1,3,-1,2])
assert.equal(game.navalOrder(F.NAV_FIRE,F.NAV_STERN,0),0)
assert.equal(n(F.NAV_LAST),F.NAV_ARC)
order(F.NAV_FIRE,F.NAV_BOW)
order(F.NAV_FIRE,F.NAV_LEFT)
assert.deepEqual(banks(F.NAV_QUEUED_TARGET),[1,-1,-1,2])
assert.equal(n(F.NAV_RESERVED),24)
order(F.NAV_ARM,F.NAV_BOW,0)
assert.deepEqual(banks(F.NAV_QUEUED_TARGET),[-1,-1,-1,2])
assert.equal(n(F.NAV_RESERVED),16)
order(F.NAV_AUTOFIRE,0)
assert.equal(n(F.NAV_RESERVED),0)
order(F.NAV_FIRE,F.NAV_BOW)
order(F.NAV_PAUSE)
step(4000)
assert.deepEqual(shots(),[1,0,0,0])

// The master switch cannot re-enable a deliberately silenced bank.
drill(3)
for(const g of groups)order(F.NAV_ARM,g,0)
order(F.NAV_AUTOFIRE,0)
order(F.NAV_AUTOFIRE,1)
order(F.NAV_PAUSE)
step(100)
assert.equal(sum(),0)
order(F.NAV_ARM,F.NAV_LEFT,1)
step(20)
assert.deepEqual(banks(F.NAV_SHOT_TARGET),[-1,-1,-1,2])

// Fund both broadsides together on Vesper. With a charged Needle all
// three mounts fit in one pulse. None of them may steal the helm focus.
for(const triple of [false,true]){
  drill(3,triple?F.NAV_NEEDLE:F.NAV_VESPER)
  if(!triple)order(F.NAV_ARM,F.NAV_BOW,0)
  order(F.NAV_AUTOFIRE,0)
  order(F.NAV_BOOST,F.PW_CAPACITOR)
  if(triple){
    order(F.NAV_PAUSE)
    step(800)
    order(F.NAV_PAUSE,1)
  }
  order(F.NAV_AUTOFIRE,1)
  assert.deepEqual(banks(F.NAV_ARMED),[+triple,1,1,1])
  const before=charge(),victims=[triple?1:-1,3,-1,2]
  step(500)
  assert.equal(sum(),0)
  assert.equal(charge(),before)
  order(F.NAV_PAUSE)
  step(20)
  assert.deepEqual(banks(F.NAV_SHOT_TARGET),victims)
  assert.deepEqual(banks(F.NAV_SALVO_FLYING),victims.map(id=>+(id>0)))
  assert.deepEqual(banks(F.NAV_SHOT_AGE),victims.map(id=>id>0 ? .02 : -1))
  assert.equal(n(F.NAV_SELECTED),1)
  assert.ok(n(F.NAV_TO_Z,F.NAV_RIGHT)>0&&n(F.NAV_TO_Z,F.NAV_LEFT)<0)
  const paid=groups.reduce((total,g)=>total+(victims[g]>0?p(F.PW_SHOT_COST,g):0),0)
  assert.ok(Math.abs(charge()-(before-paid))<1e-8)
  order(F.NAV_AUTOFIRE,0)
  order(F.NAV_TARGET,2)
  step(980)
  assert.deepEqual(banks(F.NAV_HIT_TARGET),victims)
  assert.deepEqual(banks(F.NAV_HITS),victims.map(id=>+(id>0)))
  if(!triple){
    assert.deepEqual(banks(F.NAV_HIT_SHIELD),[0,40,0,20])
    for(const g of groups)assert.equal(game.readPower(1,g,F.PW_FIELD),game.readPower(1,g,F.PW_FIELD_MAX))
  }
}

// After a turn both #1 and #3 are to port, while #2 lies astern.
// Prefer the selected ship in the arc, otherwise the nearer #1.
drill(3)
order(F.NAV_AUTOFIRE,0)
order(F.NAV_RUDDER,1)
order(F.NAV_PAUSE)
step(6000)
order(F.NAV_TARGET,3)
assert.deepEqual(banks(F.NAV_AIM_TARGET),[-1,-1,2,3])
order(F.NAV_TARGET,2)
assert.deepEqual(banks(F.NAV_AIM_TARGET),[-1,-1,2,1])
order(F.NAV_AUTOFIRE,1)
step(20)
assert.deepEqual(banks(F.NAV_SHOT_TARGET),[-1,-1,2,1])
assert.equal(n(F.NAV_SELECTED),2)

// Get a real two-bank solution in a turn. With a drive boost, both
// guns separately fit but the pair must draw on distinct pulses.
for(const boost of [false,true]){
  drill()
  order(F.NAV_AUTOFIRE,0)
  order(F.NAV_RUDDER,-1)
  order(F.NAV_PAUSE)
  step(1680)
  order(F.NAV_PAUSE,1)
  if(boost)order(F.NAV_BOOST,F.PW_DRIVE)
  const both=[F.NAV_BOW,F.NAV_RIGHT],before=charge()
  for(const g of both)assert.equal(n(F.NAV_REASON,g),F.NAV_OK)
  order(F.NAV_AUTOFIRE,1)
  order(F.NAV_PAUSE)
  step(20)
  assert.deepEqual(shots(),[1,boost?0:1,0,0])
  if(boost){
    assert.equal(n(F.NAV_REASON,1),F.NAV_POWER+F.PW_PEAK)
    assert.equal(charge(),before-p(F.PW_SHOT_COST,0))
    step(280)
    assert.equal(sum(),1)
    step(20)
    assert.equal(sum(),2)
  }
  assert.equal(charge(),before-p(F.PW_SHOT_COST,0)-p(F.PW_SHOT_COST,1))
  assert.ok(p(F.PW_USABLE_PEAK)>=0)
}
// A flat capacitor stops the next bank. Restoring its feed restarts it.
drill()
order(F.NAV_DISTRIBUTE,F.PW_CAPACITOR,0)
order(F.NAV_THROTTLE,0)
order(F.NAV_PAUSE)
step(14000)
assert.equal(charge(),0)
assert.equal(n(F.NAV_REASON,3),F.NAV_POWER+F.PW_SPENT)
assert.equal(sum(),6)
order(F.NAV_DISTRIBUTE,F.PW_CAPACITOR,100)
step(2000)
assert.equal(n(F.NAV_SHOTS,3),1)
function trace(count,dt){
  drill(count)
  order(F.NAV_PAUSE)
  step(1331,dt)
  order(F.NAV_TARGET,count)
  step(8897,dt)
  return [ms(),...shots(),charge(),...groups.flatMap(g=>[n(F.NAV_HITS,g),n(F.NAV_HIT_TARGET,g),p(F.PW_FIELD,g)])]
}
for(const count of [1,2,3])assert.deepEqual(trace(count,1000),trace(count,7))

// Sign a beacon contract and pursue a real ship. Both a hold order
// and a live salvo must survive a fresh Wasm instance, byte for byte.
const act=(...args)=>assert.ok(game.act(...args),'flight '+args)
const fleet=(id,key)=>game.readGame(F.FLEET,id,key)
const job=k=>game.readGame(F.JOB,F.JOB_HUNT,k)
const ship=k=>game.readGame(F.SHIP,0,k)
const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
function restore(bytes){
  game=fresh()
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
  assert.equal(game.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  assert.deepEqual(save(),bytes)
}
function travel(){
  if(ship(F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
assert.ok(game.startCampaign(11,F.START_FOUNDERS))
act(F.SELECT,0)
for(let i=0;i<40&&ship(F.UNDERWAY);i++)travel()
act(F.PORT,1)
const target=job(F.JOB_TARGET)&255,point=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
act(F.PORT)
act(F.COURSE,...point)
for(let i=0;i<60&&fleet(-1,F.FLEET_PENDING)<0;i++){
  if(fleet(target,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==target)act(F.PURSUE,target)
  travel()
}
assert.equal(fleet(-1,F.FLEET_PENDING),target)
assert.equal(game.readGame(F.ENCOUNTER,0,F.EN_OBJECTIVE),1)
if(n(F.NAV_RESULT)!==F.NAV_LIVE)act(F.OPEN_NAVAL)
assert.ok(n(F.NAV_PAUSED)&&n(F.NAV_AUTO_ENABLED))
order(F.NAV_ARM,F.NAV_LEFT,0)
order(F.NAV_AUTOFIRE,0)
const quiet=save()
restore(quiet)
assert.equal(n(F.NAV_AUTO_ENABLED),0)
assert.deepEqual(banks(F.NAV_ARMED),[1,1,1,0])
order(F.NAV_PAUSE)
step(207)
assert.equal(sum(),0)
order(F.NAV_AUTOFIRE,1)
step(77)
assert.ok(n(F.NAV_SALVO_FLYING))
const flight=save()
step(5200)
const outcome=save()
restore(flight)
assert.equal(n(F.NAV_AUTO_ENABLED),1)
assert.deepEqual(banks(F.NAV_ARMED),[1,1,1,0])
step(5200,31)
assert.deepEqual(save(),outcome)
restore(quiet)
order(F.NAV_BOARD)
order(F.NAV_PAUSE)
for(let i=0;i<40&&n(F.NAV_RESULT)===F.NAV_LIVE;++i)step(500)
assert.equal(n(F.NAV_RESULT),F.NAV_BOARDED)
assert.equal(sum(),0)
console.log('Automatic batteries OK: independent sectors, simultaneous hits, cloak, overlap, peak, reserve, timing, beacon, reload, boarding')
