// Public Wasm only, with a second instance for an optional pre-slider slot.
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
const F=Function(file('dist/abi.js','utf8')+';return F')()
const load=dir=>new WebAssembly.Instance(new WebAssembly.Module(file(dir+'/game.wasm'))).exports
const current=load('dist')
let u=current
const p=(key,id=0,ship=0)=>u.readPower(ship,id,key),n=(key,group=0)=>u.readNaval(0,group,key)
const start=(h=F.NAV_VESPER)=>assert.ok(u.startNaval(31,h,F.NAV_SWIFT))
const order=(code,a=0,b=0)=>assert.ok(u.navalOrder(code,a,b),'order '+[code,a,b])
const step=ms=>{while(ms>0){assert.ok(u.navalStep(Math.min(1000,ms)));ms-=1000}}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const groups=[F.NAV_BOW,F.NAV_RIGHT,F.NAV_STERN,F.NAV_LEFT],shield=F.PW_SHIELD,cap=F.PW_CAPACITOR
const values=(key,ship=0)=>groups.map(g=>p(key,g,ship))
const shares=()=>values(F.PW_SHARE).map(v=>Math.round(v*100))
const stores=()=>[n(F.NAV_SECONDS),n(F.NAV_SPEED),n(F.NAV_HEADING),n(F.NAV_RESERVED),
  p(F.PW_CHARGE,F.PW_BATTERY),p(F.PW_CHARGE,cap),...values(F.PW_FIELD)]
function adjust(g,amount){
  const before=stores()
  order(F.NAV_SHIELD,g,amount)
  assert.deepEqual(stores(),before)
  assert.equal(shares()[g],amount)
  assert.equal(shares().reduce((a,b)=>a+b),100)
  for(const i of groups){
    near(p(F.PW_SHARE,i)*100,shares()[i])
    assert.ok(p(F.PW_SHARE,i)>=0&&p(F.PW_SHARE,i)<=1)
  }
}
function checkPower(){
  const input=p(F.PW_INPUT,shield)
  assert.ok(input<=p(F.PW_BUDGET,shield)+1e-8&&input<=p(F.PW_LIMIT,shield)+1e-8)
  near(values(F.PW_REGEN).reduce((a,b)=>a+b),input*8/14)
  for(const i of groups)if(!shares()[i])near(p(F.PW_REGEN,i),0)
  near(p(F.PW_DRAW),p(F.PW_OUTPUT,F.PW_BATTERY)+p(F.PW_OUTPUT,F.PW_REACTOR))
}
let settings=0
for(let h=0;h<F.NAV_HULLS;++h){
  start(h)
  order(F.NAV_FIRE,F.NAV_BOW)
  for(const g of groups){
    order(F.NAV_EQUALIZE)
    for(let i=0;i<=200;++i){
      adjust(g,100-Math.abs(100-i))
      settings++
    }
  }
  for(const [g,v] of [[4,4],[-1,0],[1.5,50],[NaN,2],[0,-1],[0,101],[2,1.5],[1,NaN],[3,Infinity]]){
    const before=shares()
    assert.equal(u.navalOrder(F.NAV_SHIELD,g,v),0)
    assert.equal(n(F.NAV_LAST),F.NAV_POWER+F.PW_INVALID)
    assert.deepEqual(shares(),before)
  }
  assert.equal(u.navalOrder(F.NAV_EQUALIZE,1,1),0)
  order(F.NAV_EQUALIZE)
  assert.deepEqual(shares(),[25,25,25,25])
  adjust(0,40)
  assert.deepEqual(shares(),[40,20,20,20])
  adjust(1,60)
  assert.deepEqual(shares(),[20,60,10,10])
  adjust(1,0)
  adjust(3,0)
  assert.deepEqual(shares(),[67,0,33,0])
  adjust(0,50)
  assert.deepEqual(shares(),[50,0,50,0])
  step(700)
  assert.equal(n(F.NAV_SECONDS),0)
  assert.ok(n(F.NAV_PENDING))
  order(F.NAV_PAUSE)
  step(500)
  assert.equal(n(F.NAV_SHOTS),1)
  assert.deepEqual(shares(),[50,0,50,0])
  const ai=values(F.PW_SHARE,1)
  near(ai.reduce((a,b)=>a+b),1)
  assert.ok(Math.max(...ai)>.25)
  order(F.NAV_FOCUS,1,0)
  assert.deepEqual(shares(),[5,85,5,5])
  adjust(1,40)
  assert.deepEqual(shares(),[20,40,20,20])
}
// Swing through three enemy firing arcs without regeneration. Both
// broadside shields are damaged and draw power simultaneously.
start()
order(F.NAV_AUTOFIRE,0) // incoming fire only
order(F.NAV_DISTRIBUTE,shield,0)
order(F.NAV_RUDDER,-1)
order(F.NAV_PAUSE)
step(2200)
assert.equal(n(F.NAV_INCOMING,1),1)
step(12200)
assert.equal(n(F.NAV_INCOMING,3),2)
adjust(0,0)
adjust(2,0)
adjust(3,60)
assert.deepEqual(shares(),[0,40,0,60])
order(F.NAV_PAUSE,1)
const loads=[]
for(const pct of [0,5,20,50,100]){
  order(F.NAV_DISTRIBUTE,shield,pct)
  checkPower()
  const rates=values(F.PW_REGEN)
  near(rates[1]*3,rates[3]*2)
  loads.push([pct,p(F.PW_INPUT,shield),rates[1],rates[3]])
}
near(loads[0][1],0)
assert.ok(loads[1][1]>0&&loads[2][1]>loads[1][1]&&loads[3][1]>loads[2][1])
near(loads[3][2],3.2)
near(loads[3][3],4.8)
const frozen=stores()
step(500)
assert.deepEqual(stores(),frozen)
order(F.NAV_PAUSE)
step(500)
near(p(F.PW_FIELD,1),1.6)
near(p(F.PW_FIELD,3),20)
checkPower()
order(F.NAV_EQUALIZE)
assert.deepEqual(shares(),[25,25,25,25])
checkPower()
console.log('Shields Wasm OK, settings',settings,'[bus %, MW, right/s, left/s]',loads)

