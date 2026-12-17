import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const expected=readFileSync('build/battlelands.txt','utf8').trim().split(/\s+/).map(Number)
const read=k=>g.readGame(F.GAME,0,k),unit=(id,k)=>g.readGame(F.UNIT,id,k)
const tile=(id,k)=>g.readGame(F.TILE,id,k)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let index=0,restores=0
function checkpoint(){
  const data=save()
  assert.equal(data[4],17)
  assert.equal(data.reduce(hash,2166136261),expected[index++])
  g.start(13,F.TACTICAL)
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(save(),data)
  restores++
}
function send(cmd,a,b=0){
  assert.equal(g.act(cmd,a,b,0),1)
  checkpoint()
}
for(const [site,id] of [[F.REEF,0],[F.SURFACE,0],[F.DECK,101],[F.ASTEROID,4]]){
  for(const seed of [0,42,0xffffffff]){
    assert.equal(g.startBattle(seed,site,id),1)
    assert.equal(read(F.TILES),609)
    assert.equal(read(F.COLUMNS),29)
    assert.equal(read(F.ROWS),21)
    let h=2166136261
    for(let i=0;i<609;i++){
      for(const key of [F.LEVEL,F.TERRAIN,F.COVER,F.DEPLOYMENT,F.OCCUPANT,F.VISIBLE])h=hash(h,tile(i,key))
      assert.equal(g.hexAt(tile(i,F.Q),tile(i,F.R)),i)
      for(const yaw of [0,.75,2,4.5]){
        const view=[1440,1080,0,0,20,yaw]
        const x=g.projectHex(i,F.X,...view),y=g.projectHex(i,F.Y,...view)
        assert.equal(g.pickObject(x,y,...view),i)
        assert.equal(g.pickScreen(x,y,...view),i)
      }
    }
    assert.equal(h,expected[index++])
    for(let i=12;i<18;i++){
      const target=unit(i,F.ENTRY_CELL)
      assert.equal(unit(i,F.CELL),-1)
      assert.equal(tile(target,F.OCCUPANT),-1)
      assert.equal(g.previewAttack(0,target),0)
      assert.equal(g.actionInfo(F.REASON),F.BAD_TARGET)
      assert.equal(g.previewPath(0,target),0)
      assert.ok(g.routeInfo(0,F.PATH_STEPS)>0)
    }
    checkpoint()
    assert.equal(g.previewPath(0,608),0)
    assert.equal(g.routeInfo(g.routeInfo(0,F.PATH_STEPS),F.PATH_CELL),608)
    send(F.SELECT,608)
    send(F.MOVE,0,g.neighbor(unit(0,F.CELL),0))
    assert.equal(g.restartBattle(seed,site,id),1)
    assert.equal(g.exercise(),1)
    checkpoint()
  }
  g.startBattle(42,site,id)
  for(let n=0;!read(F.OUTCOME)&&n<1024;n++){
    const actor=read(F.ACTIVE)
    if(actor>=12&&unit(actor,F.CELL)<0){
      assert.equal(read(F.SELECTED),-1)
      assert.equal(read(F.AUTO_DESTINATION),-1)
    }
    send(read(F.AUTOMATIC)?F.AUTO_STEP:read(F.ATTEMPTS)?F.RETREAT:F.END_TURN,actor)
  }
  assert.equal(read(F.OUTCOME),F.RETREATED)
  send(F.RETURN_CREW,0)
}
assert.equal(index,expected.length)
console.log('Battlelands Wasm:',restores,'C++ snapshot hashes and 12 tile digests match, 29,232 centre picks OK')
if(process.argv.includes('--stress')){
  let loads=0
  const memory=g.memory.buffer.byteLength
  for(let seed=0;seed<512;seed++){
    const site=seed%4,id=[0,[0,1,3,4,5,7][(seed>>2)%6],seed,4+(seed>>2)%4][site]
    assert.equal(g.startBattle(seed,site,id),1)
    assert.equal(g.exercise(),1)
    assert.equal(g.restartBattle(seed,site,id),1)
    assert.equal(g.act(F.RETREAT,read(F.ACTIVE),0,0),1)
    for(let step=0;read(F.AUTOMATIC)&&step<1024;step++){
      assert.equal(g.act(F.AUTO_STEP,read(F.ACTIVE),0,0),1)
      if(step%13===0){
        const data=save()
        assert.equal(g.restore(data.length),1)
        assert.deepEqual(save(),data)
        loads++
      }
    }
    assert.equal(read(F.OUTCOME),F.RETREATED)
    assert.equal(g.memory.buffer.byteLength,memory)
  }
  console.log('Battlelands stress: 512 exercises, 512 full retreats,',loads,'restores, fixed',memory,'bytes')
}
