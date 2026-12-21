// Public game.wasm only. The stock duel is replayed with identical inputs
// until the player changes one power slider. No patched state is used.
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
const dir=process.argv[2]||'dist'
const F=Function(file(dir+'/abi.js','utf8')+';return F')()
const u=new WebAssembly.Instance(new WebAssembly.Module(file(dir+'/game.wasm'))).exports
const p=(key,id=0)=>u.readPower(0,id,key),n=(key,group=0)=>u.readNaval(0,group,key)
function start(seed=31,h=F.NAV_VESPER,r=F.NAV_MANTLE){
  assert.ok(u.startNaval(seed,h,r))
  order(F.NAV_AUTOFIRE,0) // compare identical discharge sequences
}
const order=(code,a=0,b=0)=>assert.ok(u.navalOrder(code,a,b),'order '+[code,a,b])
const step=ms=>{while(ms>0){assert.ok(u.navalStep(Math.min(1000,ms)));ms-=1000}}
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
const drive=F.PW_DRIVE,shield=F.PW_SHIELD,reactor=F.PW_REACTOR
const cell=F.PW_BATTERY,cap=F.PW_CAPACITOR,veil=F.PW_CLOAK,right=F.NAV_RIGHT
const feeds=[drive,cap,shield],jets=F.PW_MANEUVER
const shares=()=>feeds.map(i=>p(F.PW_DISTRIBUTION,i))
const input=id=>p(F.PW_INPUT,id),output=id=>p(F.PW_OUTPUT,id),charge=id=>p(F.PW_CHARGE,id)
const time=()=>p(F.PW_SALVO_TIME,right),speed=()=>n(F.NAV_TARGET_SPEED)
const stores=()=>[n(F.NAV_SECONDS),n(F.NAV_SPEED),n(F.NAV_HEADING),charge(cell),charge(cap),p(F.PW_FIELD,right),p(F.PW_RELOAD,right),speed()]
function balance(){
  const fractions=shares()
  assert.equal(fractions.reduce((a,b)=>a+b),100)
  assert.ok(fractions.every(x=>Number.isInteger(x)&&x>=0))
  const supply=p(F.PW_GENERATION)+Math.min(p(F.PW_LIMIT,cell),charge(cell)/.02)
  const reserved=p(F.PW_PRIORITY)===veil?input(veil):0
  for(const id of feeds){
    const limit=p(F.PW_BUDGET,id)
    near(limit,(supply-reserved)*p(F.PW_DISTRIBUTION,id)*.01)
    const members=id===drive?[drive,jets]:[id]
    const requested=members.reduce((s,i)=>s+p(F.PW_REQUEST,i),0)
    const fraction=requested?Math.min(limit/requested,1):0
    for(const slot of members)near(input(slot),p(F.PW_REQUEST,slot)*fraction)
  }
  const supplied=[...feeds,jets].reduce((a,i)=>a+input(i),input(veil))
  near(p(F.PW_LOAD),supplied+p(F.PW_UNSERVED))
  near(p(F.PW_DRAW),supplied+input(cell))
  near(output(reactor)+output(cell),p(F.PW_DRAW))
  assert.ok(output(reactor)<=p(F.PW_GENERATION)+1e-9)
  assert.ok(output(cell)<=p(F.PW_LIMIT,cell)+1e-9)
  assert.ok(!(output(cell)&&input(cell)))
  const flow=input(cell)-output(cell)
  near(p(F.PW_BATTERY_TIME),Math.abs(flow)<1e-8?0:(flow<0?-charge(cell):p(F.PW_CAPACITY,cell)-charge(cell))/flow)
}
function set(id,percent){
  const before=stores()
  order(F.NAV_DISTRIBUTE,id,percent)
  assert.deepEqual(stores(),before,'free reserve change must not consume energy or change speed')
  balance()
  if(id!==veil)assert.equal(p(F.PW_DISTRIBUTION,id),percent)
}
for(let h=0;h<F.NAV_HULLS;++h){
  start(31,h)
  assert.deepEqual(shares(),[40,30,30])
  assert.ok(p(F.PW_LOAD)>0&&p(F.PW_BATTERY_TIME)===0)
  for(const id of feeds){
    for(let i=0;i<=100;++i)set(id,i)
    for(let i=99;i>=0;--i)set(id,i)
  }
  for(const [id,value] of [[cell,10],[reactor,90],[drive,1.5],[cap,101],[shield,NaN],[drive,-1],[veil,2]]){
    const before=shares()
    assert.equal(u.navalOrder(F.NAV_DISTRIBUTE,id,value),0)
    assert.equal(n(F.NAV_LAST),F.NAV_POWER+F.PW_INVALID)
    assert.deepEqual(shares(),before)
  }
}
start()
order(F.NAV_THROTTLE,1)
order(F.NAV_RUDDER,1)
order(F.NAV_BOOST,drive)
set(veil,1)
order(F.NAV_CLOAK,1)
balance()
assert.ok(p(F.PW_UNSERVED)>0&&p(F.PW_HIDDEN))
const frozen=stores()
step(800)
assert.deepEqual(stores(),frozen)
order(F.NAV_PAUSE)
step(20)
balance()
assert.ok(charge(cell)<frozen[3])
assert.ok(p(F.PW_CLOAK_RESERVE)>0)
const thrust=[]
for(const pct of [0,10,25,100]){
  start()
  order(F.NAV_THROTTLE,1)
  order(F.NAV_RUDDER,1)
  set(drive,pct)
  order(F.NAV_PAUSE)
  step(600)
  balance()
  near(speed(),20)
  thrust.push([n(F.NAV_SPEED),n(F.NAV_YAW)])
}
near(thrust[0][0],9)
near(thrust[0][1],0)
for(const j of [0,1])assert.ok(thrust[0][j]<thrust[1][j]&&thrust[1][j]<thrust[2][j]&&thrust[2][j]<thrust[3][j])
function armed(){
  start()
  order(F.NAV_TRACK,right)
  order(F.NAV_FIRE,F.NAV_BOW)
  order(F.NAV_FOCUS,1,0)
  order(F.NAV_THROTTLE,1)
  order(F.NAV_PAUSE)
  step(2900)
  order(F.NAV_PAUSE,1)
  order(F.NAV_FIRE,right)
  assert.ok(n(F.NAV_RESERVED)>0)
  near(time(),p(F.PW_RELOAD_TIME,right))
  order(F.NAV_PAUSE)
  step(2400)
  balance()
  assert.ok(output(cell)>0&&p(F.PW_UNSERVED)>0&&input(cap)>0&&input(shield)>0)
  step(720)
  assert.ok(input(cell)>0)
  balance()
  order(F.NAV_FIRE,right)
  set(cap,0)
  step(2400)
  assert.equal(time(),-1)
  near(charge(cap),23)
  assert.ok(p(F.PW_FIELD,right)<p(F.PW_FIELD_MAX,right))
}
armed()
order(F.NAV_PAUSE,1)
set(cap,1)
const slow=time()
near(slow,5.14)
set(cap,30)
const fast=time()
near(fast,.6)
assert.ok(slow>fast)
const before=stores()
for(let i=0;i<20;++i)near(time(),fast)
assert.deepEqual(stores(),before)
order(F.NAV_PAUSE)
step(580)
assert.equal(p(F.PW_FIRE_REASON,right),F.PW_LOADING)
step(20)
assert.equal(p(F.PW_FIRE_REASON,right),F.PW_OK)
order(F.NAV_FIRE,right)
assert.equal(n(F.NAV_SHOTS,right),3)
for(const [id,value] of [[cap,1],[shield,0],[shield,100],[drive,0],[drive,100]]){
  armed()
  set(id,value)
  const q=charge(cap),b=charge(cell),field=p(F.PW_FIELD,right)
  const regen=p(F.PW_REGEN,right),net=input(cell)-output(cell),rate=input(cap)
  step(20)
  near(charge(cap),q+rate*.02)
  near(charge(cell),b+net*.02)
  near(p(F.PW_FIELD,right),field+regen*.02)
  if(id===shield&&value===100)near(regen,6.8)
  if(id===shield&&!value)near(regen,0)
  if(id===cap)near(rate,.39)
}
start(0,F.NAV_VESPER,F.NAV_SWIFT)
set(shield,0)
order(F.NAV_RUDDER,1)
order(F.NAV_PAUSE)
step(33000)
order(F.NAV_PAUSE,1)
balance()
for(const i of [reactor,cell])assert.ok(p(F.PW_CONDITION,i)<100&&p(F.PW_CONDITION,i)>0)
assert.ok(p(F.PW_CAPACITY,cell)<p(F.PW_CAPACITY_RATING,cell))
assert.ok(p(F.PW_GENERATION)<p(F.PW_RATING,reactor))
near(charge(cell),p(F.PW_CAPACITY,cell))
console.log('Grid Wasm OK. 3015 settings, four speeds and yaw rates',thrust,'salvo wait',[slow,fast],
  'damaged reactor MW',p(F.PW_GENERATION),'battery MJ',p(F.PW_CAPACITY,cell))