// A real pirate encounter. Read an old point slot, retain its fractional
// weights, then issue independent orders and restore in mid-pulse.
const act=(...args)=>assert.ok(u.act(...args),'campaign command '+args)
const save=()=>Buffer.from(new Uint8Array(u.memory.buffer,u.savePtr(),u.saveSize()))
const stage=data=>{
  u=current
  new Uint8Array(u.memory.buffer,u.savePtr(),u.saveCapacity()).set(data)
  return u.restoreCampaign(data.length,F.GALAXY)
}
function restore(data){
  u=current
  u.start(73,F.ORBIT)
  assert.ok(stage(data))
  assert.deepEqual(save(),data)
}
function reject(broken){
  const before=save()
  let h=2166136261
  for(const x of broken.subarray(0,-4))h=Math.imul(h^x,16777619)>>>0
  broken.writeUInt32LE(h,broken.length-4)
  assert.equal(stage(broken),0)
  assert.deepEqual(save(),before)
}
if(process.argv[2])u=load(process.argv[2])
const ship=k=>u.readGame(F.SHIP,0,k)
const tick=()=>{if(ship(F.PAUSED))act(F.PAUSE_FLIGHT);act(F.ADVANCE,3600)}
assert.ok(u.startCampaign(10,F.START_FOUNDERS))
act(F.SELECT,0)
for(let i=0;i<40&&ship(F.UNDERWAY);i++)tick()
act(F.PORT,1)
const job=k=>u.readGame(F.JOB,0,k),target=job(F.JOB_TARGET)&255
const xy=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
act(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
act(F.PORT)
act(F.COURSE,...xy)
for(let i=0;i<60&&u.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
  if(u.readGame(F.FLEET,target,F.FLEET_VISIBLE)===1&&u.readGame(F.FLEET,-1,F.FLEET_TRACK)!==target)act(F.PURSUE,target)
  tick()
}
if(n(F.NAV_RESULT)!==F.NAV_LIVE)act(F.OPEN_NAVAL)
order(F.NAV_FOCUS,.37,-.83)
order(F.NAV_FIRE,F.NAV_BOW)
order(F.NAV_CHARGE,1)
const old=save(),legacy=values(F.PW_SHARE)
assert.ok(stage(old))
assert.deepEqual(values(F.PW_SHARE),legacy)
near(p(F.PW_FOCUS_RIGHT),.37)
near(p(F.PW_FOCUS_FORWARD),-.83)
order(F.NAV_EQUALIZE)
const equal=save()
adjust(0,0)
adjust(2,0)
adjust(1,63)
const held=save()
assert.equal(held.length,equal.length)
restore(held)
assert.deepEqual(shares(),[0,63,0,37])
assert.ok(n(F.NAV_PENDING)&&p(F.PW_CHARGING))
// Mutate the stored starboard weight, preserving the outer checksum.
const signature=Buffer.alloc(8)
signature.writeDoubleLE(.63)
const offset=held.indexOf(signature)
assert.ok(offset>0&&held.lastIndexOf(signature)===offset)
for(const v of [-.1,.62,1.1,NaN]){
  const broken=Buffer.from(held)
  broken.writeDoubleLE(v,offset)
  reject(broken)
}
order(F.NAV_PAUSE)
step(137)
const pulse=save()
step(500)
const after=save()
restore(pulse)
step(500)
assert.deepEqual(save(),after)
assert.deepEqual(shares(),[0,63,0,37])
console.log('Slots OK',process.argv[2]||'current','legacy',legacy,'new',shares(),'resume at 137 + 500 ms')
