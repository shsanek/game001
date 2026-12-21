// Exercise the shipped WebAssembly exports and generated ABI together.
// Run from the project root after ./build-core.sh. The optional argument
// is a directory containing game.wasm and abi.js.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'

const dist=resolve(process.argv[2]||'dist')
const F=Function(readFileSync(resolve(dist,'abi.js'),'utf8')+';return F')()
const u=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(resolve(dist,'game.wasm')))).exports
const read=(key,id=0,g=0)=>u.readNaval(id,g,key)
const power=(key,id=0,g=0)=>u.readPower(id,g,key)
const step=ms=>assert.equal(u.navalStep(ms),1,'advance '+ms)
function advance(ms){
    while(ms>0&&read(F.NAV_RESULT)===F.NAV_LIVE){
        const t=Math.min(1000,ms)
        step(t)
        ms-=t
    }
}
const order=(code,a=0,b=0)=>assert.equal(u.navalOrder(code,a,b),1,
    'command '+[code,a,b])
function denied(reason,code,a=0,b=0){
    assert.equal(u.navalOrder(code,a,b),0,'unexpected acceptance '+[code,a,b])
    assert.equal(read(F.NAV_LAST),reason)
}
function start(seed=1,hull=F.VESPER,enemy=F.ARGOS){
    assert.equal(u.startNaval(seed,hull,enemy),1)
    // These scenarios explicitly time single-bank shots and passive runs.
    order(F.NAV_AUTOFIRE,0)
    assert.equal(read(F.NAV_RESULT),F.NAV_LIVE)
    assert.equal(read(F.NAV_PAUSED),1)
    assert.equal(read(F.NAV_HULL),hull)
    assert.equal(read(F.NAV_HULL,1),enemy)
}
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function snapshot(){
    const a=[]
    for(let i=0;i<2;++i){
        for(let g=0;g<4;++g)for(let k=F.NAV_RESULT;k<=F.NAV_BOARD_GAP;++k){
            const value=read(k,i,g)
            assert.ok(Number.isFinite(value),'invalid naval value at '+[i,g,k])
            a.push(value)
        }
        for(let g=0;g<F.PW_SLOTS;++g)for(let k=F.PW_HULL;k<=F.PW_FIRE_REASON;++k)
            a.push(power(k,i,g))
    }
    return a
}
const saved=()=>Buffer.from(new Uint8Array(u.memory.buffer,u.savePtr(),u.saveSize()))
assert.ok(u.startCampaign(13,F.START_FOUNDERS))
const campaign=saved()
assert.equal(read(F.NAV_RESULT),F.NAV_IDLE)
assert.equal(power(F.PW_HULL),-1)
assert.equal(u.navalStep(1),0)
denied(F.NAV_INACTIVE,F.NAV_PAUSE)
start()
assert.equal(u.startNaval(1,-1,0),0)
assert.equal(u.startNaval(1,1,F.NAV_HULLS),0)
assert.equal(read(F.NAV_HULL),F.VESPER)
assert.equal(read(F.NAV_SHOTS,-1),-1)
assert.equal(read(F.NAV_SHOTS,1,4),-1)
assert.equal(read(-1),-1)
assert.equal(u.navalStep(-1),0)
assert.equal(u.navalStep(1001),0)
for(const [code,input] of [[-1,0],[F.NAV_FIRE,4],[F.NAV_TRACK,1.5],[F.NAV_FIRE,NaN],
    [F.NAV_RUDDER,Infinity],[F.NAV_THROTTLE,-.31],[F.NAV_COURSE,1e99],[F.NAV_PAUSE,2]])
    denied(F.NAV_INVALID,code,input)
