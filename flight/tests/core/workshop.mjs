import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[2]))).exports
const tape=readFileSync('build/workshop.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const get=(i,key)=>g.readGame(F.WORKSHOP,i,key)
const total=key=>get(-1,key)
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let checks=0
function verify(label,expected){
  const before=save(),held=read(F.PORT_OPEN)
  if(expected!==undefined)assert.equal(before.reduce(hash,2166136261),expected,'C++ checksum at '+label)
  g.start(73,F.ORBIT)
  assert.equal(g.restore(before.length),1,'restore at '+label)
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
assert.equal(get(F.CRAFT_CELL,F.CRAFT_COMPLETED),3)
assert.equal(total(F.CRAFT_COUNT),0)
console.log('12A Wasm: '+checks+' snapshots match C++ with identical balances, queue, serials and battle state')
if(process.argv.includes('--stress')){
  let completed=0,stopped=0
  const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'command '+cmd+' at '+checks)
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    send(F.STUDY,0,F.STUDY_METHOD)
    send(F.STOW_ITEM,0,F.SPARE,3)
    send(F.CRAFT,F.CRAFT_CELL,-1)
    send(F.CRAFT,F.CRAFT_KIT,3)
    send(F.CRAFT,F.CRAFT_MEDICINE,-1)
    for(let i=1;i<=5;i++){
      send(F.TRANSFER,i)
      if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
      while(read(F.DESTINATION)>=0){
        const t=read(F.WORLD_TICKS)
        if((t+seed)%7===0&&total(F.CRAFT_COUNT)){
          const id=get(seed%total(F.CRAFT_COUNT),F.CRAFT_ID)
          send(F.CANCEL_CRAFT,id);stopped++
          assert.equal(g.act(F.CANCEL_CRAFT,id,0,0),0)
        }
        if(g.readGame(F.STUDIES,0,F.STUDY_ACTIVE)<0){
          const mask=g.readGame(F.STUDIES,0,F.STUDY_AVAILABLE)
          if(mask)send(F.STUDY,0,Math.log2(mask&-mask))
        }
        const cell=total(F.CRAFT_LAST_CELL)
        if(cell>=0)g.act(F.CRAFT,F.CRAFT_KIT,cell,0)
        if((t+seed)%3===0)g.act(F.CRAFT,F.CRAFT_CELL,-1,0)
        else g.act(F.CRAFT,F.CRAFT_MEDICINE,-1,0)
        send(F.ADVANCE,19+(seed+t)%71)
        verify(seed)
        const made=recipe=>get(recipe,F.CRAFT_COMPLETED)
        assert.equal(read(F.AMMUNITION)+total(F.CRAFT_HELD_AMMO)+10*made(F.CRAFT_CELL),40)
        assert.equal(read(F.CARGO_COUNT),1+made(F.CRAFT_CELL)-made(F.CRAFT_KIT))
        assert.equal(read(F.MEDICINE),20+made(F.CRAFT_MEDICINE))
        assert.equal(read(F.REPAIR_KITS)+total(F.CRAFT_HELD_KITS)+made(F.CRAFT_CELL)+made(F.CRAFT_MEDICINE)-made(F.CRAFT_KIT),20)
        assert.equal(read(F.PROVISIONS)+total(F.CRAFT_HELD_FOOD)+2*made(F.CRAFT_MEDICINE)+read(F.FOOD_USED),50)
      }
    }
    for(let i=0;i<F.RECIPE_COUNT;i++)completed+=get(i,F.CRAFT_COMPLETED)
  }
  console.log('12A: 64 worlds, '+checks+' restores, '+completed+' jobs completed, '+stopped+' cancelled. All materials and serials accounted for.')
}
