import {dock31} from '../view/dock31.mjs'
// Browser Wasm module only. Every state comes from an ordinary campaign
// command, including the branches around the warning and release.
import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(file(process.env.ABI_OUTPUT||'dist/abi.js','utf8')+';F')
const g=new WebAssembly.Instance(new WebAssembly.Module(file(process.argv.slice(2).find(a=>a.endsWith('.wasm'))||'dist/game.wasm'))).exports
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const read=key=>g.readGame(F.GAME,0,key),fleet=(id,key)=>g.readGame(F.FLEET,id,key)
const unit=(id,key)=>g.readGame(F.UNIT,id,key),action=k=>g.readGame(F.ACTION,0,k)
const active=()=>read(F.ACTIVE),round=()=>read(F.ROUND),cell=id=>unit(id,F.CELL)
const kind=id=>unit(id,F.SPECIES),form=id=>unit(id,F.WILD_FORM),phase=id=>unit(id,F.WILD_PHASE)
const act=(c,a=0,b=0,d=0)=>assert.equal(g.act(c,a,b,d),1,'command '+[c,a,b,d])
const step=()=>act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
const pending=()=>fleet(-1,F.FLEET_PENDING)
const drift=()=>{if(g.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT);act(F.ADVANCE,3600)}
const listing=(id,slot)=>[fleet(id,slot<6?F.FLEET_KIND0+slot:F.FLEET_KIND6+slot-6),fleet(id,F.FLEET_FORM0+slot)]
const roster=id=>Array.from({length:12},(_,i)=>listing(id,i)).filter(([k])=>k>0)
let reloads=0
function reload(data=save()){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(data,save())
  reloads++
}
function land(seed,origin=F.START_SETTLERS,planet=0){
  assert.ok(g.startCampaign(seed,origin))
  act(F.SELECT,planet)
  for(let i=0;i<60&&read(F.DOCKED)!==planet;i++){
    if(pending()>=0){dock31(g,F);assert.ok(g.voyageAuto());act(F.RETURN_CREW)}
    else drift()
  }
  assert.equal(read(F.DOCKED),planet)
  act(F.DESCEND)
}
function fight(id){
  const list=roster(id)
  act(F.PURSUE,id)
  for(let i=0;i<30&&pending()<0;i++)drift()
  assert.equal(pending(),id)
  reload()
  assert.deepEqual(roster(id),list)
  act(F.INTERCEPT)
  for(let i=0;i<list.length;i++){
    assert.deepEqual([kind(12+i),form(12+i)],list[i])
    if(cell(12+i)<0)assert.equal(phase(12+i),-1)
  }
  reload()
}
function firstTurn(n){
  for(let j=0;j<320&&!read(F.OUTCOME)&&(round()<n||read(F.AUTOMATIC));j++)step()
  assert.equal(round(),n)
  assert.equal(read(F.AUTOMATIC),0)
  reload()
}
function warning(n,ids){
  firstTurn(n)
  for(const id of ids)assert.equal(phase(id),F.WILD_WARNING)
  const before=save()
  firstTurn(n+1)
  const after=save()
  reload(before)
  for(const id of ids)assert.equal(phase(id),F.WILD_WARNING)
  firstTurn(n+1)
  assert.deepEqual(save(),after)
  for(const id of ids)assert.equal(phase(id),F.WILD_RELEASE)
}
function finish(){
  if(!read(F.OUTCOME))assert.equal(g.voyageAuto(),1)
  reload()
  act(F.RETURN_CREW)
  reload()
}
// This archived v41 encounter has six participants in today's largest
// territory and an uncommitted order. No promotion during migration.
const legacy=JSON.parse(gunzipSync(file('tests/core/foes17-legacy.json.gz')))
reload(Buffer.from(legacy[41],'base64'))
assert.deepEqual([12,13,14,15,16,17].map(id=>[form(id),unit(id,F.MAX_HP)]),
  [42,38,42,42,42,42].map(hp=>[F.WILD_COMMON,hp]))
assert.equal(read(F.PLANNED_COMMAND),F.MOVE)
act(F.PLAN_ORDER,active(),-1)
assert.ok(g.voyageAuto())
assert.equal(round(),5)
assert.equal(read(F.OUTCOME),F.VICTORY)
finish()
const prior=save()
assert.equal(prior.readUInt32LE(prior.length-4),3876802208)

const climates=new Set()
for(const planet of [0,1,3,4,5,7]){
  land(0,F.START_SETTLERS,planet)
  climates.add(read(F.GROUND_KIND))
  const den=roster(5)
  reload()
  assert.deepEqual(roster(5),den)
}
assert.equal(climates.size,6)

const rosters=new Set(),families=new Set()
for(let seed=0;seed<24;seed++){
  land(seed)
  assert.deepEqual(roster(0),[[F.SPARKPAW,F.WILD_COMMON]])
  for(let id=1;id<=3;id++)assert.ok(roster(id).every(([,f])=>f<=F.WILD_YOUNG))
  for(let id=4;id<8;id++){
    const list=roster(id)
    assert.equal(list.length,fleet(id,F.FLEET_SIZE))
    rosters.add(JSON.stringify(list))
    for(const species of new Set(list.map(([k])=>k))){
      const forms=list.filter(([k])=>k===species).map(([,f])=>f)
      if(forms.filter(f=>f===F.WILD_YOUNG).length>=2&&forms.includes(F.WILD_ELDER)&&forms.includes(F.WILD_SPECIAL))
        families.add(species)
    }
  }
  if(seed===4){
    const original=roster(7)
    act(F.ASCEND);reload();act(F.DESCEND)
    assert.deepEqual(roster(7),original)
  }
}
assert.equal(families.size,4)
assert.ok(rosters.size>=20)
// On the new 39×29 field the couriers lose this fight on seed 4.
// Seed 0 still exercises a win for every starting party.
for(const seed of [0,4])for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
  land(seed,origin)
  fight(0)
  assert.ok(g.voyageAuto())
  assert.equal(read(F.OUTCOME),seed===4&&origin===F.START_COURIERS?F.DEFEAT:F.VICTORY)
  finish()
}