denied(F.NAV_POWER+F.PW_INVALID,F.NAV_FOCUS,0,NaN)
denied(F.NAV_ARC,F.NAV_FIRE,F.NAV_STERN)
denied(F.NAV_EMPTY,F.NAV_CANCEL,F.NAV_BOW)
const charge=()=>power(F.PW_CHARGE,0,F.PW_CAPACITOR)
const full=charge(),cost=power(F.PW_SHOT_COST)
order(F.NAV_FIRE,F.NAV_BOW)
assert.equal(read(F.NAV_PENDING),1)
assert.equal(read(F.NAV_RESERVED),cost)
denied(F.NAV_QUEUED,F.NAV_FIRE)
let before=snapshot()
advance(8000)
assert.deepEqual(snapshot(),before)
order(F.NAV_CANCEL)
assert.equal(read(F.NAV_PENDING),0)
assert.equal(read(F.NAV_RESERVED),0)
assert.equal(charge(),full)
assert.equal(read(F.NAV_SHOTS),0)
assert.equal(read(F.NAV_SHOT_AGE),-1)
assert.equal(read(F.NAV_HIT_AGE),-1)
assert.ok(read(F.NAV_FLIGHT)>0)
near(read(F.NAV_LEAD_X),read(F.NAV_X,1)+read(F.NAV_VX,1)*read(F.NAV_FLIGHT))
near(read(F.NAV_LEAD_Z),read(F.NAV_Z,1)+read(F.NAV_VZ,1)*read(F.NAV_FLIGHT))
order(F.NAV_FIRE)
order(F.NAV_PAUSE,0)
near(charge(),full-cost)
assert.equal(read(F.NAV_SHOTS),1)
assert.equal(read(F.NAV_PENDING),0)
assert.equal(read(F.NAV_SALVO_FLYING),1)
denied(F.NAV_POWER+F.PW_LOADING,F.NAV_FIRE)
step(19)
near(read(F.NAV_SECONDS),0)
step(1)
near(read(F.NAV_SECONDS),.02)
step(1000)
assert.equal(read(F.NAV_SALVO_FLYING),0)
order(F.NAV_PAUSE,1)
before=snapshot()
step(1000)
assert.deepEqual(snapshot(),before)

// Throttle and helm are orders. Actual motion is continuous across orders.
let profiles=[]
for(let h=0;h<F.NAV_HULLS;h++){
    start(7,h,F.NAV_MANTLE)
    let v=read(F.NAV_SPEED),a=read(F.NAV_HEADING)
    order(F.NAV_THROTTLE,1)
    order(F.NAV_RUDDER,1)
    near(read(F.NAV_SPEED),v)
    near(read(F.NAV_TARGET_SPEED),read(F.NAV_MAX_SPEED))
    order(F.NAV_PAUSE)
    step(500)
    let dv=read(F.NAV_SPEED)-v,turn=read(F.NAV_HEADING)-a
    assert.ok(dv>0&&read(F.NAV_SPEED)<read(F.NAV_TARGET_SPEED))
    assert.ok(turn>0&&read(F.NAV_YAW)>0)
    assert.ok(read(F.NAV_PATH_SPEED)>read(F.NAV_SPEED))
    profiles.push([read(F.NAV_LENGTH),read(F.NAV_MASS),read(F.NAV_MAX_SPEED),dv,turn])
    order(F.NAV_RUDDER,-1)
    step(20)
    assert.ok(read(F.NAV_YAW)>0)
    order(F.NAV_THROTTLE,-.3)
    assert.ok(read(F.NAV_TARGET_SPEED)<0&&read(F.NAV_SPEED)>0)
    order(F.NAV_COURSE,Math.PI*2)
    near(read(F.NAV_TARGET_HEADING),0)
    order(F.NAV_MANUAL)
    assert.equal(read(F.NAV_MODE),F.NAV_HELM)
    assert.equal(read(F.NAV_RUDDER_SET),0)
}
for(let j=0;j<5;++j){
    const value=h=>profiles[h][j]*(j<2 ? -1 : 1)
    assert.ok(value(F.SWIFT)>value(F.VESPER)&&value(F.VESPER)>value(F.ARGOS))
}

// A full starboard bank and a booster compete for the same pulse. The
// rejected boost cannot wear a component or invalidate the pending volley.
start(2)
order(F.NAV_TRACK,F.NAV_RIGHT)
order(F.NAV_PAUSE)
for(let t=0;t<100&&!read(F.NAV_IN_ARC,0,F.NAV_RIGHT);t++)step(100)
order(F.NAV_PAUSE,1)
order(F.NAV_FIRE,F.NAV_RIGHT)
order(F.NAV_BOOST,F.PW_SHIELD)
const left=charge()
assert.equal(power(F.PW_BOOST_REASON,0,F.PW_DRIVE),F.PW_PEAK)
denied(F.NAV_POWER+F.PW_PEAK,F.NAV_BOOST,F.PW_DRIVE)
near(charge(),left)
near(power(F.PW_CONDITION,0,F.PW_DRIVE),100)
assert.equal(read(F.NAV_PENDING,0,F.NAV_RIGHT),1)
order(F.NAV_PAUSE,0)
near(charge(),left-power(F.PW_SHOT_COST,0,F.NAV_RIGHT))

