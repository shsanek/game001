import {signedJob31} from '../view/demand31.mjs'
// Exercise the browser Wasm through the public gameplay commands.
// The one raw coordinate below verifies a genuinely concealed sentry. No
// injected positions, actor replacements, fixed rolls or test-only commands.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=dir=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(dir+'/game.wasm'))).exports
const g=instance('dist')
const read=k=>g.readGame(F.GAME,0,k),unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const save=(sim=g)=>Buffer.from(new Uint8Array(sim.memory.buffer,sim.savePtr(),sim.saveSize()))
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const ids=()=>Array.from({length:read(F.TILES)},(_,i)=>i), prop=i=>tile(i,F.PROP_KIND), actor=()=>read(F.ACTIVE)
const near=p=>Array.from({length:6},(_,d)=>g.neighbor(p,d))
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
function begin(seed,site=F.DECK,quiet=true,location=0){
  assert.ok(g.startFormation(42,F.SURFACE,0))
  assert.ok((quiet?g.restartApproach:g.restartBattle)(seed,site,location))
}
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,actor())
const result=k=>g.readGame(F.ACTION,0,k)
function reject(mask){
  const before=save(),candidate=Buffer.from(before)
  candidate.writeUInt32LE(mask,candidate.length-8)
  let sum=2166136261
  for(const n of candidate.subarray(0,-4))sum=Math.imul(sum^n,16777619)>>>0
  candidate.writeUInt32LE(sum,candidate.length-4)
  new Uint8Array(g.memory.buffer,g.savePtr(),candidate.length).set(candidate)
  assert.equal(g.restore(candidate.length),0)
  assert.deepEqual(save(),before)
}
for(const site of [F.DECK,F.SURFACE]){
  let pairs=0,barrels=0,opened=0,alarm=0,shut=0
  for(let seed=0;seed<512;seed++){
    begin(seed,site)
    const cells=ids()
    for(const i of cells){
      if(!tile(i,F.EXPLORED)){
        assert.equal(prop(i),F.PROP_NONE)
        assert.equal(tile(i,F.PROP_LINK),-1)
        assert.equal(tile(i,F.PROP_AXIS),-1)
        assert.equal(tile(i,F.PROP_SCORCH),0)
      }
      if(!prop(i))continue
      assert.equal(tile(i,F.COVER),F.HIGH_COVER)
      assert.equal(tile(i,F.OCCUPANT),-1)
      assert.equal(tile(i,F.PIPE_END),-1)
      assert.equal(tile(i,F.DEPLOYMENT),-1)
      if(prop(i)===F.PULSE_DRUM){
        assert.equal(tile(i,F.DISTRICT_PART),F.LOT_CRATE)
        assert.ok(near(i).some(v=>[F.LOT_WALL,F.LOT_CRATE,F.LOT_MACHINE].includes(tile(v,F.DISTRICT_PART))
          &&tile(i,F.LEVEL)===tile(v,F.LEVEL)))
        assert.ok(near(i).every(v=>tile(v,F.PIPE_END)<0))
        barrels++
      }
      if(prop(i)===F.CONTROL_PANEL&&tile(i,F.PROP_LINK)>=0){
        const door=tile(i,F.PROP_LINK)
        assert.equal(tile(door,F.PROP_LINK),i)
        assert.equal(prop(door),F.DOOR_SHUT)
        const axis=tile(i,F.PROP_AXIS)
        assert.equal(g.neighbor(door,axis),i)
        const jamb=g.neighbor(door,(axis+3)%6)
        for(const support of [door,i,jamb]){
          assert.equal(tile(support,F.DISTRICT_PART),F.LOT_WALL)
          assert.equal(tile(support,F.COVER),F.HIGH_COVER)
        }
        for(const side of [1,5]){
          const mouth=g.neighbor(door,(axis+side)%6)
          assert.equal(tile(mouth,F.COVER),F.OPEN)
          assert.equal(g.contact(i,mouth),1)
          assert.equal(g.contact(door,mouth),1)
        }
        pairs++
      }
    }
    const panels=cells.filter(i=>prop(i)===F.CONTROL_PANEL&&tile(i,F.PROP_LINK)>=0)
    const cost=to=>to>=0&&g.previewPath(actor(),to)?g.routeInfo(0,F.PATH_AP):Infinity
    outer:for(const panel of panels)for(const to of near(panel).sort((a,b)=>cost(a)-cost(b))){
      if(cost(to)>7)continue
      act(F.MOVE,actor(),to)
      if(tile(panel,F.PANEL_REASON)!==F.READY)break outer
      const door=tile(panel,F.PROP_LINK),ap=unit(actor(),F.AP),before=read(F.INFILTRATION)
      assert.equal(g.previewPath(actor(),door),0)
      untouched(F.USE_PANEL,actor()+1,panel)
      untouched(F.USE_PANEL,actor(),door)
      untouched(F.USE_PANEL,actor(),panel,1)
      act(F.USE_PANEL,actor(),panel)
      assert.equal(save()[4],52)
      assert.equal(tile(door,F.COVER),F.OPEN)
      assert.equal(unit(actor(),F.AP),ap-2)
      if(before===1&&read(F.INFILTRATION)===2)alarm++
      reload()
      opened++
      if(tile(panel,F.PANEL_REASON)===F.READY){
        act(F.USE_PANEL,actor(),panel)
        assert.equal(prop(door),F.DOOR_SHUT)
        assert.equal(tile(door,F.COVER),F.HIGH_COVER)
        reload()
        shut++
      }
      break outer
    }
  }
  console.log(site===F.DECK?'deck':'surface',{pairs,barrels,opened,alarm,shut})
  assert.ok(pairs>80&&barrels>35&&opened>35&&shut>20)
}
// An actual door cuts a four-step detour to two. The newly charted cell
// remains known after closing. A person inside the threshold locks it.
begin(12,F.DECK,false,1)
assert.equal(tile(474,F.PANEL_REASON),F.TOO_FAR)
untouched(F.USE_PANEL,actor(),474)
act(F.MOVE,actor(),513)
assert.equal(g.previewPath(actor(),435),0)
assert.equal(g.routeInfo(0,F.PATH_STEPS),4)
assert.equal(g.sight(513,322),F.BLOCKED_LINE)
assert.equal(tile(322,F.EXPLORED),0)
act(F.SELECT,474)
reload()
act(F.USE_PANEL,actor(),474)
assert.ok(g.actionDuration(0)>.6)
assert.equal(g.sight(513,322),F.CLEAR_LINE)
assert.equal(tile(322,F.VISIBLE),1)
// One AP short of reaching the far side. The two-step route is
// still previewable, and its intermediate step is a legal destination.
assert.equal(g.previewPath(actor(),435),0)
assert.equal(g.routeInfo(0,F.PATH_AP),4)
assert.equal(unit(actor(),F.AP),3)
assert.equal(g.routeInfo(0,F.PATH_STEPS),2)
assert.equal(g.routeInfo(1,F.PATH_CELL),475)
const opened=save()
reject(0);reject(2);reject(31);reject(32)
act(F.USE_PANEL,actor(),474)
assert.equal(tile(322,F.VISIBLE),0)
assert.equal(tile(322,F.EXPLORED),1)
reload()
reload(opened)
act(F.MOVE,actor(),475)
assert.equal(tile(474,F.PANEL_REASON),F.NO_LANDING)
untouched(F.USE_PANEL,actor(),474)
reload()

