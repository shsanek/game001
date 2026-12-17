// 16A. Run after voyage16.cpp. Use the actual inline module when testing a
// complete build. The no-argument test-core.sh path also tests a core-only Wasm.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,existsSync} from 'node:fs'
import {basename,dirname,join} from 'node:path'

const path=process.argv[2]??'dist/game.wasm'
const html=join(dirname(path),'index.html')
const api=text=>JSON.parse(text.match(/const F=Object\.freeze\((\{[^\n]+?\})\)/)[1])
const F=api(readFileSync('build/test-abi.js','utf8'))
let binary=readFileSync(path)
const standalone=basename(path)==='game.wasm' && (basename(dirname(path))==='dist' || existsSync(html))
if (standalone) {
  const page=readFileSync(html,'utf8')
  const inline=Buffer.from(page.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
  assert.ok(inline.equals(binary),'packaged Wasm is out of sync')
  assert.deepEqual(api(page),F,'packaged ABI is out of sync')
  binary=inline
}
const g=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports
const frames=readFileSync('build/voyage16.snapshots')
const tape=readFileSync('build/voyage16.trace','utf8').trimEnd().split('\n')
// Freeze inputs and accept/reject decisions independently of the save
// version. A different C++ route must not quietly redefine both tests.
const commands=tape.filter(row=>row.startsWith('> ')).map(row=>row.slice(0,row.lastIndexOf(' ')))
assert.equal(createHash('sha256').update(commands.join('\n')).digest('hex'),
  '4b05fed534f2480559d1440e1aa44216a0dc371b662fc586d81fed7122cb7fc2','control route changed')
const get=k=>g.readGame(F.GAME,0,k)
const unit=(i,k)=>g.readGame(F.UNIT,i,k)
const person=(i,k)=>g.readGame(F.PERSON,i,k)
const job=(k,i=-1)=>g.readGame(F.JOB,i,k)
const craft=(k,i=-1)=>g.readGame(F.WORKSHOP,i,k)
const range=n=>Array.from({length:n},(_,i)=>i)
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x))
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' != '+y)
const sum=values=>values.reduce((a,b)=>a+b,0)

// The keys are named separately here to verify the packed ABI and public
// interpretation of the native tape as well as the bytes in the save.
const schema={
  state:'GAME SCENARIO WORLD_TICKS WORLD_STOPPED PORT_OPEN ROSTER_COUNT CREW_COUNT CREDITS PROVISIONS REPAIR_KITS AMMUNITION MEDICINE CARGO_COUNT ROUND ACTIVE QUEUE_SIZE PLANNED_COMMAND PLANNED_ACTION OUTCOME REVISION RECORDS ATTEMPTS CHECKS',
  job:'JOB JOB_EVENT JOB_EVENT_ID JOB_EVENT_DAY JOB_EVENT_CREDITS JOB_EVENT_FAME JOB_EVENT_RELATION',
  log:'LOG SEQUENCE EVENT ACTOR TARGET VALUE EXTRA VICTIM ITEM_SLOT',
  action:'ACTION SEQUENCE ACTION_ROUND EVENT ACTOR ACTION_TYPE FROM_CELL AIM_CELL TARGET VICTIM VALUE EXTRA DISTANCE SKILL DEFENSE SURROUND EFFECTIVE_DEFENSE ACTION_BONUS HEIGHT_BONUS DISTANCE_BONUS DIVERSION_PENALTY PASS_CHANCE CHANCE PROBABILITY COVER_ROLL HIT_ROLL HIT CHARGE_COST WEAR_COST',
  damage:'DAMAGE ZONE_ROLL REGULAR_ROLL ARMOR_ROLL ARMOR_DAMAGE DIRECT_PERCENT ARMOR_BEFORE ARMOR_LOST ARMOR_AFTER DIRECT_DAMAGE OVERFLOW_DAMAGE ZONE_PERCENT HP_BEFORE HP_LOST HP_AFTER INFLICTED_INJURY',
  morale:'CHECK SEQUENCE ACTION_ROUND ACTOR SOURCE CAUSE BEFORE AFTER RESOLVE ALLIES ENEMIES CHANCE CHECK_ROLL'
}
let steps=0,offset=0,previous,stats,credit,roster,events
const completed=[]

