// Browser Wasm only. Verify each reachable hex against an independent
// four-step enumeration, including the AP and fatigue of both halves of
// each passage. The last two scenarios start from unmodified drills.
import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(file('dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file('dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k),active=()=>read(F.ACTIVE),unit=(i,k)=>g.readGame(F.UNIT,i,k),cell=i=>unit(i,F.CELL)
const tile=(i,k)=>g.readGame(F.TILE,i,k),occ=i=>tile(i,F.OCCUPANT),log=k=>g.readGame(F.LOG,0,k),action=k=>g.readGame(F.ACTION,0,k)
const info=k=>g.routeInfo(0,k),cells=()=>Array.from({length:info(F.PATH_STEPS)+1},(_,i)=>g.routeInfo(i,F.PATH_CELL))
function restore(bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length))
}
function setup(seed,positions,ap=9,spent=0){
  g.start(seed,F.TACTICAL)
  const bytes=save()
  for (const [id,to] of Object.entries(positions))bytes.writeInt32LE(to,1056+4*id)
  if(0 in positions)for(const i of [20,36])bytes.writeInt32LE(positions[0],i)
  bytes.writeUInt32LE(ap,1136)
  bytes.writeUInt32LE(spent,1140)
  return place(bytes)
}
function place(bytes){
  const h=bytes.subarray(0,-4).reduce((h,n)=>Math.imul(h^n,16777619)>>>0,2166136261)
  bytes.writeUInt32LE(h,bytes.length-4)
  restore(bytes)
  return bytes
}
const act=(...args)=>assert.equal(g.act(...args),1,args.join(','))
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
function reload(){
  const s=save()
  restore(s)
  assert.deepEqual(save(),s)
  const occupied=new Set()
  for(let i=0;i<18;i++)if(cell(i)>=0){
    assert.ok(!occupied.has(cell(i)))
    assert.equal(occ(cell(i)),i)
    occupied.add(cell(i))
  }
}
function blocked(to){
  const before=save()
  assert.equal(g.previewPath(active(),to),0)
  assert.equal(g.act(F.MOVE,active(),to),0)
  assert.deepEqual(save(),before)
}
function cost(from,to){
  const terrain=tile(to,F.TERRAIN),grade=+(tile(from,F.LEVEL)!==tile(to,F.LEVEL))
  return [[2,3,4][terrain]+grade,[4,6,14][terrain]+4*grade]
}
let probes=0,walks=0,passes=0
g.start(42,F.TACTICAL)
for(let actor=0;actor<12;actor++){
  assert.equal(active(),actor)
  const start=cell(actor),before=save(),best=new Map()
  function search(from,ap,fatigue,via){
    for(let d=0;d<6;d++){
      const to=g.neighbor(from,d)
      if(to<0||to===start||!g.contact(from,to)||tile(to,F.COVER)!==F.OPEN)continue
      const id=occ(to)
      if(id>=12||via&&id>=0)continue
      const [price,strain]=cost(from,to),a=ap+price,f=fatigue+strain
      if(a>unit(actor,F.AP)||f>unit(actor,F.MAX_FATIGUE)-unit(actor,F.FATIGUE))continue
      if(id<0&&a<(best.get(to)??Infinity))best.set(to,a)
      search(to,a,f,id>=0)
    }
  }
  search(start,0,0,false)
  for(let to=0;to<read(F.TILES);to++){
    probes++
    g.prepareZone(actor,F.MOVE)
    const ready=g.previewPath(actor,to)
    assert.equal(ready,+best.has(to))
    if(tile(to,F.VISIBLE))assert.equal(tile(to,F.ACTION_ZONE),ready)
    const path=cells()
    let ap=0,fatigue=0
    for(let i=1;i<path.length;i++){
      const to=path[i],from=path[i-1]
      assert.equal(g.contact(from,to),1)
      assert.equal(tile(to,F.COVER),F.OPEN)
      if(occ(to)>=0){
        assert.ok(occ(to)<12&&i<path.length-1)
        assert.equal(occ(path[i+1]),-1)
      }
      const [price,strain]=cost(from,to)
      assert.equal(g.routeInfo(i,F.PATH_AP),price)
      assert.equal(g.routeInfo(i,F.PATH_FATIGUE),strain)
      ap+=price;fatigue+=strain
    }
    assert.equal(ap,info(F.PATH_AP))
    assert.equal(fatigue,info(F.PATH_FATIGUE))
    assert.deepEqual(save(),before)
    if(!ready){blocked(to);continue}
    const via=path.slice(1).filter(id=>occ(id)>=0).map(id=>[id,occ(id)])
    assert.equal(ap,best.get(to))
    assert.equal(info(F.PATH_LEFT),9-ap)
    assert.equal(info(F.PATH_THREATS),0)
    act(F.MOVE,actor,to)
    assert.equal(cell(actor),to)
    assert.equal(occ(start),-1)
    assert.equal(unit(actor,F.AP),9-ap)
    assert.equal(unit(actor,F.FATIGUE),fatigue)
    for(const [id,who] of via)assert.equal(occ(id),who)
    walks++;passes+=via.length
    reload()
    restore(before)
  }
  step()
  while(read(F.AUTOMATIC))step()
}
assert.ok(passes>0)
console.log({probes,walks,passes})