// Move our guard beside a barrel. The second raider closes in, while
// the first remains outside the actual pulse radius.
begin(236,F.SURFACE,false)
act(F.MOVE,actor(),670)
for(let i=0;i<24&&actor()!==9;i++)step()
assert.equal(actor(),9)
const aim=save(),barrel=631
assert.equal(tile(barrel,F.PROP_KIND),F.PULSE_DRUM)
assert.equal(tile(670,F.OCCUPANT),0)
assert.equal(tile(632,F.OCCUPANT),13)
assert.equal(tile(591,F.EXPLORED),0)
assert.equal(g.previewPath(actor(),barrel),0)
untouched(F.ATTACK_SKILL,actor(),barrel,F.GUARD_TOUCH)
assert.ok(g.previewAttack(actor(),barrel))
const skill=g.actionInfo(F.ACTION_TYPE)
assert.equal(g.actionInfo(F.PROBABILITY),100)
assert.equal(g.actionInfo(F.CHARGE_COST),1)
const charges=unit(actor(),F.CHARGES),durability=g.itemInfo(actor(),F.MODULE,F.CONDITION)
assert.deepEqual(save(),aim)
act(F.ATTACK_SKILL,actor(),barrel,skill)
assert.equal(result(F.DRUM_HIT),1)
assert.equal(result(F.DRUM_STUNNED),8193)
assert.equal(result(F.HIT_ROLL),0)
assert.equal(unit(9,F.CHARGES),charges-1)
assert.equal(g.itemInfo(9,F.MODULE,F.CONDITION),durability-2)
assert.equal(unit(9,F.FATIGUE),15)
assert.equal(unit(9,F.AP),5)
assert.equal(unit(0,F.STUN_TURNS),1)
assert.equal(unit(13,F.STUN_TURNS),1)
assert.equal(unit(12,F.STUN_TURNS),0)
assert.equal(tile(591,F.VISIBLE),1)
assert.equal(tile(barrel,F.COVER),F.OPEN)
assert.equal(tile(630,F.COVER),F.HIGH_COVER)
for(const v of [592,670,barrel,632,669]){
  assert.equal(tile(v,F.TERRAIN),F.DIFFICULT)
  assert.equal(tile(v,F.PROP_SCORCH),1)
}
assert.equal(tile(630,F.PROP_SCORCH),0)
assert.equal(tile(630,F.TERRAIN),F.PLAIN)
const after=save()
reject(0);reject(1);reject(8)
untouched(F.ATTACK,actor(),barrel)
reload()
assert.equal(prop(barrel),F.BURNT_DRUM)
assert.ok(g.actionDuration(0)>1)
let skipped=0,through=false
for(let i=0;i<40;i++){
  if(unit(actor(),F.STUN_TURNS)){
    assert.equal(unit(actor(),F.AP),0)
    assert.equal(read(F.AUTOMATIC),1)
    skipped|=1<<actor()
  }
  if(!read(F.AUTOMATIC)&&g.previewPath(actor(),barrel)){
    assert.ok(g.routeInfo(g.routeInfo(0,F.PATH_STEPS),F.PATH_AP)>=4)
    through=true
  }
  step()
  reload()
}
assert.equal(skipped,8193)
assert.ok(through)
reload(aim)
act(F.ATTACK,actor(),barrel)
assert.deepEqual(save(),after)

