import {signedHunt31} from './patrol31.mjs'
import {dock31} from './dock31.mjs'
// The Wasm embedded in the game and actual campaign routes only. Optional
// argument: a previous browser release, for already active battle saves.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadPage} from './packed.mjs'

const page=loadPage(), {F}=page
let game=page.game
const archive=process.argv.slice(2).find(arg=>arg.endsWith('.wasm'))
const prior=archive&&new WebAssembly.Instance(new WebAssembly.Module(readFileSync(archive))).exports
const read=key=>game.readGame(F.GAME,0,key), active=()=>read(F.ACTIVE)
const unit=(id,key)=>game.readGame(F.UNIT,id,key),cell=id=>unit(id,F.CELL)
const fleet=(id,key)=>game.readGame(F.FLEET,id,key),pending=()=>fleet(-1,F.FLEET_PENDING)
const action=key=>game.readGame(F.ACTION,0,key),loss=key=>game.readGame(F.DAMAGE,0,key)
const act=(...args)=>assert.equal(game.act(...args),1,'command '+args)
const data=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
const all=()=>Array.from({length:read(F.UNITS)-12},(_,i)=>i+12)
const specialMask=(1<<F.MINE_CHIP)|(1<<F.PORT_HAUL)|(1<<F.DECK_TRIP)
let reloads=0
function reload(bytes=data()){
  game=page.game
  game.start(73,F.ORBIT)
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
  assert.equal(game.restoreCampaign(bytes.length,F.GALAXY),bytes[4])
  assert.deepEqual(data(),bytes)
  reloads++
}
function tick(){
  if(game.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT)
  act(F.ADVANCE,3600)
}
function encounter(seed,id,optional=false){
  assert.ok(game.startCampaign(seed,F.START_SETTLERS))
  if(game===page.game)assert.equal(read(F.GROUPS),15)
  let route
  if(id===1&&game===page.game){
    signedHunt31(game,F,seed)
    assert.equal(game.readGame(F.JOB,-1,F.JOB_TARGET)&255,id)
    route=[F.JOB_X,F.JOB_Z].map(k=>game.readGame(F.JOB,-1,k))
  }else if(id===1){
    act(F.SELECT,0)
    for(let i=0;i<20&&game.readGame(F.SHIP,0,F.UNDERWAY);i++)tick()
    act(F.PORT,1)
    const hunt=k=>game.readGame(F.JOB,F.JOB_HUNT,k)
    assert.equal(hunt(F.JOB_TARGET)&255,id)
    route=[F.JOB_X,F.JOB_Z].map(hunt)
    act(F.JOB_ORDER,F.JOB_ACCEPT,hunt(F.JOB_ID))
    act(F.PORT)
  }else if(id===12){
    // Outlying port in world zero, approached from the default spawn.
    route=[11.13,54.82]
  }else route=[F.FLEET_BEACON_X,F.FLEET_BEACON_Z].map(k=>fleet(id,k))
  act(F.COURSE,...route.map(x=>Math.round(x*1e3)))
  for(let n=0;n<64&&pending()<0;n++){
    if(fleet(id,F.FLEET_VISIBLE)===1&&fleet(-1,F.FLEET_TRACK)!==id)act(F.PURSUE,id)
    tick()
  }
  if(optional&&pending()!==id)return null
  assert.equal(pending(),id)
  const info=[fleet(id,F.FLEET_SIZE),fleet(id,F.FLEET_REWARD)]
  const local=fleet(-1,F.FLEET_SPECIALIST)
  if(game===page.game)reload()
  dock31(game,F)
  return {info,local}
}
function step(){
  const id=active()
  if(read(F.AUTOMATIC))return act(F.AUTO_STEP,id)
  if(read(F.INFILTRATION)===1){
    const target=[12,13].find(i=>cell(i)>=0&&game.previewAttack(id,cell(i)))
    if(target>=0)return act(F.ATTACK,id,cell(target))
  }else if(unit(id,F.COMBAT_ROLE)===F.ROLE_GUARD&&!unit(id,F.GUARDING)&&
           game.previewSkill(id,cell(id),F.GUARD_WALL))
    return act(F.ATTACK_SKILL,id,cell(id),F.GUARD_WALL)
  act(F.END_TURN,id)
}
function hidden(){
  for(const id of all())if(cell(id)<0&&unit(id,F.HP)>0){
    assert.equal(unit(id,F.FOE_ROLE),-1)
    assert.equal(unit(id,F.AVAILABLE_ACTIONS)&specialMask,0)
    assert.equal(game.previewAttack(id,cell(0)),0)
  }
}
function visual(actor,rgb){
  const before=data(),at=k=>game.readGame(F.TILE,cell(actor),k)
  assert.ok(game.drawPortrait(actor,F.UNIT)>400)
  for(const angle of [0,.9,-2.1]){
    const n=game.draw(1440,900,at(F.X),at(F.Z),98,angle,1.3,-1,0,0,0,-1)
    assert.ok(n>game.opaqueCount()&&n<319990)
    const vertices=new Uint32Array(game.memory.buffer,game.mesh(),game.opaqueCount()*4)
    let lit=0
    for(let i=3;i<vertices.length;i+=4)if(vertices[i]===rgb)lit++
    assert.ok(lit>24,'Missing silhouette '+actor)
  }
  assert.deepEqual(data(),before)
}
function exercise(seed,id,site,role,skill,color,pattern){
  let old
  if(prior){
    game=prior
    old=encounter(seed,id).info
    for(let i=0;i<85&&!read(F.OUTCOME);i++)step()
    const saved=data()
    reload(saved)
    for(const n of all())assert.ok(unit(n,F.FOE_ROLE)<F.RAIDER_MINER)
    assert.ok(game.voyageAuto())
    reload()
  }
  const {local,info}=encounter(seed,id)
  if(old)assert.deepEqual(info,old)
  assert.equal(read(F.SITE),site)
  assert.equal(local,role)
  assert.equal(read(F.QUEUE_SIZE),info[0]+12)
  reload()
  let spotted=false,hit=false
  for(let i=0;i<160&&!read(F.OUTCOME);i++){
    hidden()
    const seen=all().filter(n=>unit(n,F.FOE_ROLE)===role)
    assert.ok(seen.length<=1)
    if(seen.length&&!spotted){
      visual(seen[0],color)
      assert.equal(unit(seen[0],F.AVAILABLE_ACTIONS)&specialMask,1<<skill)
      spotted=true
    }
    const actor=active(),dst=read(F.AUTO_DESTINATION)
    if(unit(actor,F.FOE_ROLE)!==role||dst<0||!game.previewAttack(actor,dst)||game.actionInfo(F.ACTION_TYPE)!==skill){
      step();continue
    }
    const checkpoint=data()
    const target=game.actionInfo(F.VICTIM),hp=unit(target,F.HP),body=unit(target,F.BODY_ARMOR)
    const protection=unit(target,F.PROTECTION)
    const [ap,fatigue,charge]=[F.AP,F.FATIGUE,F.CHARGES].map(k=>unit(actor,k))
    const [cost,strain,chance,landing]=[F.VALUE,F.EXTRA,F.PROBABILITY,F.PUSH_CELL].map(game.actionInfo)
    assert.equal(game.previewAttack(actor,dst),1)
    assert.deepEqual(data(),checkpoint)
    step()
    const resolved=data()
    reload(checkpoint)
    step()
    assert.deepEqual(data(),resolved)
    reload(resolved)
    assert.equal(action(F.ACTION_TYPE),skill)
    assert.equal(action(F.HIT),1)
    assert.equal(action(F.PROBABILITY),chance)
    assert.equal(unit(actor,F.AP),ap-cost)
    assert.equal(unit(actor,F.FATIGUE),fatigue+strain)
    assert.equal(unit(actor,F.CHARGES),charge-(skill===F.DECK_TRIP))
    if(skill===F.MINE_CHIP){
      assert.ok(body>=30)
      assert.equal(loss(F.CRITICAL),0)
      assert.equal(loss(F.ARMOR_PERCENT),180)
      assert.equal(loss(F.ARMOR_LOST),body-unit(target,F.BODY_ARMOR))
      assert.ok(loss(F.ARMOR_LOST)>0)
    }else if(skill===F.PORT_HAUL){
      assert.equal(game.hexDistance(cell(actor),dst),2)
      assert.equal(game.hexDistance(cell(actor),cell(target)),1)
      assert.equal(action(F.PUSH_CELL),landing)
      assert.equal(cell(target),landing)
      assert.equal(unit(target,F.HP),hp)
      assert.equal(unit(target,F.BODY_ARMOR),body)
    }else{
      assert.equal(action(F.STANCE_BROKEN),F.GUARD_WALL)
      assert.equal(protection,30)
      assert.equal(unit(target,F.GUARDING),0)
      assert.equal(unit(target,F.PROTECTION),15)
      assert.equal(action(F.DEFENDER_FATIGUE),13)
    }
    console.log('World',seed,'site',site,'role',role,'skill',skill,'round',read(F.ROUND),
      'actor',actor,'target',target,'hex',dst+1,'now',cell(target)+1,'HP',hp,unit(target,F.HP),
      'body',body,unit(target,F.BODY_ARMOR),'group',info)
    for(let n=0;n<45&&read(F.AUTOMATIC);n++)step()
    const after=data()
    const storage=new Map([['astera.stellar',after.toString('base64')]])
    const resumed=loadPage(612,672,true,'',false,()=>42,storage)
    resumed.click('results')
    assert.match(resumed.$('battleLog').innerHTML,pattern)
    assert.deepEqual(resumed.snapshot(),after)
    hit=true
    break
  }
  assert.ok(spotted&&hit)
  assert.ok(game.voyageAuto())
  reload()
  const result=read(F.OUTCOME)
  assert.ok(result)
  act(F.RETURN_CREW)
  assert.equal(fleet(id,F.FLEET_RESULT),result)
  reload()
}
exercise(8,7,F.ASTEROID,F.RAIDER_MINER,F.MINE_CHIP,0xed50dfff,/Скол · Проходчик/)
exercise(23,1,F.SURFACE,F.RAIDER_STEVEDORE,F.PORT_HAUL,0xed567aff,/Стяжка · Стивидор.*Притянут на гекс/)
// World 84 reaches the electrician's first successful disruption after docking.
exercise(84,7,F.DECK,F.RAIDER_ELECTRICIAN,F.DECK_TRIP,0xedffef76,/Размыкание · Бортэлектрик.*Снят «Заслон»/)
const {local,info}=encounter(0,12)
assert.equal(local,F.RAIDER_ELECTRICIAN)
assert.equal(info[0],4)
// A stalemate must roll back all orders. Passing the opening turn
// changes the initiative sequence and lets this fight resolve.
assert.equal(active(),9)
const initial=data()
assert.equal(game.voyageAuto(),0)
assert.deepEqual(data(),initial)
act(F.END_TURN,active())
assert.ok(game.voyageAuto())
assert.equal(read(F.OUTCOME),F.VICTORY)
reload()
assert.equal(unit(15,F.FOE_ROLE),local)
assert.equal(all().slice(0,info[0]).reduce((sum,id)=>sum+unit(id,F.FOE_XP),0),info[1])
for(const type of [F.MOD_COMB,F.MOD_GLINT,F.MOD_TICK])
  assert.equal(game.readGame(F.CATALOG,type,F.ACTION_MASK)&specialMask,0)
console.log('Inhabitants OK including patrol 12, reloads',reloads,prior?'with legacy saves':'')

// Optional paired autoplay on the same watch routes. The first contact
// may be another group. Exclude these routes on both sides of the test.
if(process.argv.includes('--series')){
  const counts={}
  for(let seed=0;seed<128;seed++){
    let quote
    for(const instance of prior?[prior,page.game]:[page.game]){
      game=instance
      const arrival=encounter(seed,7,true)
      const route=arrival&&[read(F.SITE),...arrival.info]
      if(quote!==undefined)assert.deepEqual(route,quote)
      quote=route
      if(!arrival)continue
      const key=(read(F.SITE)===F.DECK?'deck':'mine')+(instance===prior?' previous':' current')
      const row=counts[key]??={met:0,won:0,losses:0}
      row.met++
      assert.ok(game.voyageAuto(),'world '+seed)
      row.won+=read(F.OUTCOME)===F.VICTORY
      if(instance===page.game)reload()
      act(F.RETURN_CREW)
      row.losses+=12-read(F.ROSTER_COUNT)
      if(instance===page.game)reload()
    }
  }
  console.log(counts)
}
