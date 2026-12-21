// Exercise the packaged Wasm commands, including the actual floor generated
// before deployment. No test-only entrances, teleports or simulated sentries.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {loadPage} from './packed.mjs'

const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=dir=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(dir+'/game.wasm'))).exports
const g=instance('dist')
const read=k=>g.readGame(F.GAME,0,k),unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const pipe=(k,end=0)=>g.readGame(F.PIPE,end,k)
const save=(sim=g)=>Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
function untouched(...args){
  const before=save()
  assert.equal(g.act(...args),0,'expected refusal '+args)
  assert.deepEqual(save(),before)
}
function reload(data=save()){
  g.start(47,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(save(),data)
}
function walking(from,to,duct=false){
  // Independent lower bound through the terrain without guards or allies.
  const queue=[from],depth=new Int16Array(read(F.TILES)).fill(-1)
  depth[from]=0
  for(let i=0;i<queue.length;i++){
    const cell=queue[i]
    if(cell===to)return depth[cell]
    for(let d=0;d<6;d++){
      const n=g.neighbor(cell,d)
      if(n<0||depth[n]>=0)continue
      if(duct){
        const w=read(F.COLUMNS)
        if(n<w||n>=read(F.TILES)-w||n%w===0||n%w===w-1||
           [F.LOT_ROCK,F.LOT_VOID].includes(tile(n,F.DISTRICT_PART)))continue
      }else if(tile(n,F.COVER)!==F.OPEN||!g.contact(cell,n))continue
      depth[n]=depth[cell]+1
      queue.push(n)
    }
  }
  throw Error('unreachable outlet')
}
for(const site of [F.DECK,F.SURFACE]){
  let quiet=0,already=0,alarm=0,controlled=0,unknown=0,back=0
  const distance=[]
  for(let seed=0;seed<160;seed++){
    const hull=site===F.DECK?seed%4:0
    assert.ok(g.startBattle(seed,site,hull))
    assert.ok(g.restartApproach(seed,site,hull))
    const from=pipe(F.PIPE_CELL)
    assert.ok(from>=0,'hatch missing '+[site,hull,seed])
    assert.equal(tile(from,F.PIPE_END),0)
    assert.equal(tile(from,F.DISTRICT_PART),F.LOT_DOCK)
    assert.equal(tile(from,F.DEPLOYMENT),-1)
    assert.equal(pipe(F.PIPE_EXIT),-1)
    assert.equal(pipe(F.PIPE_BUSY),-1)
    untouched(F.USE_PIPE,read(F.ACTIVE),from)
    for(let i=0;i<24;i++){
      const actor=read(F.ACTIVE)
      if(!read(F.AUTOMATIC)&&g.previewPath(actor,from)&&g.routeInfo(0,F.PATH_AP)<=(i<16?3:6))break
      act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor)
    }
    const actor=read(F.ACTIVE)
    act(F.MOVE,actor,from)
    const alerted=read(F.INFILTRATION)===2
    const snapshot=save(),to=pipe(F.PIPE_EXIT)
    assert.ok(to>=0)
    if(pipe(F.PIPE_BUSY)===1){
      // A sentry can reach the outlet while we wait for a closer actor.
      assert.equal(pipe(F.PIPE_REASON),F.NO_LANDING)
      untouched(F.USE_PIPE,actor,to)
      reload()
      assert.equal(pipe(F.PIPE_BUSY),1)
      continue
    }
    assert.equal(pipe(F.PIPE_BUSY),0)
    assert.equal(pipe(F.PIPE_REASON),F.READY)
    assert.equal(pipe(F.PIPE_AP),3)
    assert.equal(pipe(F.PIPE_FATIGUE),8)
    assert.equal(pipe(F.PIPE_EXIT,1),-1)
    assert.equal(g.sight(from,to),F.BLOCKED_LINE)
    const steps=walking(from,to)
    const below=walking(from,to,true)
    assert.ok(steps>=7&&steps>below&&below<=11&&below>=g.hexDistance(from,to))
    distance.push(steps)
    if(!tile(to,F.EXPLORED)){
      ++unknown
      assert.equal(tile(to,F.PIPE_END),-1)
      assert.equal(pipe(F.PIPE_CELL,1),-1)
      assert.equal(g.previewPath(actor,to),0)
      assert.equal(g.routeInfo(0,F.PATH_STEPS),0)
      untouched(F.SELECT,to)
    }
    assert.deepEqual(save(),snapshot)
    untouched(F.USE_PIPE,actor,to+1)
    untouched(F.USE_PIPE,actor+1,to)
    untouched(F.USE_PIPE,actor,to,1)
    const round=read(F.ROUND),ap=unit(actor,F.AP),fatigue=unit(actor,F.FATIGUE)
    act(F.USE_PIPE,actor,to)
    assert.equal(unit(actor,F.AP),ap-3)
    assert.equal(unit(actor,F.FATIGUE),fatigue+8)
    assert.equal(unit(actor,F.CELL),to)
    assert.equal(read(F.SELECTED),to)
    assert.equal(read(F.ACTIVE),actor)
    assert.equal(read(F.ROUND),round)
    assert.equal(tile(from,F.OCCUPANT),-1)
    assert.equal(tile(to,F.OCCUPANT),actor)
    assert.equal(tile(to,F.VISIBLE),1)
    assert.equal(tile(to,F.PIPE_END),1)
    for(const hatch of [from,to]){
      const service=[F.LOT_WALL,F.LOT_CRATE,F.LOT_MACHINE]
      assert.ok(Array.from({length:6},(_,d)=>g.neighbor(hatch,d)).some(v=>service.includes(tile(v,F.DISTRICT_PART))))
      assert.equal(tile(hatch,F.PROP_KIND),F.PROP_NONE)
      assert.equal(tile(hatch,F.TERRAIN),F.PLAIN)
    }
    assert.equal(pipe(F.PIPE_EXIT,1),from)
    assert.equal(g.readGame(F.LOG,0,F.EVENT),F.USED_PIPE)
    assert.ok(g.actionDuration(1,from)>1)
    if(read(F.INFILTRATION)===1)++quiet
    else if(alerted)++already;else{assert.equal(read(F.INFILTRATION),2);++alarm}
    reload()
    const result=pipe(F.PIPE_REASON,1)
    if(result===F.READY){
      ++back
      act(F.USE_PIPE,actor,from)
      assert.equal(tile(from,F.OCCUPANT),actor)
      assert.equal(tile(to,F.OCCUPANT),-1)
      assert.equal(tile(to,F.EXPLORED),1)
      assert.equal(unit(actor,F.AP),ap-6)
      assert.equal(unit(actor,F.FATIGUE),fatigue+16)
      assert.equal(pipe(F.PIPE_REASON),F.NO_AP)
      untouched(F.USE_PIPE,actor,to)
      reload()
    }else{
      if(result===F.ENGAGED)++controlled
      else assert.equal(result,F.NO_AP)
      untouched(F.USE_PIPE,actor,from)
    }
  }
  assert.ok(distance.length>=150&&quiet&&alarm&&unknown&&back&&controlled,JSON.stringify({site,quiet,alarm,unknown,back,controlled}))
  console.log(site===F.DECK?'deck':'surface',{quiet,already,alarm,unknown,controlled,back,
    walk:[Math.min(...distance),Math.max(...distance)]})
}
for(const [site,place] of [[F.REEF,0],[F.ASTEROID,5]]){
  assert.ok(g.startBattle(42,site,place))
  assert.equal(pipe(F.PIPE_CELL),-1)
  untouched(F.USE_PIPE,read(F.ACTIVE),42)
}
// An ally on the far hatch blocks the next member. No extra fatigue or
// turn change for a failed command. Replay both positions after loading.
assert.ok(g.startFormation(42,F.SURFACE,0))
assert.ok(g.restartApproach(3,F.SURFACE,0))
act(F.MOVE,0,476)
act(F.USE_PIPE,0,442)
act(F.END_TURN,0)
while(read(F.AUTOMATIC))act(F.AUTO_STEP,read(F.ACTIVE))
act(F.MOVE,3,476)
assert.equal(pipe(F.PIPE_BUSY),1)
assert.equal(pipe(F.PIPE_REASON),F.NO_LANDING)
untouched(F.USE_PIPE,3,442)
reload()
assert.equal(tile(442,F.OCCUPANT),0)
assert.equal(tile(476,F.OCCUPANT),3)
assert.equal(pipe(F.PIPE_BUSY),1)

