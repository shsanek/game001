// Run from flight after ./build-core.sh. Argument 1 = bundle directory.
// Argument 2 (optional) = the extra Wasm module built from power31.cpp.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

const bundle=process.argv[2]||'dist'
const moduleAt=file=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(file))).exports
const F=Function(readFileSync(resolve(bundle,'abi.js'),'utf8')+';return F')()
const u=moduleAt(resolve(bundle,'game.wasm'))
const p=(key,id=0,ship=0)=>u.readPower(ship,id,key)
const n=(key,group=0)=>u.readNaval(0,group,key)
const order=(code,a=0,b=0)=>assert.equal(u.navalOrder(code,a,b),1,'order '+[code,a,b])
const fail=(reason,code,a=0,b=0)=>{
    assert.equal(u.navalOrder(code,a,b),0)
    assert.equal(n(F.NAV_LAST),F.NAV_POWER+reason)
}
const step=ms=>assert.equal(u.navalStep(ms),1)
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' ≠ '+y)
function start(kind=F.NAV_VESPER){
    assert.equal(u.startNaval(12,kind,F.NAV_MANTLE),1)
    order(F.NAV_AUTOFIRE,0) // measure each explicitly ordered load
}
const charge=()=>p(F.PW_CHARGE,F.PW_CAPACITOR)
const reserve=()=>p(F.PW_CHARGE,F.PW_BATTERY)
const groups=[F.NAV_BOW,F.NAV_RIGHT,F.NAV_STERN,F.NAV_LEFT]
const source=JSON.parse(readFileSync('data/producers.json','utf8'))
const specs=readFileSync('core/ship_rig31.h','utf8')
for(const x of source.proposals)assert.ok(specs.includes('{"'+x.name+'","'+x.manufacturer+'",'))

for(let h=0;h<F.NAV_HULLS;h++){
    start(h)
    assert.equal(p(F.PW_HULL),p(F.PW_HULL_MAX))
    assert.ok(charge()>0 && reserve()>charge())
    for(const g of groups){
        assert.equal(p(F.PW_FIRE_REASON,g),F.PW_OK)
        assert.equal(p(F.PW_SHARE,g),.25)
        assert.ok(p(F.PW_FIELD,g)>0)
        assert.equal(p(F.PW_FIELD,g),p(F.PW_FIELD_MAX,g))
        assert.ok(p(F.PW_SHOT_COST,g)<=charge())
        const other=groups.find(k=>p(F.PW_WEAPON,k)===p(F.PW_WEAPON,g) && g!==k)
        if(g===F.NAV_RIGHT||g===F.NAV_LEFT){
            assert.equal(p(F.PW_BARRELS,g),2)
            assert.equal(p(F.PW_BARRELS,other),1)
            assert.ok(p(F.PW_DAMAGE_SHIELD,g)>p(F.PW_DAMAGE_SHIELD,other))
            assert.ok(p(F.PW_DAMAGE_HULL,g)>p(F.PW_DAMAGE_HULL,other))
            const opposite=(g+2)%4,energy=p(F.PW_WEAPON,g)===F.PW_ENERGY
            assert.equal(p(F.PW_DAMAGE_SHIELD,g)>p(F.PW_DAMAGE_SHIELD,opposite),energy)
            assert.equal(p(F.PW_DAMAGE_HULL,g)<p(F.PW_DAMAGE_HULL,opposite),energy)
        }
    }
    for(let i=0;i<F.PW_SLOTS;i++){
        start(h)
        assert.equal(p(F.PW_PRICE,i)>0,h<F.NAV_NEEDLE)
        assert.equal(p(F.PW_REPAIR,i),0)
        assert.ok(p(F.PW_RATING,i)>0)
        assert.ok(p(F.PW_CLASS,i)>=1&&p(F.PW_CLASS,i)<=3)
        assert.equal(p(F.PW_CONDITION,i),100)
        const old=charge(),cost=p(F.PW_BOOST_COST,i)
        const limit=p(F.PW_BOOST_LIMIT,i),repair=p(F.PW_BOOST_REPAIR,i)
        order(F.NAV_BOOST,i)
        near(charge(),old-cost)
        near(p(F.PW_BOOST_DRAW,i),cost/p(F.PW_PULSE_TIME))
        near(p(F.PW_LIMIT,i),limit)
        near(p(F.PW_REPAIR,i),repair)
        near(p(F.PW_CONDITION,i),100-p(F.PW_BOOST_WEAR,i))
        near(p(F.PW_BOOST_LEFT,i),p(F.PW_BOOST_TIME,i))
        assert.ok(p(F.PW_LIMIT,i)>p(F.PW_RATING,i))
        assert.equal(p(F.PW_REPAIR,i)>0,h<F.NAV_NEEDLE)
        fail(F.PW_ACTIVE,F.NAV_BOOST,i)
        step(1000)
        near(charge(),old-cost)
        order(F.NAV_PAUSE)
        step(1000)
        near(p(F.PW_BOOST_LEFT,i),p(F.PW_BOOST_TIME,i)-1)
        near(p(F.PW_BOOST_DRAW,i),0)
        assert.ok(charge()>old-cost)
    }
}
start()
for(const x of [-1,.5,F.PW_SLOTS,NaN,Infinity])fail(F.PW_INVALID,F.NAV_BOOST,x)
for(const x of [F.PW_GUN_LEFT,F.PW_BATTERY,NaN])fail(F.PW_INVALID,F.NAV_PRIORITY,x)
fail(F.PW_INVALID,F.NAV_CLOAK,2)
fail(F.PW_INVALID,F.NAV_FOCUS,0,1.1)
assert.equal(p(F.PW_FIELD,4),-1)
assert.equal(p(F.PW_PRICE,-1),-1)
assert.equal(p(F.PW_RATING,F.PW_SLOTS),-1)
assert.equal(p(F.PW_CHARGE,F.PW_DRIVE),-1)
for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
    order(F.NAV_FOCUS,i/10,j/10)
    const r=p(F.PW_FOCUS_RIGHT),f=p(F.PW_FOCUS_FORWARD)
    assert.ok(Math.hypot(r,f)<=1+1e-12)
    near(groups.reduce((sum,g)=>sum+p(F.PW_SHARE,g),0),1)
    if(i||j){
        const maximum=Math.max(f,r,-f,-r)
        for(const [g,w] of [f,r,-f,-r].entries())
            if(w===maximum)assert.equal(p(F.PW_SHARE,g),Math.max(...groups.map(k=>p(F.PW_SHARE,k))))
    }
}
order(F.NAV_FOCUS,0,-1)
near(p(F.PW_SHARE,F.NAV_STERN),.85)
near(p(F.PW_SHARE,F.NAV_BOW),.05)
order(F.NAV_RUDDER,1)
order(F.NAV_PAUSE)
step(1000)
near(p(F.PW_SHARE,F.NAV_STERN),.85)

