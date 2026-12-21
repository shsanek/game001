// Exercise the exported Wasm, including combat, projection and campaign isolation.
// No writes to ship state, timers, damage, trajectories or visibility.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const u=new WebAssembly.Instance(new WebAssembly.Module(file('dist/game.wasm'))).exports
const saved=()=>Buffer.from(new Uint8Array(u.memory.buffer,u.savePtr(),u.saveSize()))
const n=(key,ship=0,g=0)=>u.readNaval(ship,g,key)
const p=(key,ship=0,id=0)=>u.readPower(ship,id,key)
const hp=id=>p(F.PW_HULL,id)
const order=(code,a=0,b=0)=>assert.equal(u.navalOrder(code,a,b),1,'order '+[code,a,b])
const deny=(code,a=0)=>assert.equal(u.navalOrder(code,a,0),0,'forbidden '+code)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-6,[x,y].join(' ≠ '))
const groups=[0,1,2,3],ids=[1,2,3]
const live=()=>n(F.NAV_RESULT)===F.NAV_LIVE
const volleys=id=>groups.reduce((sum,g)=>sum+n(F.NAV_SHOTS,id,g),0)
const targets=()=>ids.filter(id=>hp(id)>0)
const launch=(count=3,hull=F.NAV_VESPER)=>{
  assert.ok(u.startNavalGroup(31,hull,count,F.NAV_SWIFT,F.NAV_NEEDLE,F.NAV_VESPER))
  order(F.NAV_AUTOFIRE,0) // fixed crossfire and manually split targets
  assert.equal(n(F.NAV_OPPONENTS),count)
  assert.equal(n(F.NAV_SELECTED),1)
  assert.equal(n(F.NAV_PAUSED),1)
  assert.equal(n(F.NAV_SECONDS),0)
  assert.equal(n(F.NAV_HULL,count+1),-1)
  assert.equal(hp(count+1),-1)
  assert.ok(live())
}
const advance=(ms,chunk=1000)=>{
  while(ms&&live()){
    const step=Math.min(ms,chunk)
    assert.ok(u.navalStep(step))
    ms-=step
  }
}
function finished(expected){
  assert.equal(n(F.NAV_RESULT),expected)
  const time=n(F.NAV_SECONDS)
  deny(F.NAV_TARGET,1)
  deny(F.NAV_FIRE,0)
  assert.equal(u.navalStep(500),0)
  near(n(F.NAV_SECONDS),time)
}
u.start(42,F.GALAXY)
const initial=saved()
launch()
for(const test of [[0,0,1,2,3],[0,4,1,2,3],[0,3,-1,0,0],[0,2,1,-1,0],[0,3,1,1,5],[5,1,1,0,0]])
  assert.equal(u.startNavalGroup(2,...test),0)
for(const arg of [-1,0,1.5,4,NaN,Infinity])deny(F.NAV_TARGET,arg)
assert.equal(n(F.NAV_SELECTED),1)
assert.equal(n(F.NAV_OPPONENTS),3)
deny(F.NAV_BOARD)
deny(F.NAV_ESCAPE)
deny(F.NAV_DOCK)
deny(F.NAV_LEAVE)