// Independent computations for this fixture. No formula calls back into
// a native helper. Equipment and base fees are inputs of the prototype.
function hiring(cmd,id) {
  const applicant=k=>g.readGame(F.APPLICANT,id,k)
  const gear=range(F.SLOT_COUNT).map(slot=>g.applicantItem(id,slot,F.KIND))
  const values=[16,12,12,16,4,8,12]
  const outfit=Math.floor(1.25*sum(gear.map(kind=>values[kind])))
  const level=Math.floor(500*(applicant(F.RANK)-1)**1.5)
  const fee=[0,0,0,50,45,55,40,30][applicant(F.BACKGROUND)]
  const hire=fee+outfit+level, inspection=Math.min(hire-25,25+Math.floor(hire/10))
  assert.equal(applicant(F.BUY_PRICE),hire)
  assert.equal(applicant(F.TRYOUT_PRICE),inspection)
  return cmd===F.HIRE ? hire : inspection
}
function accounts() {
  const crew=range(get(F.ROSTER_COUNT))
  const pay=crew.map(i=>{
    const level=person(i,F.RANK), factor=person(i,F.WAGE_FACTOR), role=person(i,F.BACKGROUND)
    assert.ok(factor>=90 && factor<=110)
    const base=[14,14,14,8,8,10,7,3][role]
    const wage=Math.round(base*factor/100*1.1**Math.min(10,level-1)*1.03**Math.max(0,level-11))
    assert.equal(person(i,F.WAGE),wage)
    return wage
  })
  assert.equal(get(F.DAILY_PAY),sum(pay))
  assert.equal(get(F.CREDITS),get(F.INITIAL_FUNDS)+get(F.SALES)+get(F.REWARDS)-get(F.OUTLAY)-get(F.HIRING)-get(F.PAYROLL))
  const n=crew.map(i=>person(i,F.RANK)).sort((a,b)=>b-a).slice(0,12)
  const score=sum(n.map(level=>10+2*(level-1)))
  assert.equal(job(F.JOB_STRENGTH),score)
  close(job(F.JOB_FACTOR),clamp(.94*(score/100)**.89,.75,5))
  const large=get(F.CAMPAIGN_ORIGIN)===F.START_SETTLERS
  const cells=craft(F.CRAFT_COMPLETED,F.CRAFT_CELL), medicines=craft(F.CRAFT_COMPLETED,F.CRAFT_MEDICINE)
  assert.equal(get(F.PROVISIONS)+get(F.FOOD_USED)+2*medicines+craft(F.CRAFT_HELD_FOOD),large ? 100 : 50)
  assert.equal(get(F.MEDICINE)+get(F.MEDICINE_USED)-medicines,large ? 10 : 20)
  close(get(F.REPAIR_KITS)+get(F.REPAIRED)/15+cells+medicines+craft(F.CRAFT_HELD_KITS),large ? 10 : 20)
  assert.equal(get(F.AMMUNITION)+get(F.AMMO_USED)+10*cells+craft(F.CRAFT_HELD_AMMO),large ? 20 : 40)
}
function contract() {
  const score=job(F.JOB_SIGNED_STRENGTH), rating=job(F.JOB_RATING), danger=job(F.JOB_DIFFICULTY)
  const delivery=job(F.JOB_KIND)===F.JOB_DELIVERY
  const low=[0,.70,.95,1.05][rating], high=[0,.85,1.05,1.35][rating]
  assert.ok(danger>=low && danger<=high && job(F.JOB_RATE)>=.9 && job(F.JOB_RATE)<=1.1)
  close(job(F.JOB_BUDGET),(delivery?40:80)*danger*clamp(.94*(score/100)**.89,.75,5))
  const fame=delivery ? 1 : clamp((.003*job(F.JOB_RENOWN))**.39,1.35,2.7)
  const reward=(rating===3 ? 1.15+.2*(danger-low)/(high-low) : danger)**1.3
  const total=Math.round(job(F.JOB_BASE)*job(F.JOB_RATE)*reward*fame)
  assert.equal(job(F.JOB_TOTAL),total)
  assert.equal(job(F.JOB_ADVANCE),Math.floor(total/4))
  assert.equal(job(F.JOB_DUE),total-Math.floor(total/4))
}