for(const dir of process.argv.slice(2)){
  const previous=instance(dir)
  for(const [seed,site] of [[0,F.DECK],[13,F.SURFACE]]){
    assert.ok(previous.startBattle(seed,site,0))
    const actor=previous.readGame(F.GAME,0,F.ACTIVE)
    assert.ok(previous.act(F.END_TURN,actor))
    reload(save(previous))
    assert.ok(pipe(F.PIPE_CELL)>=0)
    assert.ok(previous.restartApproach(seed,site,0))
    reload(save(previous))
    assert.ok(pipe(F.PIPE_CELL)>=0)
  }
  console.log('Resumed old deck and quarter, quiet and ordinary',dir)
}

// A real enemy walks onto a hatch behind a wall during round two.
assert.ok(g.startBattle(60,F.SURFACE,0))
for(let n=0;n<33;n++)act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
assert.equal(read(F.ACTIVE),2)
assert.equal(pipe(F.PIPE_BUSY),-1)
act(F.MOVE,2,320)
assert.equal(pipe(F.PIPE_EXIT),326)
assert.equal(pipe(F.PIPE_BUSY),1)
assert.equal(tile(326,F.VISIBLE),0)
assert.equal(tile(326,F.OCCUPANT),-1)
assert.equal(pipe(F.PIPE_REASON),F.NO_LANDING)
untouched(F.USE_PIPE,2,326)
reload()
assert.equal(pipe(F.PIPE_BUSY),1)
assert.equal(tile(326,F.OCCUPANT),-1)