// Full speed, boost and steering exceed even a charged battery's rate.
// Giving the cloak precedence reduces the measured acceleration instead.
const stress=priority=>{
    start()
    order(F.NAV_PRIORITY,priority)
    order(F.NAV_CLOAK,1)
    order(F.NAV_BOOST,F.PW_DRIVE)
    order(F.NAV_THROTTLE,1)
    order(F.NAV_RUDDER,1)
    order(F.NAV_PAUSE)
    step(20)
}
stress(F.PW_DRIVE)
assert.equal(p(F.PW_HIDDEN),0)
assert.equal(p(F.PW_REVEALED),F.PW_OVERLOAD)
const unmasked=p(F.PW_RESPONSE)
stress(F.PW_CLOAK)
assert.equal(p(F.PW_HIDDEN),1)
assert.ok(p(F.PW_CLOAK_RESERVE)>0)
near(p(F.PW_CLOAK_MARGIN),n(F.NAV_DISTANCE)-p(F.PW_CLOAK_RANGE))
assert.ok(p(F.PW_RESPONSE)<unmasked)
assert.ok(p(F.PW_INPUT,F.PW_DRIVE)<p(F.PW_REQUEST,F.PW_DRIVE))
assert.ok(p(F.PW_SPARE)<0 && reserve()<p(F.PW_CAPACITY,F.PW_BATTERY))
near(p(F.PW_OUTPUT,F.PW_BATTERY)+p(F.PW_OUTPUT,F.PW_REACTOR),p(F.PW_DRAW))
order(F.NAV_CLOAK,0)
order(F.NAV_THROTTLE,0)
order(F.NAV_RUDDER,0)
step(1000)
near(reserve(),p(F.PW_CAPACITY,F.PW_BATTERY))

start()
order(F.NAV_CLOAK,1)
order(F.NAV_FIRE,F.NAV_BOW)
const old=charge()
order(F.NAV_PAUSE)
near(charge(),old-p(F.PW_SHOT_COST,F.NAV_BOW))
assert.equal(p(F.PW_REVEALED),F.PW_EXPOSED_FIRE)
assert.equal(p(F.PW_FIRE_REASON,F.NAV_BOW),F.PW_LOADING)
fail(F.PW_COOLING,F.NAV_CLOAK,1)
near(p(F.PW_OUTPUT,F.PW_CAPACITOR),p(F.PW_SHOT_COST,F.NAV_BOW)/p(F.PW_PULSE_TIME))
order(F.NAV_BOOST,F.PW_SHIELD)
order(F.NAV_BOOST,F.PW_DRIVE)
order(F.NAV_BOOST,F.PW_REACTOR)
const frozen=charge()
assert.ok(frozen>p(F.PW_BOOST_COST,F.PW_BATTERY))
fail(F.PW_PEAK,F.NAV_BOOST,F.PW_BATTERY)
step(300)
near(charge(),frozen)
near(p(F.PW_OUTPUT,F.PW_CAPACITOR),0)
order(F.NAV_BOOST,F.PW_BATTERY)
step(500)
assert.ok(charge()>frozen-p(F.PW_BOOST_COST,F.PW_BATTERY))

if(process.argv[3]){
    const tests=moduleAt(process.argv[3])
    const line=tests.powerTests()
    assert.equal(line,0,'tests/core/power31.cpp line '+line)
}
console.log('Power Wasm OK — five hulls, 55 boosts, 441 shield positions, overload, cloak and salvo')