// Three profiles actually used by the two fights. Check the preview and
// the independent rolls against these parameters, including redirections.
const skills={
  [F.CONTACT]:[10,10,40,45,20,80],
  [F.PULSE]:[15,0,40,60,35,55],
  [F.COMB_TOUCH]:[7,0,15,35,20,60]
}
function action(i) {
  const a=k=>g.readGame(F.ACTION,i,k), d=k=>g.readGame(F.DAMAGE,i,k)
  const type=a(F.ACTION_TYPE), ranged=type===F.PULSE, primary=a(F.EVENT)===F.ATTACKED
  const [fatigue,accuracy,low,high,direct,armor]=skills[type]
  assert.equal(a(F.VALUE),primary ? 4 : 0)
  assert.equal(a(F.EXTRA),primary ? fatigue : 0)
  assert.equal(a(F.CHARGE_COST),Number(primary && ranged))
  const cover=a(F.OBSTRUCTIONS) ? 25 : 100
  assert.equal(a(F.PASS_CHANCE),cover)
  const diverted=a(F.COVER_ROLL)>cover
  assert.equal(diverted,a(F.TARGET)!==a(F.AIM_CELL))
  const distance=g.hexDistance(a(F.FROM_CELL),a(F.TARGET))
  const height=g.readGame(F.TILE,a(F.FROM_CELL),F.LEVEL)-g.readGame(F.TILE,a(F.TARGET),F.LEVEL)
  const surround=ranged ? 0 : 5*Math.max(0,a(F.ADJACENT)-1)
  const defense=a(F.DEFENSE)-surround
  const effective=defense<=50 ? defense : 50+(defense-50)/2
  const chance=a(F.SKILL)-effective+accuracy+10*Math.min(height,1)-(ranged?4*(distance-1):0)-(diverted?15:0)
  assert.equal(a(F.SURROUND),surround)
  assert.equal(a(F.EFFECTIVE_DEFENSE),effective)
  assert.equal(a(F.CHANCE),a(F.VICTIM)<0 ? 0 : clamp(chance,5,95))
  assert.equal(a(F.PROBABILITY),Math.floor(a(F.AIM_CHANCE))*cover/100)
  assert.equal(a(F.HIT),Number(a(F.VICTIM)>=0 && a(F.HIT_ROLL)<=a(F.CHANCE)))
  stats.rolls++
  if (!a(F.HIT)) {
    assert.equal(d(F.HP_LOST),-1)
    return
  }
  stats.hits++
  const raw=d(F.REGULAR_ROLL), wear=d(F.ARMOR_ROLL)
  for (const n of [raw,wear]) assert.ok(n>=low && n<=high)
  const applied=Math.floor(wear*armor/100), lost=Math.min(applied,d(F.ARMOR_BEFORE))
  const left=d(F.ARMOR_BEFORE)-lost
  const bypass=Math.max(0,raw*direct-10*left)
  const extra=left ? 0 : Math.max(0,Math.floor(raw*(100-direct)/100)-lost)
  const zone=d(F.ZONE_ROLL)<=25 ? 150 : 100
  const damage=Math.min(d(F.HP_BEFORE),Math.floor((bypass+100*extra)*zone/10000))
  assert.deepEqual([d(F.ARMOR_DAMAGE),d(F.ARMOR_LOST),d(F.ARMOR_AFTER),d(F.DIRECT_DAMAGE),d(F.OVERFLOW_DAMAGE),d(F.ZONE_PERCENT),d(F.HP_LOST)],
    [applied,lost,left,bypass/100,extra,zone,damage])
  assert.equal(d(F.HP_AFTER),d(F.HP_BEFORE)-damage)
  assert.equal(unit(a(F.VICTIM),F.HP),d(F.HP_AFTER))
  if (a(F.VICTIM)>=12 && !d(F.HP_AFTER)) {
    const present=range(12).filter(j=>unit(j,F.HP)>0 && !unit(j,F.EVACUATED))
    assert.ok(present.includes(a(F.ACTOR)))
    // 150 per pirate is a test reward. Split 80/20 before modifiers.
    for (const j of present) credit[j]+=120/present.length+(j===a(F.ACTOR)?30:0)
  }
}
function morale(i) {
  const m=k=>g.readGame(F.CHECK,i,k)
  const actor=m(F.ACTOR), cause=m(F.CAUSE), distance=m(F.DISTANCE)
  const good=cause===F.ENEMY_LOST
  const value=m(F.SOURCE)<12 ? 100+30*(person(m(F.SOURCE),F.RANK)-1) : 150
  let chance=m(F.RESOLVE)-3*m(F.ENEMIES)+(good ? 0 : 3*m(F.ALLIES))
  if (cause===F.WOUNDED) {
    chance-=40*(unit(actor,F.MAX_HP)-unit(actor,F.HP))/unit(actor,F.MAX_HP)
  } else if (cause===F.ALLY_LOST) {
    chance+=20-.035*value+Math.round(100*distance**2.4)/100
  } else {
    assert.ok(good)
    chance+=-30+.04*value-distance**3+(unit(m(F.SOURCE),F.ELIMINATED_BY)===actor ? 15 : 0)
  }
  assert.equal(m(F.CHANCE),clamp(Math.floor(chance),0,95))
  const ladder=[F.FLEEING,F.BREAKING,F.WAVERING,F.STEADY,F.CONFIDENT]
  const delta=Number(m(F.CHECK_ROLL)<=m(F.CHANCE))-(good ? 0 : 1)
  assert.equal(m(F.AFTER),ladder[ladder.indexOf(m(F.BEFORE))+delta])
  stats.morale++
}
function settlement() {
  const drops=[]
  for (let actor=0;actor<get(F.UNITS);actor++) for (let slot=0;slot<F.SLOT_COUNT;slot++) {
    const item=k=>g.itemInfo(actor,slot,k)
    if ([F.RECOVERED,F.TROPHY].includes(item(F.DISPOSITION)))
      drops.push([item(F.DISPOSITION),item(F.KIND),item(F.RECOVERED_CONDITION)])
  }
  const survivors=roster.flatMap((id,i)=>{
    const xp=i>=12 ? 0 : Math.floor(credit[i]*85*(person(i,F.BACKGROUND)===F.INTERN ? 110 : 100)/10000)
    assert.equal(person(i,F.XP),xp)
    assert.equal(person(i,F.BATTLES),Number(i<12))
    return person(i,F.FATE)===F.LOST ? [] : [[id,person(i,F.RETURN_HP),xp]]
  })
  const before=get(F.CARGO_COUNT)
  return ()=>{
    assert.deepEqual(range(get(F.ROSTER_COUNT)).map(i=>[person(i,F.PERSON_ID),person(i,F.HP),person(i,F.XP)]),survivors)
    const cargo=range(get(F.CARGO_COUNT))
    assert.equal(new Set(cargo.map(i=>g.readGame(F.CARGO,i,F.SERIAL))).size,cargo.length)
    assert.deepEqual(cargo.slice(before).map(i=>[F.DISPOSITION,F.KIND,F.CONDITION].map(k=>g.readGame(F.CARGO,i,k))),drops)
  }
}
function command([cmd,a,b,c,ok,bytes]) {
  const start=cmd===-1
  const cash=start ? 0 : get(F.CREDITS)
  const fee=ok && (cmd===F.HIRE || cmd===F.TRYOUT) ? hiring(cmd,a) : 0
  const transfer=ok && cmd===F.RETURN_CREW ? settlement() : null
  const preview=ok && cmd===F.ATTACK_SKILL
  let chance,ap
  if (preview) {
    assert.ok(g.previewSkill(a,b,c))
    chance=g.actionInfo(F.PROBABILITY)
    ap=unit(a,F.AP)
  }
  assert.equal(start ? g.startCampaign(a,b) : g.act(cmd,a,b,c),ok,'command '+steps)
  if (start) {
    events=[]
    stats={rolls:0,hits:0,morale:0}
  }
  if (fee) assert.equal(get(F.CREDITS),cash-fee)
  if (transfer) transfer()
  if (ok && cmd===F.INTERCEPT) {
    roster=range(get(F.ROSTER_COUNT)).map(i=>person(i,F.PERSON_ID))
    credit=Array(12).fill(0)
  }
  if (ok && cmd===F.JOB_ORDER && a===F.JOB_ACCEPT) contract()
  if (preview) {
    const primary=g.readGame(F.ACTION,0,F.EVENT)===F.SCATTERED ? 1 : 0
    assert.equal(g.readGame(F.ACTION,primary,F.PROBABILITY),chance)
    if (get(F.OUTCOME)===F.ONGOING) assert.equal(unit(a,F.AP),ap-4)
  }
  accounts()
  assert.equal(g.saveSize(),bytes)
  const actual=Buffer.from(g.memory.buffer,g.savePtr(),bytes)
  const expected=frames.subarray(offset,offset+bytes)
  if (!actual.equals(expected)) {
    const index=actual.findIndex((value,i)=>value!==expected[i])
    assert.fail('C++ / Wasm step '+steps+' byte '+index+': '+expected[index]+' vs '+actual[index])
  }
  if (!ok) assert.ok(expected.equals(previous),'rejection changed the state')
  if (ok && cmd===F.BUY_HULL) {
    // All personal records, inventories, studies, patients, job history and
    // RNG must be untouched. Only these six words and checksum can change.
    const delta=[]
    assert.equal(previous.length,bytes)
    for (let i=0;i<bytes-4;i+=4) {
      const diff=actual.readInt32LE(i)-previous.readInt32LE(i)
      if (diff) delta.push(diff)
    }
    assert.deepEqual(delta,a===F.SWIFT ? [-8,200,1000,800,1,1] : [-4,-500,1500,2000,-2,1])
    completed.push({...stats,events,cash:get(F.CREDITS)})
  }
  previous=expected
  offset+=bytes
  steps++
}
for (const line of tape) {
  const [label,...fields]=line.split(' '), numbers=fields.map(Number)
  if (label==='>') { command(numbers); continue }
  if (label==='queue') {
    assert.deepEqual(range(get(F.QUEUE_SIZE)).map(i=>g.readGame(F.QUEUE,i,F.ACTOR)),numbers)
    continue
  }
  const [section,...keys]=schema[label].split(' '), [id,...values]=numbers
  assert.deepEqual(keys.map(k=>g.readGame(F[section],id,F[k])),values,label+' at '+steps)
  if (label==='job') events.push(values[0])
  if (label==='action') action(id)
  if (label==='morale') morale(id)
}
assert.equal(offset,frames.length)
const hunt=[F.JOB_SIGNED,F.JOB_WON,F.JOB_SECURED,F.JOB_COMPLETED]
assert.deepEqual(completed,[
  {rolls:45,hits:14,morale:29,events:hunt,cash:1822},
  {rolls:61,hits:17,morale:26,events:[...hunt,F.JOB_SIGNED,F.JOB_COMPLETED],cash:160}
])
console.log('16A '+(standalone?'inline Wasm':'Wasm')+': '+steps+' frames ('+offset+' bytes), 106 actions, 31 hits, 55 morale checks, 2 ship purchases match C++')