// The sentry has no public identity at preview time. The pulse still
// reaches its actual neighbour and the new sight reveals it afterwards.
begin(614,F.SURFACE,false)
step()
assert.equal(actor(),3)
assert.equal(save().readInt32LE(1056+14*4),551)
assert.equal(unit(14,F.CELL),-1)
assert.equal(tile(551,F.OCCUPANT),-1)
assert.ok(g.previewAttack(actor(),589))
assert.equal(g.actionInfo(F.VICTIM),-1)
untouched(F.ATTACK,actor(),551)
act(F.ATTACK,actor(),589)
assert.equal(result(F.DRUM_STUNNED),0)
assert.equal(unit(14,F.CELL),551)
assert.equal(unit(14,F.STUN_TURNS),1)
reload()
console.log('Door sight, alternate routes, charge, wear, allies, hidden guard, stuns and rejection OK')

// The same control on a terminal job may never move the scheduled gates
// or terminal when geometry is restored.
assert.ok(g.startCampaign(11,F.START_FOUNDERS))
act(F.SELECT,0)
for(let n=0;n<20&&g.readGame(F.SHIP,0,F.UNDERWAY);n++)act(F.ADVANCE,3600)
act(F.PORT,1)
const job=signedJob31(g,F,F.JOB_DOWNLOAD)
act(F.JOB_ORDER,F.JOB_LAND,job)
const posts=()=>[F.DATA_CELL,F.DATA_GATE_A,F.DATA_GATE_B].map(k=>g.readGame(F.JOB,-1,k))
const before=posts()
assert.equal(save()[4],47)
act(F.MOVE,actor(),826)
act(F.USE_PANEL,actor(),827)
const raid=save()
assert.equal(raid[4],52)
assert.equal(g.restoreCampaign(raid.length,F.GALAXY),52)
assert.deepEqual(save(),raid)
assert.deepEqual(posts(),before)
assert.equal(prop(828),F.DOOR_OPEN)
console.log('Raid door, stable posts',before)

// The door remains open when another member triggers the barrel. Exercise
// the two bits together, including after the door log rolls out of history.
begin(0,F.DECK,false)
act(F.MOVE,0,512)
act(F.USE_PANEL,0,513)
step()
assert.equal(actor(),3)
act(F.ATTACK,actor(),397)
reload()
assert.equal(prop(514),F.DOOR_OPEN)
assert.equal(prop(397),F.BURNT_DRUM)
for(let i=0;i<70;i++)act(F.SELECT,i%2 ? 513 : 514)
reload()
assert.equal(prop(514),F.DOOR_OPEN)
assert.equal(prop(397),F.BURNT_DRUM)
console.log('Mixed state, surviving a full command log OK')

for(const dir of process.argv.slice(2)){
  const old=instance(dir)
  for(const [site,place] of [[F.DECK,0],[F.SURFACE,0],[F.ASTEROID,5]]){
    assert.ok(old.startBattle(2,site,place))
    const data=save(old)
    reload(data)
    if(site===F.ASTEROID)assert.equal(read(F.CAMERA_FLOOR)>=0,data[4]===50)
    else assert.ok(ids().some(i=>prop(i)===F.CONTROL_PANEL))
    console.log(dir,'loaded',data[4],site)
  }
}