// Both youngsters are visible at the time of the call.
land(31)
const home=save()
fight(5)
assert.deepEqual([12,13,14,15].map(kind),Array(4).fill(F.SPARKPAW))
assert.deepEqual([12,13,14,15].map(form),[F.WILD_YOUNG,F.WILD_SPECIAL,F.WILD_ELDER,F.WILD_YOUNG])
for(const k of [F.MAX_HP,F.MAX_BODY_ARMOR,F.MAX_HEAD_ARMOR,F.MAX_FATIGUE])
  assert.ok(unit(12,k)<unit(13,k)&&unit(13,k)<unit(14,k))
warning(2,[13])
for(const id of [12,15]){
  assert.equal(unit(id,F.WILD_FOLLOW),13)
  assert.ok(g.hexDistance(cell(id),cell(13))>1)
}
assert.ok(unit(14,F.WILD_FOLLOW)>=12)
const call=save()
for(let i=0;i<60&&round()===3;i++){
  step()
  if([12,15].every(id=>g.hexDistance(cell(id),cell(13))===1))break
}
for(const id of [12,15])assert.equal(g.hexDistance(cell(id),cell(13)),1)
reload()
// Retreat during the effect. The very same slots survive a second visit.
reload(call)
act(F.RETREAT,active())
finish()
assert.equal(fleet(5,F.FLEET_RESULT),F.RETREATED)
const survivors=roster(5)
assert.ok(survivors.some(([,f])=>f===F.WILD_SPECIAL))
reload()
assert.deepEqual(roster(5),survivors)
reload(home)
fight(5)
finish()

// The same call on another map. Here a frightened youngster subsequently
// changes course again and seeks the elder.
land(164)
fight(5)
warning(2,[14])
let refuge=false
for(let i=0;i<80&&!read(F.OUTCOME)&&round()<=7;i++){
  const id=active(),to=unit(id,F.WILD_FOLLOW),start=cell(id)
  step()
  if(id===15&&to===13&&start>=0&&cell(id)>=0&&g.hexDistance(start,cell(to))>g.hexDistance(cell(id),cell(to))){
    assert.equal(form(to),F.WILD_ELDER)
    refuge=true
    reload()
  }
}
assert.ok(refuge)

land(184)
fight(6)
warning(2,[13,17])
assert.equal(kind(13),F.SHELLBACK)
assert.equal(unit(13,F.PROTECTION),30)
assert.equal(kind(17),F.SUNCROWN)
assert.ok(unit(17,F.AVAILABLE_ACTIONS)&1<<F.PULSE)
const charges=unit(17,F.CHARGES)
let shots=0,covered=false
for(let i=0;i<60&&round()===3;i++){
  const actor=active()
  step()
  if(actor===17&&action(F.SEQUENCE)===read(F.REVISION)&&action(F.ACTION_TYPE)===F.PULSE){
    const primary=action(F.EVENT)===F.SCATTERED?1:0
    assert.equal(g.readGame(F.ACTION,primary,F.CHARGE_COST),1)
    shots++;reload()
  }
  if([12,15].some(id=>unit(id,F.PROTECTION)===15&&unit(id,F.GUARD_SOURCE)===13))covered=true
}
assert.ok(covered)
assert.equal(shots,2)
assert.equal(charges-unit(17,F.CHARGES),2)
assert.equal(unit(13,F.PROTECTION),0)
assert.ok(unit(17,F.AVAILABLE_ACTIONS)&1<<F.FOCUSED)
finish()

land(25)
fight(5)
warning(2,[14])
assert.equal(kind(14),F.NEEDLEBLOOM)
assert.equal(unit(14,F.WILD_RADIUS),3)
let tired=0,escaped=0
for(let i=0;i<50&&round()===3;i++){
  const id=active()
  if(id<12){
    if(g.hexDistance(cell(id),cell(14))<=3){
      assert.equal(unit(id,F.WILD_POLLEN),18)
      assert.equal(unit(id,F.FATIGUE),18)
      if(!tired++&&read(F.CAN_WAIT)){act(F.WAIT,id);reload();continue}
    }else{
      assert.equal(unit(id,F.WILD_POLLEN),0)
      escaped++
    }
  }
  step()
}
assert.ok(tired>1&&escaped)
finish()
console.log('Packs 18 Wasm,',rosters.size,'group variations, 4 signals, first fights, retreat, archived v41,',reloads,'restores')

if(process.argv.includes('--balance')){
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    const results=Array.from({length:8},()=>({wins:0,met:0}))
    for(let seed=0;seed<48;seed++){
      land(seed,origin)
      const home=save()
      for(const [id,tally] of results.entries()){
        reload(home)
        act(F.PURSUE,id)
        for(let i=0;i<30&&pending()<0;i++)drift()
        if(pending()!==id)continue
        act(F.INTERCEPT)
        assert.ok(g.voyageAuto(),'Stalled '+[seed,id,origin])
        tally.met++
        tally.wins+=read(F.OUTCOME)===F.VICTORY
        finish()
      }
    }
    console.log('Origin',origin,results.map(({wins,met})=>wins+'/'+met).join(' '))
  }
}