// Synthetic positions within the training save's legal bounds. Keep
// its real terrain, gear, squad, queue, RNG, checksum and restore checks.
const line={0:39,1:40,2:54,3:42}
setup(42,line)
blocked(40);blocked(42)
assert.ok(g.previewPath(0,43))
assert.deepEqual(cells(),[39,40,41,42,43])
assert.equal(info(F.PATH_AP),9)
assert.equal(info(F.PATH_FATIGUE),18)
act(F.MOVE,0,43)
assert.deepEqual([cell(0),cell(1),cell(3)],[43,40,42])
assert.equal(unit(0,F.AP),0)
reload()
setup(42,line,8)
blocked(43)
setup(42,line,9,43)
blocked(43)
setup(42,{...line,2:41})
blocked(43)
assert.equal(info(F.PATH_ALLY_BLOCK),1)
assert.equal(info(F.PATH_AP),10)
assert.deepEqual(cells(),[39,40,54,55,56,43])

// All exits except 40 are blocked by enemies or the map boundary.
// A second ally at 41 blocks the entire corridor. Freeing it allows
// the turn to continue, but only with the full price of both steps.
const gate={0:39,1:55,6:0,7:1,12:26,13:52,14:53,15:27,16:54,17:28}
setup(42,gate)
blocked(43)
assert.equal(info(F.PATH_STEPS),0)
assert.equal(info(F.PATH_ALLY_BLOCK),1)
setup(42,{...gate,2:56},4)
assert.equal(read(F.REMAINING_COMMAND),F.MOVE)
assert.ok(g.previewPath(0,41))
assert.deepEqual(cells(),[39,40,41])
setup(42,{...gate,2:56},3)
blocked(41)
assert.notEqual(read(F.REMAINING_COMMAND),F.MOVE)
setup(42,{...gate,2:56,3:0,6:3,17:40})
blocked(43)
assert.equal(info(F.PATH_ALLY_BLOCK),0)
assert.ok(!cells().includes(40))

