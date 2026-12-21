// Public Wasm API. Optional argument is a previous galaxy game.wasm.
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
const F=Function(file('dist/abi.js')+';return F')()
const load=path=>new WebAssembly.Instance(new WebAssembly.Module(file(path))).exports
const current=load('dist/game.wasm')
let g=current,loads=0,purchases=0,incompatible=0
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const rig=(i,k)=>g.readGame(F.RIG,i,k),p=(i,k)=>rig(i,F.RIG_POWER+k)
const hull=k=>g.readGame(F.HULL,-1,k),yard=(i,k)=>g.readGame(F.YARD,i,k)
const cmd=(...args)=>assert.equal(g.act(...args),1,'order '+args)
const naval=(c,a=0,b=0)=>assert.equal(g.navalOrder(c,a,b),1,'naval '+[c,a,b])
const n=k=>g.readNaval(0,0,k)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function restore(bytes=save()){
  g=current
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  assert.ok(save().equals(bytes),'restore changed campaign bytes')
  ++loads
}
function reject(change){
  const before=save(),bytes=Buffer.from(before)
  change(bytes)
  let sum=2166136261
  for(const x of bytes.subarray(0,-4))sum=Math.imul(sum^x,16777619)>>>0
  bytes.writeUInt32LE(sum,bytes.length-4)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),0)
  assert.ok(before.equals(save()))
}
function fly(){
  for(let i=0;i<80&&ship(F.UNDERWAY)&&g.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;i++){
    if(ship(F.PAUSED))cmd(F.PAUSE_FLIGHT)
    cmd(F.ADVANCE,3600)
  }
}
function home(){
  cmd(F.SELECT,0)
  fly()
  cmd(F.PORT,1)
}
function start(seed=6,origin=F.START_FOUNDERS){
  assert.ok(g.startCampaign(seed,origin))
  home()
}
const code=(slot,choice)=>slot+F.PW_SLOTS*choice
const order=id=>[F.RIG_ORDER,id,rig(id,F.RIG_PRICE),rig(id,F.RIG_TOKEN)]
function denied(...args){
  const before=save()
  assert.equal(g.act(...args),0,'rejection '+args)
  assert.ok(save().equals(before),'refusal mutated campaign')
}
function buy(slot,choice){
  const id=code(slot,choice),quote=order(id),price=quote[2]
  const balance=rig(id,F.RIG_BALANCE),credit=rig(id,F.RIG_CREDIT),debt=rig(id,F.RIG_DEBT)
  const spent=read(F.OUTLAY),sold=read(F.SALES),ticks=read(F.WORLD_TICKS)
  assert.equal(rig(id,F.RIG_BLOCK),F.RIG_READY,'offer '+id)
  assert.equal(balance,read(F.CREDITS)+credit-price-debt)
  const stats=i=>[F.PW_MODEL,F.PW_CLASS,F.PW_CONDITION,F.PW_LIMIT,F.PW_PRICE,F.PW_REPAIR,
    F.PW_RESPONSE,F.PW_GENERATION,F.PW_SHOT_COST,F.PW_DAMAGE_SHIELD,F.PW_DAMAGE_HULL].map(k=>p(i,k))
  const expected=stats(id)
  denied(F.RIG_ORDER,id,price+1,quote[3])
  denied(F.RIG_ORDER,id,price,quote[3]^1)
  cmd(...quote)
  assert.deepEqual(stats(slot),expected)
  assert.equal(read(F.CREDITS),balance)
  assert.equal(read(F.SALES),sold+credit)
  assert.equal(read(F.OUTLAY),spent+price)
  assert.equal(read(F.WORLD_TICKS),ticks)
  denied(...quote)
  ++purchases
}
function stock(){
  const kind=hull(F.HULL_ID)
  for(let i=0;i<F.PW_SLOTS;i++){
    assert.equal(p(i,F.PW_CONDITION),100)
    assert.equal(4*p(i,F.PW_MODEL)+p(i,F.PW_CLASS),yard(kind,F.YARD_STOCK+i))
  }
}
function enter(signed=true){
  const job=k=>g.readGame(F.JOB,F.JOB_HUNT,k)
  const course=[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000))
  if(signed)cmd(F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID))
  cmd(F.PORT)
  cmd(F.COURSE,...course)
  fly()
  assert.equal(g.act(F.OPEN_NAVAL),0)
  assert.equal(hull(F.HULL_DEFENDING),1)
  assert.equal(n(F.NAV_RESULT),F.NAV_LIVE)
  for(let i=0;i<F.PW_SLOTS;i++){
    for(const k of [F.PW_MODEL,F.PW_CLASS,F.PW_CONDITION,F.PW_LIMIT,F.PW_RESPONSE,F.PW_GENERATION])
      assert.equal(g.readPower(0,i,k),p(i,k))
    if(i>=F.PW_GUN_BOW&&i<=F.PW_GUN_LEFT)for(const k of [F.PW_SHOT_COST,F.PW_DAMAGE_SHIELD,F.PW_DAMAGE_HULL])
      assert.equal(g.readPower(0,i-F.PW_GUN_BOW,k),p(i,k))
  }
  denied(...order(code(F.PW_GUN_LEFT,F.RIG_SWAP)))
}
function escape(){
  naval(F.NAV_PRIORITY,F.PW_CLOAK)
  naval(F.NAV_ESCAPE)
  naval(F.NAV_CLOAK,1)
  naval(F.NAV_PAUSE)
  for(let i=0;i<300&&n(F.NAV_RESULT)===F.NAV_LIVE;i++)assert.ok(g.navalStep(1000))
  assert.equal(n(F.NAV_RESULT),F.NAV_ESCAPED)
  cmd(F.END_NAVAL,F.NAV_ESCAPED)
  restore()
  home()
}
for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  start(6,origin)
  stock()
  const pristine=save()
  for(let i=0;i<F.PW_SLOTS;++i)for(let choice=F.RIG_CURRENT;choice<F.RIG_CHOICES;++choice){
    restore(pristine)
    cmd(F.PORT,1)
    const id=code(i,choice),block=rig(id,F.RIG_BLOCK)
    const gun=i>=F.PW_GUN_BOW&&i<=F.PW_GUN_LEFT,small=i===F.PW_GUN_BOW||i===F.PW_GUN_STERN
    const oversize=choice===F.RIG_III||choice===F.RIG_ENERGY_III
    const wrong=choice===F.RIG_REMOVE?i!==F.PW_CLOAK:!gun&&(choice===F.RIG_SWAP||choice>=F.RIG_ENERGY_I)
    const bad=wrong||oversize&&(small||hull(F.HULL_ID)===F.SWIFT)
    assert.equal(block===F.RIG_INCOMPATIBLE,bad)
    if(bad)++incompatible
    if(block!==F.RIG_READY){
      assert.ok([F.RIG_INCOMPATIBLE,F.RIG_SAME,F.RIG_FUNDS].includes(block))
      denied(...order(id))
      continue
    }
    buy(i,choice)
    restore()
    if(origin===F.START_FOUNDERS){
      cmd(F.PORT,1)
      enter()
      restore()
    }
  }
}
start()
for(const bad of [-1,code(0,F.RIG_CHOICES),0x7fffffff,-2147483648])denied(F.RIG_ORDER,bad,0,0)
const swap=code(F.PW_GUN_BOW,F.RIG_SWAP),ticket=order(swap)
cmd(F.PORT)
assert.equal(rig(swap,F.RIG_BLOCK),F.RIG_PORT)
denied(...ticket)
cmd(F.PORT,1)
buy(F.PW_GUN_RIGHT,F.RIG_SWAP)
denied(...ticket)
assert.equal(p(F.PW_GUN_LEFT,F.PW_MODEL),F.PW_KB2)
assert.equal(p(F.PW_GUN_RIGHT,F.PW_MODEL),F.PW_BK1)
restore()
// Recompute the file checksum too. Wrong socket, foreign make, free
// upgrade, bad state and fictitious expenditure must all be rejected.
assert.equal(save()[4],67)
for(const [slot,word] of [[F.PW_DRIVE,F.PW_GP1+32+6400000],[F.PW_GUN_BOW,F.PW_BK1+48+6400000],
    [F.PW_GUN_LEFT,F.PW_IRT_ENERGY+32+6400000],[F.PW_REACTOR,F.PW_ER1+48+6400000],
    [F.PW_MANEUVER,F.PW_FD1+32+6400000],[F.PW_MANEUVER,F.PW_FM2+48+6400000],
    [F.PW_DRIVE,F.PW_FD1+32+6400064]])reject(data=>data.writeUInt32LE(word,data.length-4*(F.PW_SLOTS+1-slot)))
