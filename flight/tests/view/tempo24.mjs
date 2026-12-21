import {signedHunt31} from './patrol31.mjs'
// A twelve-person first commission in the packaged game. The reference
// branch uses the same legal orders one by one, without the squad control.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {loadPage} from './packed.mjs'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=dir=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(dir+'/game.wasm'))).exports
const save=g=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const get=(g,id,k)=>g.readGame(F.UNIT,id,k)
const read=(g,k)=>g.readGame(F.GAME,0,k)
const order=(g,...args)=>assert.equal(g.act(...args),1,args.join(','))
const actor=g=>read(g,F.ACTIVE)
const cells=g=>Array.from({length:12},(_,i)=>get(g,i,F.CELL))
const manual=g=>order(g,read(g,F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor(g))
function mission(g){
  assert.ok(g.startCampaign(20,F.START_SETTLERS))
  const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
  const fleet=(i,k)=>g.readGame(F.FLEET,i,k)
  const tick=()=>{
    if(g.readGame(F.SHIP,0,F.PAUSED))order(g,F.PAUSE_FLIGHT)
    order(g,F.ADVANCE,3600)
  }
  if(g===ref)signedHunt31(g,F,20)
  else{
    order(g,F.SELECT,0)
    while(g.readGame(F.SHIP,0,F.UNDERWAY))tick()
    order(g,F.PORT,1)
    order(g,F.JOB_ORDER,F.JOB_ACCEPT,job(F.JOB_ID,F.JOB_HUNT))
    order(g,F.PORT)
  }
  const goal=job(F.JOB_TARGET)&255
  order(g,F.COURSE,...[F.JOB_X,F.JOB_Z].map(k=>Math.round(job(k)*1000)))
  for(let i=0;i<60&&fleet(-1,F.FLEET_PENDING)<0;i++){
    if(fleet(goal,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==goal)order(g,F.PURSUE,goal)
    tick()
  }
  assert.equal(fleet(-1,F.FLEET_PENDING),goal)
  order(g,F.INTERCEPT)
  assert.equal(read(g,F.INFILTRATION),1)
  assert.equal(read(g,F.SEED),2761700836)
  assert.equal(read(g,F.CREW_COUNT),12)
  return save(g)
}
function restore(g,bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.equal(g.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
}
const ref=instance('dist'),landing=mission(ref)
for(const dir of process.argv.slice(2)){
  const old=instance(dir)
  mission(old)
  order(old,F.SELECT,353)
  order(old,F.PLAN_ORDER,actor(old),F.MOVE)
  const before=save(old)
  restore(ref,before)
  assert.deepEqual(save(ref),before)
  assert.ok(ref.previewPath(actor(ref),353))
  assert.equal(ref.routeInfo(0,F.PATH_LEFT),5)
  assert.deepEqual(save(ref),before)
  console.log('Older saved order',dir,before[4],read(ref,F.SEED))
}
const rally=new Map([[9,314],[5,275],[8,315],[10,196],[7,236],[11,237],[2,316],[3,276],[6,197],[1,354],[0,198]])
const oldRally=new Map([[9,353],[5,314],[8,354],[10,161],[7,236],[11,237],[2,196],[3,197],[6,160],[4,315],[0,276]])
function baseline(sim,source,group,destinations=rally){
  restore(sim,source)
  let walks=0,skips=0,ends=0,patrol=0,held=0
  for(const [index,goal] of (group?[destinations.get(9)]:[315,314,354]).entries()){
    const lead=actor(sim)
    order(sim,F.SELECT,goal)
    let guard=0
    while(read(sim,F.ROUND)===index+1){
      assert.ok(++guard<60)
      if(read(sim,F.AUTOMATIC)){manual(sim);patrol++;continue}
      const id=actor(sim),dest=group?destinations.get(id):id===lead?goal:null
      if(dest!=null){
        assert.ok(sim.previewPath(id,dest))
        order(sim,F.MOVE,id,dest)
        assert.equal(get(sim,id,F.CELL),dest)
        walks++
      }else skips++
      if(read(sim,F.REMAINING_COMMAND)===F.END_TURN)held++
      else ends++
      manual(sim)
    }
  }
  return {walks,skips,ends,held,patrol,clicks:walks*2+ends,bytes:save(sim)}
}
for(const group of [false,true]){
  const {bytes,...stats}=baseline(ref,landing,group)
  // Re-run the exact same manual branch with the earlier browser build.
  for(const dir of process.argv.slice(2)){
    const old=instance(dir)
    const {bytes:prior,...manualStats}=baseline(old,mission(old),group,oldRally)
    const current=instance('dist')
    const {bytes:replayed,...replayStats}=baseline(current,landing,group,oldRally)
    // These destinations now leave two extra crew members with a legal move.
    if(group){
      assert.deepEqual(manualStats,{walks:11,skips:1,ends:9,held:3,patrol:4,clicks:31})
      assert.deepEqual(replayStats,{walks:11,skips:1,ends:11,held:1,patrol:4,clicks:33})
    }else assert.deepEqual(replayStats,manualStats)
    assert.deepEqual(cells(old),cells(current))
  }
  console.log(group?'Rally':'Scout',stats)
  for(const [w,h] of [[612,672],[1440,900]]){
    const storage=new Map([['astera.stellar',landing.toString('base64')]])
    const load=()=>loadPage(w,h,w===612,'',false,()=>20,storage)
    const p=load(),{$,click,pick,advance,key,read,game:g,snapshot}=p
    const log=k=>g.readGame(F.LOG,0,k)
    const active=()=>read(F.ACTIVE)
    function until(condition){
      for(let i=0;i<1000&&!condition();i++)advance(1)
      assert.ok(condition(),[read(F.ROUND),active(),read(F.REVISION)].join(' '))
    }
    assert.deepEqual(snapshot(),landing)
    const roundStart=snapshot()
    key('KeyG')
    assert.ok($('marchPrompt').open)
    key('Escape')
    assert.deepEqual(snapshot(),roundStart)
    for(const [round,to] of (group?[314]:[315,314,354]).entries()){
      const id=active()
      pick(to)
      const budget=g.routeInfo(0,F.PATH_LEFT)
      assert.match($('details').innerHTML,new RegExp('Останется '+budget+' ОД'))
      const before=snapshot()
      if(!group){
        click('move');advance(35)
        assert.equal(get(g,id,F.AP),budget)
      }
      const proposal=snapshot()
      click('march')
      assert.equal($('marchConfirm').textContent,group?'Собраться':'Всем стоять')
      advance(10)
      assert.deepEqual(snapshot(),proposal)
      click('marchConfirm')
      const committed=snapshot()
      p.document.hidden=true
      advance(100)
      assert.deepEqual(snapshot(),committed)
      p.document.hidden=false
      if(group){
        assert.notDeepEqual(before,committed)
        assert.equal(get(g,id,F.AP),budget)
        const branch=load()
        assert.deepEqual(branch.snapshot(),committed)
        branch.advance(40)
        assert.deepEqual(branch.snapshot(),committed)
        assert.equal(branch.$('marchLabel').textContent,'Отряд')
      }
      until(()=>read(F.ROUND)===round+2)
      if(!!read(F.AUTOMATIC))p.autoplay()
      assert.equal(read(F.INFILTRATION),1)
    }
    assert.ok(bytes.equals(snapshot()),'Manual and grouped commands reached different states')
    assert.deepEqual(load().snapshot(),snapshot())
    if(group)continue
    assert.ok($('march').hidden)
    assert.equal(get(g,12,F.CELL),551)
    assert.equal(g.readGame(F.TILE,354,F.GATHER_CELL),-1)
    pick(393)
    assert.equal(g.routeInfo(0,F.PATH_LEFT),5)
    assert.match($('route').innerHTML,/Тревога на шаге 2/)
    click('move');advance(30)
    assert.equal(read(F.INFILTRATION),2)
    assert.equal(get(g,5,F.AP),5)
    for(let i=0;i<12;i++){
      click('endTurn');p.autoplay();advance(15)
    }
    assert.equal(read(F.ROUND),5)
    pick(316)
    assert.equal(g.routeInfo(0,F.PATH_NEXT_COMMAND),F.ATTACK_SKILL)
    assert.equal(g.routeInfo(0,F.PATH_NEXT_ACTION),F.GLINT_PULSE)
    assert.match($('details').innerHTML,/Останется 7 ОД.*Импульс/)
    const alternative=instance('dist')
    restore(alternative,snapshot())
    order(alternative,F.MOVE,9,316)
    assert.ok(alternative.previewSkill(9,395,F.GLINT_PULSE))
    // The safe approach now goes past ally 5. Take the exposed
    // approach deliberately, then leave control for the same goal.
    pick(432)
    assert.equal(g.routeInfo(1,F.PATH_CELL),393)
    assert.equal(g.reactionRisk(),0)
    pick(394)
    click('move');advance(15)
    pick(432)
    assert.match($('details').innerHTML,/Шаг 1.*Вероятность попадания 71%/)
    assert.equal(g.routeInfo(0,F.PATH_REACTOR),12)
    assert.equal(g.routeInfo(0,F.PATH_NEXT_COMMAND),-1)
    const plan=snapshot()
    for(let i=0;i<20;i++){
      assert.ok(g.previewPath(9,432))
      assert.equal(g.reactionRisk(),71)
    }
    assert.deepEqual(snapshot(),plan)
    click('move')
    assert.equal(log(F.EVENT),F.MOVED)
    assert.equal(get(g,9,F.AP),5)
    assert.equal(g.readGame(F.ACTION,0,F.EVENT),F.REACTED)
    assert.equal(g.readGame(F.ACTION,0,F.ACTOR),12)
    assert.equal(g.readGame(F.ACTION,0,F.HIT),0)
    assert.deepEqual(load().snapshot(),snapshot())
  }
}
// Escape cancels the rest, preserving the already committed walk.
// A visible patrol cancels the sequence even if the alarm hasn't sounded.
for(const to of [353,317]){
  const p=loadPage(612,672,false,'',false,()=>20,new Map([['astera.stellar',landing.toString('base64')]]))
  p.pick(to)
  p.key('KeyG');p.click('marchConfirm')
  const after=p.snapshot()
  if(to===353)p.key('Escape')
  else assert.ok(p.$('march').hidden)
  p.advance(100)
  assert.deepEqual(p.snapshot(),after)
  assert.equal(p.read(F.ACTIVE),9)
  assert.equal(get(p.game,9,F.CELL),to)
  assert.equal(p.read(F.INFILTRATION),1)
}
console.log('Packaged page at 612 and 1440, hold 3 rounds, gather, cancel, contact, alarm, attack and reaction OK')

// On a deck the preview can offer a control panel. Stepping onto a hatch
// must not allow the crew to read its interlock before actually arriving.
assert.ok(ref.startFormation(42,F.SURFACE,0))
assert.ok(ref.restartBattle(2,F.DECK,0))
const forecast=dest=>{
  const before=save(ref),id=actor(ref)
  assert.ok(ref.previewPath(id,dest))
  const result=[F.PATH_LEFT,F.PATH_NEXT_COMMAND,F.PATH_NEXT_ACTION].map(k=>ref.routeInfo(0,k))
  assert.deepEqual(save(ref),before)
  order(ref,F.MOVE,id,dest)
  assert.equal(get(ref,id,F.AP),result[0])
  return result
}
const deck=forecast(512)
assert.deepEqual(deck.slice(1),[F.USE_PANEL,552])
order(ref,F.USE_PANEL,actor(ref),552)
forecast(513)
assert.ok(ref.restartApproach(0,F.DECK,0))
assert.ok(ref.previewPath(actor(ref),434))
assert.equal(ref.readGame(F.PIPE,0,F.PIPE_BUSY),-1)
assert.notEqual(ref.routeInfo(0,F.PATH_NEXT_COMMAND),F.USE_PIPE)
forecast(434)
assert.equal(ref.readGame(F.PIPE,0,F.PIPE_BUSY),0)
assert.ok(ref.restartApproach(1,F.ASTEROID,5))
const upper=39*29
assert.equal(forecast(upper)[0],4)
manual(ref)
assert.equal(ref.readGame(F.TILE,upper,F.GATHER_CELL),-1)
console.log('Door forecast, hatch interlock and mine floor separation OK')