// Acquire and fire every bank, including the stern. Compare the rendered
// muzzle direction with the actual hull orientation at release.
const groups=[F.NAV_BOW,F.NAV_RIGHT,F.NAV_STERN,F.NAV_LEFT]
let impactCount=0,missCount=0
for(const g of groups){
    let confirmed=0
    for(let seed=1;seed<=12;seed++){
        start(seed,F.VESPER,F.SWIFT)
        order(F.NAV_TRACK,g)
        order(F.NAV_THROTTLE,0)
        order(F.NAV_PAUSE)
        const n=k=>read(k,0,g)
        for(let i=0;i<130&&Math.abs(n(F.NAV_OFFSET))>.12;i++)step(100)
        assert.equal(n(F.NAV_MODE),F.NAV_AIM)
        assert.equal(n(F.NAV_TRACK_GROUP),g)
        assert.equal(n(F.NAV_IN_ARC),1)
        assert.equal(n(F.NAV_IN_RANGE),1)
        assert.equal(n(F.NAV_REASON),F.NAV_OK)
        assert.ok(n(F.NAV_CHANCE)>0&&n(F.NAV_CHANCE)<=100)
        let shield=n(F.NAV_PROJECTION_SHIELD),hull=n(F.NAV_PROJECTION_HULL)
        assert.ok(shield>0&&hull===0)
        order(F.NAV_FIRE,g)
        const angle=n(F.NAV_HEADING)+g*Math.PI/2
        const reach=n(g%2?F.NAV_WIDTH:F.NAV_LENGTH)/2
        near(n(F.NAV_FROM_X),n(F.NAV_X)+Math.cos(angle)*reach)
        near(n(F.NAV_FROM_Z),n(F.NAV_Z)+Math.sin(angle)*reach)
        assert.equal(n(F.NAV_SHOTS),1)
        assert.equal(n(F.NAV_HITS),0)
        advance(1500)
        if(n(F.NAV_HITS)){
            ++impactCount
            ++confirmed
            assert.ok(groups.includes(n(F.NAV_HIT_SECTOR)))
            near(n(F.NAV_HIT_SHIELD),shield)
            near(n(F.NAV_HIT_HULL),hull)
            near(n(F.NAV_TO_X),n(F.NAV_HIT_X))
            near(n(F.NAV_TO_Z),n(F.NAV_HIT_Z))
            assert.ok(n(F.NAV_HIT_AGE)>=0&&n(F.NAV_HIT_AGE)<1.5)
            assert.ok(power(F.PW_FIELD,1,n(F.NAV_HIT_SECTOR))<power(F.PW_FIELD_MAX,1,n(F.NAV_HIT_SECTOR)))
        }else{
            ++missCount
            assert.equal(n(F.NAV_HIT_AGE),-1)
            assert.equal(n(F.NAV_HIT_SECTOR),-1)
        }
    }
    assert.ok(confirmed,'no impacts from bank '+g)
}
assert.ok(missCount>0)

// Drills are deterministic across frame partitions, with arbitrary
// preview calls and pauses inserted between identical orders.
function replay(frames,preview){
    start(315,F.VESPER,F.NAV_MANTLE)
    order(F.NAV_TRACK,F.NAV_RIGHT)
    order(F.NAV_FIRE,F.NAV_BOW)
    order(F.NAV_PAUSE)
    for(let i=0;i<18;i++){
        for(const ms of frames){
            if(preview)for(const g of groups){
                read(F.NAV_CHANCE,0,g)
                read(F.NAV_PROJECTION_HULL,0,g)
                read(F.NAV_PROJECTION_SHIELD,0,g)
            }
            step(ms)
        }
        if(preview){
            order(F.NAV_PAUSE,1)
            step(500)
            order(F.NAV_PAUSE)
        }
        if(!read(F.NAV_REASON,0,F.NAV_RIGHT))order(F.NAV_FIRE,F.NAV_RIGHT)
    }
    return snapshot()
}
assert.deepEqual(replay([1000],false),replay([7,13,311,215,454],true))