// A single paused fire plan splits its muzzle groups across two contacts.
// Changing target during a shot cannot move the ray or change the victim.
for(const count of [2,3]){
  launch(count)
  const charge=p(F.PW_CHARGE,0,F.PW_CAPACITOR)
  order(F.NAV_FIRE,F.NAV_BOW)
  order(F.NAV_TARGET,2)
  near(n(F.NAV_DISTANCE),n(F.NAV_DISTANCE,2))
  near(n(F.NAV_CLOSING),n(F.NAV_CLOSING,2))
  assert.equal(n(F.NAV_QUEUED_TARGET),1)
  assert.equal(n(F.NAV_REASON,0,F.NAV_LEFT),F.NAV_OK)
  order(F.NAV_FIRE,F.NAV_LEFT)
  order(F.NAV_TARGET,count)
  assert.equal(n(F.NAV_QUEUED_TARGET,0,F.NAV_LEFT),2)
  assert.equal(n(F.NAV_RESERVED),24)
  advance(200)
  near(n(F.NAV_SECONDS),0)
  near(p(F.PW_CHARGE,0,F.PW_CAPACITOR),charge)
  order(F.NAV_PAUSE)
  assert.equal(n(F.NAV_SHOT_TARGET,0,F.NAV_LEFT),2)
  assert.equal(n(F.NAV_SHOT_TARGET),1)
  const ray=n(F.NAV_TO_Z)
  order(F.NAV_TARGET,1)
  advance(160)
  order(F.NAV_TARGET,count)
  near(n(F.NAV_TO_Z),ray)
  advance(840)
  assert.equal(n(F.NAV_HIT_TARGET),1)
  assert.equal(n(F.NAV_HIT_TARGET,0,F.NAV_LEFT),2)
  assert.equal(n(F.NAV_HIT_SHIELD),10)
  assert.equal(n(F.NAV_HIT_SHIELD,0,F.NAV_LEFT),20)
  if(count===3)for(const g of groups)near(p(F.PW_FIELD,3,g),p(F.PW_FIELD_MAX,3))
}

function crossfire(chunk){
  launch()
  const formation=ids.map(id=>[n(F.NAV_X,id),n(F.NAV_Z,id)])
  assert.equal(n(F.NAV_CLOSEST),2)
  order(F.NAV_PAUSE)
  advance(2800,chunk)
  assert.deepEqual(groups.map(g=>n(F.NAV_INCOMING,0,g)),[2,1,0,2])
  assert.deepEqual(ids.map(volleys),[1,1,1])
  for(const id of ids){
    assert.notDeepEqual([n(F.NAV_X,id),n(F.NAV_Z,id)],formation[id-1])
    assert.equal(n(F.NAV_MODE,id),F.NAV_STEER)
    assert.ok(groups.some(g=>p(F.PW_SHARE,id,g)>.25))
    assert.ok(groups.some(g=>n(F.NAV_SHOT_TARGET,id,g)===0))
  }
  order(F.NAV_SHIELD,F.NAV_RIGHT,54)
  advance(600,chunk)
  assert.deepEqual(ids.map(id=>groups.find(g=>n(F.NAV_HIT_TARGET,id,g)===0)).map((g,j)=>n(F.NAV_HIT_SECTOR,j+1,g)),[0,3,1])
  near(p(F.PW_SHARE,0,F.NAV_RIGHT),.54)
  assert.ok(p(F.PW_REGEN,0,F.NAV_RIGHT)>p(F.PW_REGEN,0,F.NAV_LEFT))
  advance(180000,chunk)
  finished(F.NAV_DEFEAT)
  assert.ok(groups.filter(g=>n(F.NAV_BREACH,0,g)>0).length>=2)
  return [n(F.NAV_SECONDS),...ids.map(volleys),...ids.map(id=>n(F.NAV_X,id))]
}
const defeat=crossfire(1000)
assert.deepEqual(crossfire(37),defeat)

// The farthest selected ship is already outside at 8 s. The closest
// still denies a breakaway until all three are out for four full seconds.
launch(3,F.NAV_SWIFT)
order(F.NAV_TARGET,3)
order(F.NAV_RUDDER,-1)
order(F.NAV_THROTTLE,1)
order(F.NAV_PAUSE)
advance(5000)
order(F.NAV_RUDDER,0)
advance(3000)
assert.ok(n(F.NAV_DISTANCE)>n(F.NAV_ESCAPE_RANGE))
assert.deepEqual(ids.map(i=>n(F.NAV_PURSUING,i)),[1,1,0])
near(p(F.PW_CLOAK_MARGIN),n(F.NAV_DISTANCE,2)-p(F.PW_CLOAK_RANGE))
advance(11000)
assert.deepEqual(ids.map(i=>n(F.NAV_PURSUING,i)),[1,0,0])
near(n(F.NAV_ESCAPE_TIME),0)
deny(F.NAV_LEAVE)
advance(4460)
near(n(F.NAV_ESCAPE_TIME),3.98)
deny(F.NAV_LEAVE)
advance(20)
assert.ok(n(F.NAV_CAN_LEAVE))
order(F.NAV_LEAVE)
finished(F.NAV_ESCAPED)
for(const count of [2,3])for(const reveal of [false,true]){
  launch(count)
  order(F.NAV_DISTRIBUTE,F.PW_CLOAK,1)
  order(F.NAV_CLOAK,1)
  near(n(F.NAV_ESCAPE_RANGE),135)
  order(F.NAV_PAUSE)
  advance(4000)
  assert.ok(n(F.NAV_CAN_LEAVE))
  for(const i of targets()){
    assert.equal(n(F.NAV_REASON,i),F.NAV_HIDDEN)
    assert.equal(volleys(i),0)
  }
  if(reveal){
    order(F.NAV_CLOAK,0)
    near(n(F.NAV_ESCAPE_RANGE),295)
    near(n(F.NAV_ESCAPE_TIME),0)
    deny(F.NAV_LEAVE)
  }else{
    order(F.NAV_LEAVE)
    finished(F.NAV_ESCAPED)
  }
}