reject(data=>data.writeUInt32LE(999,data.length-4*(F.PW_SLOTS+6)))

// A non-stock group changes the purchase offer. The old kit leaves
// with its own hull and the new one starts with its actual factory set.
start()
buy(F.PW_GUN_BOW,F.RIG_ENERGY_I)
assert.equal(rig(-1,F.RIG_SPENT),147)
assert.equal(rig(-1,F.RIG_EARNED),64)
assert.equal(rig(-1,F.RIG_ADJUSTMENT),-5)
const credit=yard(F.SWIFT,F.YARD_CREDIT),balance=yard(F.SWIFT,F.YARD_BALANCE)
assert.equal(credit,1295)
cmd(F.BUY_HULL,F.SWIFT,yard(-1,F.YARD_SERIAL))
assert.equal(read(F.CREDITS),balance)
assert.equal(yard(-1,F.YARD_EARNED),credit)
stock()
restore()
stock()

// At identical helm orders, the installed drive changes acceleration
// and actual movement. The response and power used by the ship agree.
function speed(upgrade){
  start()
  if(upgrade)buy(F.PW_DRIVE,F.RIG_III)
  enter()
  naval(F.NAV_PRIORITY,F.PW_DRIVE)
  naval(F.NAV_THROTTLE,1)
  naval(F.NAV_PAUSE)
  assert.ok(g.navalStep(500))
  const velocity=n(F.NAV_SPEED)
  assert.equal(g.readPower(0,0,F.PW_RESPONSE),upgrade?1.18:1)
  if(upgrade){
    naval(F.NAV_BOOST,F.PW_DRIVE)
    assert.ok(g.navalStep(100))
    assert.ok(g.readPower(0,0,F.PW_RESPONSE)>1.35)
    restore()
  }
  return velocity
}
const base=speed(false),fast=speed(true)
assert.ok(fast>base)