// Both a direct intercept and a deliberate disengagement work on every
// combination of hulls. Heavy ships can need silence to lose a fast tail.
const totals={pairs:0,board:0,escaped:0,cloaked:0,defeat:0,draw:0}
const clock=()=>read(F.NAV_SECONDS)
function finished(expected){
    assert.equal(read(F.NAV_RESULT),expected)
    const t=clock()
    assert.ok(t>0&&t<=read(F.NAV_LIMIT))
    assert.equal(u.navalStep(1000),0)
    denied(F.NAV_INACTIVE,F.NAV_FIRE)
    assert.equal(clock(),t)
}
for(let h=0;h<F.NAV_HULLS;++h)for(let k=0;k<F.NAV_HULLS;++k)for(let seed=0;seed<8;seed++){
    ++totals.pairs
    start(seed,h,k)
    assert.ok(read(F.NAV_BOARD_GAP)>0)
    order(F.NAV_BOARD)
    assert.equal(read(F.NAV_MODE),F.NAV_CLOSE)
    order(F.NAV_PAUSE)
    advance(30000)
    finished(F.NAV_BOARDED)
    assert.ok(read(F.NAV_BOARD_GAP)<=0&&read(F.NAV_BOARD_GAP)>-18)
    ++totals.board

    start(seed,h,k)
    order(F.NAV_ESCAPE)
    assert.equal(read(F.NAV_MODE),F.NAV_FLEE)
    order(F.NAV_PAUSE)
    advance(180000)
    if(read(F.NAV_RESULT)===F.NAV_ESCAPED){
        ++totals.escaped
        assert.ok(read(F.NAV_DISTANCE)>=read(F.NAV_ESCAPE_RANGE))
        near(read(F.NAV_ESCAPE_TIME),read(F.NAV_ESCAPE_NEED))
    }else assert.ok([F.NAV_DEFEAT,F.NAV_DRAW].includes(read(F.NAV_RESULT)))

    start(seed,h,k)
    const open=read(F.NAV_ESCAPE_RANGE)
    order(F.NAV_PRIORITY,F.PW_CLOAK)
    order(F.NAV_CLOAK,1)
    order(F.NAV_ESCAPE)
    assert.ok(read(F.NAV_ESCAPE_RANGE)<open)
    assert.equal(read(F.NAV_REASON,1),F.NAV_HIDDEN)
    order(F.NAV_PAUSE)
    advance(4000)
    finished(F.NAV_ESCAPED)
    for(const g of groups)assert.equal(read(F.NAV_SHOTS,1,g),0)
    ++totals.cloaked

    start(seed,h,k)
    order(F.NAV_PAUSE)
    advance(180000)
    assert.ok(groups.some(g=>read(F.NAV_SHOTS,1,g)>0))
    assert.ok(groups.some(g=>read(F.NAV_HITS,1,g)>0))
    if(read(F.NAV_RESULT)===F.NAV_DEFEAT){
        finished(F.NAV_DEFEAT)
        near(power(F.PW_HULL),0)
        ++totals.defeat
    }else{
        finished(F.NAV_DRAW)
        near(clock(),read(F.NAV_LIMIT))
        ++totals.draw
    }
}
assert.ok(totals.escaped>totals.pairs*.8&&totals.defeat>totals.pairs*.8)
assert.ok(totals.draw>0)

// A win through normal orders. No special health or damage hooks.
start(4,F.VESPER,F.SWIFT)
order(F.NAV_TRACK,F.NAV_RIGHT)
order(F.NAV_PAUSE)
while(read(F.NAV_RESULT)===F.NAV_LIVE){
    for(const g of groups)if(read(F.NAV_REASON,0,g)===F.NAV_OK)order(F.NAV_FIRE,g)
    const a=read(F.NAV_RELATIVE)
    order(F.NAV_FOCUS,Math.sin(a),Math.cos(a))
    step(200)
}
finished(F.NAV_VICTORY)
assert.ok(read(F.NAV_HITS,0,F.NAV_RIGHT)>0)
near(power(F.PW_HULL,1),0)
assert.ok(power(F.PW_HULL)>0)
assert.deepEqual(saved(),campaign)
console.log('Naval Wasm OK',totals,{impactCount,missCount,winSeconds:clock()})