for(const count of [2,3]){
  launch(count)
  order(F.NAV_TARGET,2)
  order(F.NAV_THROTTLE,1)
  order(F.NAV_RUDDER,-1)
  order(F.NAV_PAUSE)
  advance(2400)
  order(F.NAV_RUDDER,0)
  advance(2600)
  order(F.NAV_RUDDER,1)
  advance(1500)
  order(F.NAV_RUDDER,0)
  advance(count===3?4500:5000)
  order(F.NAV_THROTTLE,0)
  assert.ok(n(F.NAV_BOARD_GAP)<=0&&n(F.NAV_RELATIVE_SPEED)>n(F.NAV_DOCK_SPEED))
  deny(F.NAV_DOCK)
  advance(100)
  assert.ok(n(F.NAV_CAN_DOCK))
  order(F.NAV_PAUSE,1)
  order(F.NAV_TARGET,1)
  deny(F.NAV_DOCK)
  order(F.NAV_TARGET,2)
  assert.equal(targets().length,count)
  order(F.NAV_DOCK)
  finished(F.NAV_BOARDED)
}

// Manual helm with the batteries checked in succession. Keep the primary
// target selected so its loss exercises automatic survivor acquisition.
function victory(count){
  launch(count,count===3?F.NAV_MANTLE:F.NAV_VESPER)
  order(F.NAV_THROTTLE,count===3?-.3:0)
  order(F.NAV_RUDDER,count===3?1:-1)
  order(F.NAV_PAUSE)
  const kills=[]
  while(live()){
    const first=n(F.NAV_SELECTED)
    for(const id of [first,...targets().filter(i=>i!==first)]){
      order(F.NAV_TARGET,id)
      // This tactic concentrates fire on each ship in turn. Save the
      // other sectors for the corresponding target's own turn.
      for(const g of [3,1,0,2])if(n(F.NAV_AIM_TARGET,0,g)===id&&!n(F.NAV_REASON,0,g))order(F.NAV_FIRE,g)
    }
    order(F.NAV_TARGET,first)
    advance(200)
    if(targets().length<count-kills.length){
      kills.push(n(F.NAV_SECONDS))
      if(targets().length){
        assert.ok(live())
        if(!hp(first))assert.equal(n(F.NAV_SELECTED),n(F.NAV_CLOSEST))
        assert.ok(hp(n(F.NAV_SELECTED))>0)
        for(const i of ids.slice(0,count))if(!hp(i)){
          deny(F.NAV_TARGET,i)
          assert.equal(n(F.NAV_REASON,i),F.NAV_INACTIVE)
          assert.equal(n(F.NAV_PURSUING,i),0)
        }
      }
    }
  }
  assert.equal(kills.length,count)
  assert.ok(hp(0)>0)
  finished(F.NAV_VICTORY)
  return kills
}
const victories=[victory(2),victory(3)]
assert.deepEqual(saved(),initial)
console.log('Group drills in Wasm OK, enemy losses by second',victories,'defeat',defeat[0])
