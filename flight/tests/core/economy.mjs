import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const tape=readFileSync('build/economy.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let checks=0
function verify(index,expected){
  const before=save(),held=read(F.PORT_OPEN)
  if(expected!==undefined)assert.equal(before.reduce(hash,2166136261),expected,'C++ checksum at '+index)
  g.start(73,F.ORBIT)
  assert.equal(g.restore(before.length),1,'restore at '+index)
  assert.ok(save().equals(before))
  if(held)assert.ok(g.act(F.PORT,1,0,0))
  ++checks
}
g.start(42,F.GALAXY)
for(const [step,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  assert.equal(cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command at '+step)
  verify(step,code)
}
assert.equal(read(F.ROSTER_COUNT),20)
assert.equal(read(F.CREW_COUNT),12)
console.log('11B Wasm: '+checks+' snapshots match C++ with identical balances, identities, gear and reserve')
if(process.argv.includes('--stress')){
  let repaired=0,fights=0,dockings=0,swaps=0
  const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+cmd+' at '+checks)
  const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    for(let i=0;i<6&&read(F.ROSTER_COUNT);i++){
      if(pending()){
        send(F.INTERCEPT);verify(seed)
        assert.ok(g.voyageAuto());verify(seed)
        send(F.RETURN_CREW);verify(seed);fights++
        if(!read(F.ROSTER_COUNT))break
      }
      send(F.SELECT,(i*5+seed)%9)
      for(let j=0;j<20&&read(F.ROSTER_COUNT);j++){
        if(pending()){
          send(F.INTERCEPT);verify(seed)
          assert.ok(g.voyageAuto());verify(seed)
          send(F.RETURN_CREW);verify(seed);fights++
        }else if(read(F.DOCKED)>=0)break
        else if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
        else send(F.ADVANCE,250)
      }
      if(!read(F.ROSTER_COUNT))break
      send(F.PORT,1);dockings++
      g.act(F.HIRE,i,0,0)
      for(let kind=0;kind<=F.CASING;kind++)g.act(F.BUY_CARGO,kind+F.SUPPLY_COUNT,0,0)
      for(let j=0;j<read(F.CARGO_COUNT);j++){
        const slot=(seed+j)%read(F.ROSTER_COUNT)
        const serial=g.readGame(F.CARGO,j,F.SERIAL),kind=g.readGame(F.CARGO,j,F.KIND)
        const main=g.readGame(F.CATALOG,kind,F.GEAR_SLOT)
        const target=main===F.MODULE||main===F.BATTERY?main+j%2:main
        const load=g.fitInfo(F.CARGO,j,slot,target,F.LOAD_AFTER)
        send(F.FIT_CARGO,slot,target,serial);swaps++
        assert.equal(g.readGame(F.PERSON,slot,F.LOAD),load)
      }
      for(let j=read(F.CARGO_COUNT)-1;j>=0;j--){
        const serial=g.readGame(F.CARGO,j,F.SERIAL)
        if(j%2||!g.act(F.REPAIR_CARGO,serial,0,0))send(F.SELL_CARGO,j,serial)
        else repaired++
      }
      verify(seed)
      send(F.PORT);send(F.CAMP);send(F.ADVANCE,340);verify(seed)
    }
  }
  console.log('11B stress: 64 worlds, '+checks+' restores, '+fights+' fights, '+dockings+' ports, '+swaps+' swaps, '+repaired+' repairs')

  // Every subset of the six slots, twice per crew. Pre-existing cargo
  // must survive both deaths and rewards, including a completely empty kit.
  const prior=checks
  let deaths=0,drops=0
  for(let mask=0;mask<1<<F.SLOT_COUNT;mask++){
    g.start(42,F.GALAXY)
    const stored=new Set()
    for(const member of [0,2])for(let s=0;s<F.SLOT_COUNT;s++){
      if(!(mask&1<<s))continue
      const serial=g.personItem(member,s,F.SERIAL)
      send(F.STOW_ITEM,member,s,serial)
      stored.add(serial)
      verify(mask)
    }
    send(F.SELECT,0);send(F.ADVANCE,250);send(F.PORT,1)
    send(F.JOB_ORDER,F.JOB_ACCEPT,1)
    send(F.HIRE,0);send(F.HIRE,1);send(F.PORT)
    const goal=k=>Math.round(g.readGame(F.JOB,-1,k)*1000)
    send(F.COURSE,goal(F.JOB_X),goal(F.JOB_Z))
    send(F.ADVANCE,3600);send(F.PAUSE_FLIGHT);send(F.ADVANCE,3600);verify(mask)
    send(F.INTERCEPT);verify(mask)
    assert.ok(g.voyageAuto());verify(mask)
    send(F.RETURN_CREW);verify(mask)
    deaths+=5-read(F.ROSTER_COUNT)
    drops+=read(F.CARGO_COUNT)-stored.size
    const cargo=Array.from({length:read(F.CARGO_COUNT)},(_,i)=>g.readGame(F.CARGO,i,F.SERIAL))
    assert.ok(cargo.every(id=>id>=0))
    for(const id of stored)assert.ok(cargo.includes(id))
  }
  console.log('15B: all empty-slot combinations, '+(checks-prior)+' restores, '+deaths+' deaths, '+drops+' items recovered')
}

// Cross an asteroid belt. Sample terrain before the movement tick, preserving
// every fractional unit through a stop, restore, and eventual interception.
g.start(11,F.GALAXY)
const ship=k=>g.readGame(F.SHIP,0,k)
let demand=0,doubleTicks=0
assert.ok(g.act(F.COURSE,-30595,46139,0))
for(let n=0;n<3150;n++){
  if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0)break
  if(ship(F.PAUSED))assert.ok(g.act(F.PAUSE_FLIGHT,0,0,0))
  const mult=g.probe(ship(F.SHIP_X),ship(F.SHIP_Z),F.FOOD_MULT)
  assert.equal(read(F.FOOD_RATE),mult*6)
  if(mult===2&&++doubleTicks===140)verify('belt')
  assert.ok(g.act(F.ADVANCE,1,0,0))
  demand+=6*mult
  assert.equal(read(F.PROVISIONS),50-Math.floor(demand/6300))
}
assert.equal(doubleTicks,781)
console.log('11B supplies: '+doubleTicks+' ticks at twice normal consumption, no drift after reload')