// The enemy controls 42, not the last free hex 41. A miss can
// complete the crossing, a hit leaves us on 41. It is always the
// moving unit, never the friendly guard, that takes the reaction.
for(const seed of [1,2]){
  const first=setup(seed,{...line,12:30})
  let expected
  for(let n=0;n<2;n++){
    restore(first)
    const ally=[F.HP,F.FATIGUE,F.BODY_ARMOR,F.HEAD_ARMOR].map(k=>unit(3,k))
    assert.ok(g.previewPath(0,43))
    assert.equal(info(F.PATH_REACTOR),12)
    assert.equal(g.routeInfo(4,F.PATH_THREATS),1)
    assert.equal(g.reactionRisk(),80)
    act(F.MOVE,0,43)
    assert.equal(action(F.EVENT),F.REACTED)
    assert.equal(action(F.TARGET),42)
    assert.equal(action(F.VICTIM),0)
    assert.equal(action(F.HIT),seed-1)
    assert.equal(cell(0),seed===1?43:41)
    assert.equal(log(F.EVENT),seed===1?F.MOVED:F.INTERRUPTED)
    assert.equal(log(F.TARGET),cell(0))
    assert.equal(log(F.VALUE),9)
    assert.equal(log(F.EXTRA),18)
    assert.equal(unit(0,F.FATIGUE),18+(seed===1?2:5))
    assert.deepEqual([F.HP,F.FATIGUE,F.BODY_ARMOR,F.HEAD_ARMOR].map(k=>unit(3,k)),ally)
    assert.equal(occ(42),3)
    const steps=seed===1?4:2
    const time=g.actionDuration(steps,39,40,41,42)
    assert.ok(time>4&&time<4.1)
    assert.ok(g.draw(612,672,0,0,32,0,0,-1,0,0,0,2.4,steps,39,40,41,42)>0)
    reload()
    if(n===0)expected=save()
    else assert.deepEqual(save(),expected)
  }
}
// A miss on leaving 41 expends the fatigue needed to leave 42.
setup(3,{...line,12:29},9,42)
assert.ok(g.previewPath(0,43))
assert.equal(info(F.PATH_THREATS),2)
assert.equal(g.reactionRisk(),80)
act(F.MOVE,0,43)
assert.equal(action(F.HIT),0)
assert.equal(action(F.TARGET),41)
assert.equal(log(F.EVENT),F.INTERRUPTED)
assert.deepEqual([cell(0),occ(42),occ(43),log(F.VALUE),log(F.EXTRA),unit(0,F.FATIGUE)],[41,3,-1,7,14,58])
reload()

g.start(1,F.TACTICAL)
for(let i=0;i<7;i++)step()
assert.equal(active(),13)
assert.equal(read(F.AUTO_DESTINATION),21)
assert.ok(g.previewPath(13,21))
assert.deepEqual(cells(),[49,36,35,21])
assert.equal(occ(36),15)
step()
assert.equal(log(F.EVENT),F.MOVED)
assert.equal(occ(36),15)
assert.equal(cell(13),21)
assert.equal(unit(13,F.AP),1)
reload()

g.start(75,F.TACTICAL)
for(let i=0;i<177;i++)step()
assert.equal(active(),11)
assert.ok(g.previewPath(11,67))
assert.deepEqual(cells(),[14,28,40,54,67])
assert.equal(occ(40),3)
assert.equal(g.reactionRisk(),99.2)
act(F.MOVE,11,67)
assert.equal(action(F.VICTIM),11)
assert.equal(action(F.TARGET),40)
assert.equal(log(F.TARGET),28)
assert.equal(log(F.VALUE),6)
assert.equal(log(F.EXTRA),12)
assert.equal(occ(28),-1)
assert.equal(cell(11),-1)
assert.equal(unit(11,F.HP),0)
assert.equal(occ(40),3)
assert.equal(cell(3),40)
reload()
// Apply an actual pulse stun to guard 0. Put the next moving ally
// adjacent in the training fixture, then cross the scorched passage.
assert.ok(g.startFormation(42,F.SURFACE,0))
assert.ok(g.restartBattle(236,F.SURFACE,0))
act(F.MOVE,active(),670)
for(let i=0;i<24&&active()!==9;i++)step()
assert.ok(g.previewAttack(active(),631))
act(F.ATTACK_SKILL,active(),631,g.actionInfo(F.ACTION_TYPE))
assert.equal(unit(0,F.STUN_TURNS),1)
const stunned=save()
stunned.writeInt32LE(710,1056+4*5)
place(stunned)
for(let i=0;i<4;i++)step()
assert.equal(active(),5)
assert.ok(g.previewPath(5,631))
assert.deepEqual(cells(),[710,670,631])
assert.equal(info(F.PATH_AP),8)
assert.equal(info(F.PATH_FATIGUE),28)
act(F.MOVE,5,631)
assert.equal(occ(670),0)
assert.equal(unit(0,F.STUN_TURNS),1)
assert.equal(occ(631),5)
assert.equal(unit(5,F.AP),1)
reload()
console.log('Passes, blocked allies, enemy, detour, interrupted costs, fatigue, AI, death, stunned ally, replay and restore OK')
