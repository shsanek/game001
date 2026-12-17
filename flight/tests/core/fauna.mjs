import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync(process.env.ABI_OUTPUT||'build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const saved=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=k=>g.readGame(F.GAME,0,k),ship=k=>g.readGame(F.SHIP,0,k)
const pack=(i,k)=>g.readGame(F.FLEET,i,k),pending=()=>pack(-1,F.FLEET_PENDING)
const send=(command,a=0,b=0,c=0)=>assert.equal(g.act(command,a,b,c),1)
let restored=0
function reload(bytes=saved()){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restore(bytes.length),1)
  assert.ok(bytes.equals(saved()))
  restored++
}
const trace=readFileSync('build/fauna.trace')
for(let pos=0;pos<trace.length;){
  const end=trace.indexOf(10,pos)
  assert.ok(end>=pos)
  const [cmd,a,b,c,ok,size]=trace.toString('utf8',pos,end).split(' ').map(Number)
  const data=trace.subarray(end+1,end+1+size)
  if(cmd===-2)g.start(a,F.GALAXY)
  else assert.equal(cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok)
  assert.ok(data.equals(saved()),'Fauna native/Wasm mismatch at '+restored)
  reload(data)
  pos=end+1+size
}
console.log('Fauna: '+restored+' native / Wasm campaign snapshots identical')
if(process.argv.includes('--stress')){
  restored=0
  let battles=0,avoided=0,losses=0,retreated=0,samples=0
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    send(F.SELECT,0)
    for(let n=0;n<40&&!read(F.CAN_DESCEND)&&read(F.ROSTER_COUNT);n++){
      if(pending()>=0){
        send(F.INTERCEPT)
        assert.equal(g.voyageAuto(),1)
        send(F.RETURN_CREW)
      }else if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)
      else send(F.ADVANCE,3600)
    }
    if(!read(F.ROSTER_COUNT))continue
    send(F.DESCEND)
    const home=saved()
    for(let i=0;i<8;i++){
      reload(home)
      send(F.PURSUE,i)
      send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,60)
      reload()
      if(!ship(F.PAUSED))send(F.ADVANCE,3600)
      const id=pending()
      assert.ok(id>=0)
      reload()
      if((seed+i)%9===0){
        send(F.AVOID)
        reload()
        avoided++
        continue
      }
      send(F.INTERCEPT)
      const before=read(F.MEDICINE),ticks=read(F.WORLD_TICKS)
      reload()
      for(let j=0;j<20&&!read(F.OUTCOME);j++){
        const actor=read(F.ACTIVE)
        if(read(F.AUTOMATIC))send(F.AUTO_STEP,actor)
        else if((seed+i)%7===0){send(F.RETREAT,actor);break}
        else if(j>=4)break
        else send(F.END_TURN,actor)
      }
      reload()
      if(!read(F.OUTCOME))assert.equal(g.voyageAuto(),1,'Unresolved '+[seed,i])
      reload()
      const outcome=read(F.OUTCOME),yieldCount=read(F.SAMPLE_YIELD)
      assert.equal(read(F.TROPHIES),0)
      assert.equal(read(F.WORLD_TICKS),ticks)
      if(outcome===F.RETREATED)retreated++
      if(outcome===F.DEFEAT)losses++
      if(outcome!==F.VICTORY)assert.equal(yieldCount,0)
      send(F.RETURN_CREW)
      assert.equal(read(F.GROUND_PLANET),0)
      assert.equal(read(F.MEDICINE),before+yieldCount)
      assert.equal(pack(id,F.FLEET_RESULT),outcome)
      if(outcome===F.VICTORY)assert.equal(pack(id,F.FLEET_VISIBLE),0)
      reload()
      battles++
      samples+=yieldCount
    }
  }
  console.log('Fauna stress: 64 seeds, '+avoided+' declines, '+battles+' battles, '+losses+
              ' defeats, '+retreated+' retreats, '+samples+' samples, '+restored+' restores')
}