// Boost wears the exact purchased group. Swapping the
// worn pair must transfer damage and its quote. Only one repair is paid.
start()
buy(F.PW_GUN_LEFT,F.RIG_ENERGY_III)
assert.equal(p(F.PW_GUN_LEFT,F.PW_SHOT_COST),29.5)
assert.equal(rig(code(F.PW_CAPACITOR,F.RIG_I),F.RIG_GUN_WARNINGS),1<<F.NAV_LEFT)
enter()
naval(F.NAV_BOOST,F.PW_GUN_LEFT)
const worn=g.readPower(0,F.PW_GUN_LEFT,F.PW_CONDITION)
escape()
assert.equal(p(F.PW_GUN_LEFT,F.PW_CONDITION),worn)
const bill=rig(-1,F.RIG_BILL),fee=p(F.PW_GUN_LEFT,F.PW_REPAIR)
assert.equal(fee,11)
assert.equal(hull(F.HULL_BILL),bill)
buy(F.PW_GUN_LEFT,F.RIG_SWAP)
assert.equal(p(F.PW_GUN_RIGHT,F.PW_CONDITION),worn)
assert.equal(p(F.PW_GUN_RIGHT,F.PW_REPAIR),fee)
assert.equal(rig(-1,F.RIG_BILL),bill)
const before=yard(F.SWIFT,F.YARD_CREDIT)
buy(F.PW_GUN_RIGHT,F.RIG_REPAIR)
assert.equal(yard(F.SWIFT,F.YARD_CREDIT),before+fee)
assert.equal(rig(-1,F.RIG_BILL),bill-fee)
assert.equal(rig(-1,F.RIG_PAID),fee)
assert.equal(p(F.PW_GUN_RIGHT,F.PW_CONDITION),100)
restore()

// No advance on this trip. Even in port we cannot charge a repair
// to the crew's account or spend credits that are not in the ledger.
start(2)
cmd(F.PORT)
// The local sortie is shorter. Wait two ordinary paydays in orbit
// to restore this test's original tight balance on return.
for(let day=0;day<2;day++){
  cmd(F.CAMP)
  for(let n=0;n<10&&read(F.CAMP_TICKS);n++){
    if(ship(F.PAUSED))cmd(F.PAUSE_FLIGHT)
    cmd(F.ADVANCE,3600)
  }
  assert.equal(read(F.CAMP_TICKS),0)
}
cmd(F.PORT,1)
buy(F.PW_REACTOR,F.RIG_III)
buy(F.PW_BATTERY,F.RIG_I)
enter(false)
naval(F.NAV_BOOST,F.PW_REACTOR)
escape()
const repair=code(F.PW_REACTOR,F.RIG_REPAIR)
assert.equal(rig(repair,F.RIG_PRICE),17)
assert.equal(rig(repair,F.RIG_BLOCK),F.RIG_FUNDS)
assert.ok(rig(repair,F.RIG_BALANCE)<0)
denied(...order(repair))
restore()

if(process.argv[2]){
  const old=load(process.argv[2])
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    g=old
    start(6,origin)
    if(origin===F.START_FOUNDERS)cmd(F.BUY_HULL,F.SWIFT,0)
    const kind=hull(F.HULL_ID)
    restore()
    assert.equal(hull(F.HULL_ID),kind)
    stock()
    cmd(F.PORT,1)
    buy(F.PW_GUN_BOW,F.RIG_SWAP)
    restore()
  }
}
console.log('Yard Wasm', {purchases,incompatible,loads,base,fast,oldCampaigns:process.argv[2]?3:0})
