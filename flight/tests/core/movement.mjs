import assert from 'node:assert/strict'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'

const F=runInNewContext(file('build/test-abi.js','utf8')+'\nF')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv[2]))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
function restore(bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restore(bytes.length),1)
}
const unit=(id,key)=>g.readGame(F.UNIT,id,key)
const tile=(id,key)=>g.readGame(F.TILE,id,key)
const log=key=>g.readGame(F.LOG,0,key)
const read=key=>g.readGame(F.GAME,0,key)
const active=()=>read(F.ACTIVE)
const info=key=>g.routeInfo(0,key)

g.start(42,F.ORBIT)
assert.equal(g.previewPath(0,55),0)
assert.equal(info(F.PATH_STEPS),-1)
g.start(42,F.TACTICAL)
const before=save()
for(const [actor,dest,c=0] of [[-1,55],[1,55],[12,55],[0,54],[0,57],[0,-1],[0,117],[0,55,1]]){
  if(!c)assert.equal(g.previewPath(actor,dest),0)
  assert.equal(g.act(F.MOVE,actor,dest,c),0)
  assert.deepEqual(save(),before)
}
assert.equal(g.previewPath(0,44),1)
assert.equal(g.routeInfo(-1,F.PATH_CELL),-1)
assert.equal(g.routeInfo(5,F.PATH_AP),-1)
assert.equal(g.routeInfo(1,99),-1)
assert.deepEqual(save(),before)

// Cover every destination for every active crew member on the initial board.
// Independently sum the actual heights and terrain prices along the route.
let moves=0,probes=0
for(let actor=0;actor<12;actor++){
  assert.equal(active(),actor)
  const origin=unit(actor,F.CELL),initial=save()
  for(let dest=0;dest<read(F.TILES);dest++){
    probes++
    const valid=g.previewPath(actor,dest)
    const n=info(F.PATH_STEPS)
    let cell=origin,ap=0,fatigue=0
    if(n>0)assert.equal(info(F.PATH_CELL),cell)
    for(let i=1;i<=n;i++){
      const to=g.routeInfo(i,F.PATH_CELL)
      assert.equal(g.contact(cell,to),1)
      const via=tile(to,F.OCCUPANT)
      if(via>=0){
        assert.ok(via<12&&via!==actor&&i<n)
        assert.equal(tile(g.routeInfo(i+1,F.PATH_CELL),F.OCCUPANT),-1)
      }
      assert.equal(tile(to,F.COVER),F.OPEN)
      const terrain=tile(to,F.TERRAIN)
      const change=+(tile(to,F.LEVEL)!==tile(cell,F.LEVEL))
      const stepAP=[2,3,4][terrain]+change
      const stepFatigue=[4,6,14][terrain]+4*change
      assert.equal(g.routeInfo(i,F.PATH_AP),stepAP)
      assert.equal(g.routeInfo(i,F.PATH_FATIGUE),stepFatigue)
      ap+=stepAP
      fatigue+=stepFatigue
      cell=to
    }
    assert.equal(info(F.PATH_AP),ap)
    assert.equal(info(F.PATH_FATIGUE),fatigue)
    assert.equal(valid,+(n>0&&ap<=9&&fatigue<=unit(actor,F.MAX_FATIGUE)))
    assert.deepEqual(save(),initial)
    if(!valid){
      assert.equal(g.act(F.MOVE,actor,dest,0),0)
      assert.deepEqual(save(),initial)
      continue
    }
    assert.equal(cell,dest)
    assert.equal(info(F.PATH_THREATS),0)
    // A cached preview of a different (invalid) destination must never
    // be used to charge or execute this one.
    assert.equal(g.previewPath(actor,origin),0)
    assert.equal(g.act(F.MOVE,actor,dest,0),1)
    assert.equal(unit(actor,F.CELL),dest)
    assert.equal(tile(origin,F.OCCUPANT),-1)
    assert.equal(tile(dest,F.OCCUPANT),actor)
    assert.equal(unit(actor,F.AP),9-ap)
    assert.equal(unit(actor,F.FATIGUE),fatigue)
    assert.equal(log(F.EVENT),F.MOVED)
    assert.equal(log(F.VALUE),ap)
    assert.equal(log(F.EXTRA),fatigue)
    assert.equal(log(F.ACTOR),actor)
    assert.equal(log(F.TARGET),dest)
    const after=save()
    restore(after)
    assert.deepEqual(save(),after)
    restore(initial)
    assert.equal(info(F.PATH_STEPS),0)
    moves++
  }
  assert.equal(g.act(F.END_TURN,actor,0,0),1)
  while(read(F.AUTOMATIC))assert.equal(g.act(F.AUTO_STEP,active(),0,0),1)
}

restore(file('build/approach-42.v6'))
assert.equal(g.previewPath(0,21),1)
assert.equal(info(F.PATH_AP),6)
assert.equal(info(F.PATH_THREATS),1)
assert.equal(g.reactionRisk(),70)
assert.equal(g.act(F.MOVE,0,21,0),1)
assert.equal(unit(0,F.CELL),35)
assert.equal(log(F.EVENT),F.INTERRUPTED)
assert.equal(log(F.VALUE),6)
assert.equal(log(F.EXTRA),16)
assert.equal(unit(0,F.AP),3)
assert.equal(unit(0,F.FATIGUE),23)
assert.equal(g.readGame(F.ACTION,0,F.EVENT),F.REACTED)
assert.equal(g.readGame(F.ACTION,0,F.HIT_ROLL),26)
assert.equal(g.readGame(F.ACTION,0,F.DEFENDER_FATIGUE),5)
assert.equal(unit(0,F.HP),59)
assert.equal(unit(0,F.BODY_ARMOR),65)
assert.equal(g.act(F.MOVE,0,21,0),1)
assert.equal(unit(0,F.CELL),35)
assert.equal(log(F.VALUE),3)
assert.equal(log(F.EXTRA),8)
assert.equal(unit(0,F.AP),0)
assert.deepEqual(save(),file('build/movement.snapshot'))
console.log('Movement Wasm:',probes,'destinations,',moves,'moves, costs, partial path and native save parity OK')