// A real job. Leave the departure chart intact, restore the pinned
// passage, finish the encounter and return to the same commission.
for(const [w,h] of [[612,672],[1440,900]])for(const [seed,afterPipe] of [[3,1],[13,2]]){
  const storage=new Map()
  const resume=()=>loadPage(w,h,w===612,'',false,()=>seed,storage)
  const page=resume(),{game,$,click,key,advance,pick,snapshot}=page
  const get=(i,k)=>game.readGame(F.FLEET,i,k)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  function order(text){
    const button=nodes($('portJobs')).find(n=>n.onclick&&n.innerHTML?.includes(text))
    assert.ok(button,text)
    button.onclick();page.paint()
  }
  click('firstPort');advance(64)
  click('dock');click('portOrders')
  order('Перехват');order('Принять заказ');order('Вылететь к цели')
  for(let n=0;n<550&&!$('boardingNotice').open;n++){
    if(get(0,F.FLEET_VISIBLE)===1&&get(-1,F.FLEET_TRACK)!==0)click('jobRoute')
    if(game.readGame(F.SHIP,0,F.PAUSED))click('pause')
    advance(1)
  }
  click('boardingStart');advance(25)
  const job=game.readGame(F.JOB,-1,F.JOB_ID),ticks=page.read(F.WORLD_TICKS)
  const inlet=game.readGame(F.PIPE,0,F.PIPE_CELL)
  pick(inlet)
  assert.match($('details').innerHTML,/Труба/)
  key('Enter');advance(40);key('KeyU')
  const outlet=game.readGame(F.PIPE,0,F.PIPE_EXIT)
  assert.equal(page.read(F.PLANNED_COMMAND),F.USE_PIPE)
  assert.equal(page.read(F.PLANNED_ACTION),outlet)
  assert.equal(game.readGame(F.TILE,outlet,F.EXPLORED),0)
  assert.match($('details').innerHTML,/выход Б.*свободен/i)
  assert.match($('route').innerHTML,/3 ОД.*8 уст/)
  // A hidden outlet can still be watched. Test both outcomes before and after saving.
  assert.equal(page.read(F.INFILTRATION),1)
  const pinned=snapshot(),other=resume()
  assert.deepEqual(other.snapshot(),pinned)
  assert.match(other.$('details').innerHTML,/выход Б.*свободен/i)
  other.key('Escape')
  assert.equal(other.read(F.PLANNED_COMMAND),-1)
  other.key('KeyU');other.key('Enter')
  assert.equal(other.game.readGame(F.LOG,0,F.EVENT),F.USED_PIPE)
  assert.equal(other.read(F.INFILTRATION),afterPipe)
  assert.equal(other.read(F.WORLD_TICKS),ticks)
  assert.equal(other.read(F.ROUND),1)
  assert.equal(other.game.readGame(F.UNIT,2,F.CELL),outlet)
  assert.equal(other.game.readGame(F.JOB,-1,F.JOB_ID),job)
  const arrived=other.snapshot()
  const after=resume()
  assert.deepEqual(after.snapshot(),arrived)
  assert.equal(after.read(F.INFILTRATION),afterPipe)
  after.click('fightOptions');after.click('voyageAuto');after.click('confirmRetreat')
  assert.equal(after.read(F.OUTCOME),F.VICTORY)
  after.click('backToMap')
  assert.match(after.$('jobDestination').textContent,/За оплатой/)
}
console.log('Pipes in the packaged interface, interlock, hidden guard, approval, resume and return OK')
