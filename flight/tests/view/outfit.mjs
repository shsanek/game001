// The same crew member in all frames. Shop, stow and fight through the
// normal campaign commands, with no manufactured gear or edited saves.
import {loadPage} from './packed.mjs'
import {renderFrame} from './render-frame.mjs'
import {portraitFrame,portraitSheet} from './portrait-frames.mjs'
import {readFileSync as file} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const {game:g,F,read,snapshot:save}=loadPage()
const act=(...args)=>assert.equal(g.act(...args),1,'command '+args)
const unit=(i,k)=>g.readGame(F.UNIT,i,k),item=(s,k)=>g.personItem(0,s,k)
const tile=(i,k)=>g.readGame(F.TILE,i,k)
const cell=i=>unit(i,F.CELL)
const load=bytes=>{
  new Uint8Array(g.memory.buffer,g.savePtr(),bytes.length).set(bytes)
  assert.ok(g.restore(bytes.length))
  assert.deepEqual(save(),bytes)
}
const hands=(slot=0,source=F.PERSON)=>portraitFrame(g,slot,source)
const stow=s=>act(F.STOW_ITEM,0,s,item(s,F.SERIAL))
const photos={},shots=new Set()
const names=['duplex','wave','lens','arc']
const sample=({name,from=cell(0),to=from,angle=1.12,time=-1})=>{
  if(shots.has(name))return
  const w=from===to?570:930,h=630,before=save()
  const x=(tile(from,F.X)+tile(to,F.X))/2,z=(tile(from,F.Z)+tile(to,F.Z))/2
  const dx=tile(to,F.X)-tile(from,F.X),dz=tile(to,F.Z)-tile(from,F.Z)
  if(from!==to)angle=-Math.atan2(dz,dx)+.23
  const zoom=from===to?366:Math.min(205,w/(Math.hypot(dx,dz)+2.45))
  const view=[w,h,x-.68*Math.sin(angle),z-.68*Math.cos(angle),zoom,angle]
  const draw=age=>g.draw(...view,3.8,-1,0,0,0,age)
  const data=n=>Buffer.from(new Uint8Array(g.memory.buffer,g.mesh(),16*n))
  const vertices=data(draw(time))
  if(time>0)assert.ok(!vertices.equals(data(draw(-1))))
  const count=draw(time)
  assert.ok(vertices.equals(data(count)))
  assert.deepEqual(save(),before)
  renderFrame(g,count,w,h,'outfit-'+name)
  shots.add(name)
  return vertices
}
const frames=()=>g.readGame(F.ACTION,0,F.SEQUENCE)===read(F.REVISION)
const info=k=>g.readGame(F.ACTION,0,k)
const damage=k=>g.readGame(F.DAMAGE,0,k)
const attacked=new Set(),missed=new Set()
function play(k){
  // Let pirates move normally. The founder walks to the nearest visible
  // opponent or the central deck and attempts the equipped action.
  for(let i=0;i<120&&!read(F.OUTCOME)&&cell(0)>=0;i++){
    let a=read(F.ACTIVE)
    if(a===0){
      const targets=[]
      for(let j=read(F.BATTLE_LIMIT);j<read(F.UNITS);j++)if(cell(j)>=0)targets.push(cell(j))
      const range=t=>g.hexDistance(cell(0),t)
      targets.sort((j,k)=>range(j)-range(k))
      if(!targets.length||!g.act(F.ATTACK,0,targets[0],0)){
        let best=cell(0),to=targets[0]??Math.floor(read(F.TILES)/2)
        for(let t=0;t<read(F.TILES);t++)
          if(g.hexDistance(t,to)<g.hexDistance(best,to)&&g.previewPath(0,t))best=t
        if(best!==cell(0))act(F.MOVE,0,best)
        else act(F.END_TURN,0)
      }
    }else act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,a,0,0)
    if(!frames()||info(F.EVENT)===F.SCATTERED)continue
    const from=info(F.FROM_CELL),to=info(F.TARGET),type=info(F.ACTION_TYPE)
    const arrival=type===F.CONTACT?.345:type===F.FOCUSED?.576:.388+Math.min(.21,.028*info(F.DISTANCE))
    const shot=(name,time)=>sample({name,time,from,to})
    if(info(F.ACTOR)===0){
      assert.equal(item(F.MODULE,F.KIND),k)
      const word=names[k]
      if(info(F.HIT))attacked.add(k)
      if(!info(F.HIT)&&info(F.VICTIM)>=0){
        missed.add(k)
        if(k===F.LENS)shot('miss',arrival+.077)
      }
      if((type!==F.CONTACT||k===F.ARC)&&info(F.VICTIM)>=0)
        shot('effect-'+word,type===F.CONTACT?.299:arrival-.072)
      if(type===F.CONTACT&&k===F.DUPLEX)shot('contact',.337)
    }
    if(info(F.VICTIM)!==0||!info(F.HIT))continue
    if(!damage(F.ARMOR_LOST)&&tile(from,F.VISIBLE)&&tile(to,F.VISIBLE))shot('unprotected',arrival+.117)
    if(damage(F.ARMOR_LOST)&&damage(F.ARMOR_AFTER)>0)shot('absorbed',arrival+.105)
    if(k===F.ARC&&unit(0,F.HEAD_ARMOR)>0&&unit(0,F.HEAD_ARMOR)<50)
      photos.worn??=hands(0,F.UNIT)
    if(k===F.ARC&&!unit(0,F.HEAD_ARMOR)&&!unit(0,F.BODY_ARMOR)&&cell(0)>=0){
      shot('break',arrival+.119)
      sample({name:'broken',angle:-.38})
      photos.broken??=hands(0,F.UNIT)
    }
  }
}
function begin(){
  g.start(42,F.GALAXY)
  act(F.SELECT,0);act(F.ADVANCE,250);act(F.PORT,1)
  for(const k of [F.COIL,F.ARC])act(F.BUY_CARGO,k+F.SUPPLY_COUNT,0,0)
  act(F.JOB_ORDER,F.JOB_ACCEPT,1)
  act(F.HIRE,0);act(F.HIRE,1);act(F.PORT)
  const goal=k=>Math.round(g.readGame(F.JOB,-1,k)*1000)
  act(F.COURSE,goal(F.JOB_X),goal(F.JOB_Z))
  act(F.ADVANCE,3600);act(F.PAUSE_FLIGHT);act(F.ADVANCE,3600)
}
// Four visible slots. Without a module there is no charge indicator.
// Every permutation of the two bag slots must preserve the same mesh.
const variants=new Map()
for(let mask=0;mask<1<<F.SLOT_COUNT;mask++){
  g.start(42,F.GALAXY)
  for(let s=0;s<F.SLOT_COUNT;s++)if(mask&(1<<s))stow(s)
  const before=save(),look=hands()
  assert.deepEqual(save(),before)
  const shown=mask&((1<<F.HELMET)|(1<<F.SUIT)|(1<<F.MODULE)|((mask&1<<F.MODULE)?0:1<<F.BATTERY))
  if(variants.has(shown))assert.deepEqual(look,variants.get(shown))
  else{
    for(const prior of variants.values())assert.ok(!look.data.equals(prior.data))
    variants.set(shown,look)
  }
}
assert.equal(variants.size,12)
begin()
const ready=save(),base=hands()
// Exercise the packed portrait cache with a stand-in for GPU readback.
let changes=0
const portrait=runInNewContext(file('web/outfit.js','utf8')+';outfitPortrait',{
  game:g,F,gpu:{portrait(slot,source){changes++;return hands(slot,source).data.toString('base64')}}
})
const url=(slot=0,battle=false)=>{
  const element={style:{}}
  portrait(element,slot,battle)
  return element.style.backgroundImage
}
const original=url()
stow(F.BACKUP);stow(F.SPARE)
assert.deepEqual(base,hands())
assert.equal(url(),original)
act(F.REORDER,0,2,0)
assert.deepEqual(base,hands(2))
assert.equal(url(2),original)
assert.equal(changes,1)
load(ready)
stow(F.BATTERY)
assert.notDeepEqual(base,hands())
assert.notEqual(original,url())
load(ready)
stow(F.HELMET)
photos.open=hands()
assert.notDeepEqual(base,photos.open)
assert.notEqual(url(),original)
act(F.INTERCEPT)
sample({name:'open'})
for(const k of [F.DUPLEX,F.LENS,F.COIL,F.ARC,F.EMPTY_GEAR]){
  load(ready)
  if(k===F.LENS)act(F.PREPARE,0,F.BACKUP,0)
  if(k===F.ARC||k===F.COIL)act(F.FIT_CARGO,0,F.MODULE,g.readGame(F.CARGO,k===F.ARC?1:0,F.SERIAL))
  if(k===F.EMPTY_GEAR)for(const s of [F.HELMET,F.SUIT,F.MODULE])stow(s)
  assert.equal(item(F.MODULE,F.KIND),k)
  const name=names[k]||'plain',shot=save()
  const look=photos[name]=hands()
  const image=url()
  if(k===F.LENS){
    stow(F.BATTERY)
    assert.notDeepEqual(look,hands())
    assert.notEqual(url(),image)
    load(shot)
  }
  act(F.INTERCEPT)
  assert.deepEqual(look,hands(0,F.UNIT))
  assert.equal(image,url(0,true))
  sample({name})
  const game=save()
  g.start(51,F.ORBIT)
  load(game)
  assert.deepEqual(look,hands(0,F.UNIT))
  play(k)
}
assert.equal(attacked.size,4)
assert.equal(missed.size,4)
for(const name of ['effect-duplex','effect-wave','effect-lens','effect-arc','miss','break','unprotected','absorbed','contact'])
  assert.ok(shots.has(name),name)
const gallery=['plain','open','duplex','wave','lens','arc','worn','broken'].map(k=>photos[k])
assert.equal(new Set(gallery.map(v=>v.data.toString('base64'))).size,gallery.length)
portraitSheet(gallery,4,320,'outfit-portraits')
// Distinguish the four modules together in a five-person formation.
load(ready)
act(F.PREPARE,1,F.BACKUP,0)
act(F.FIT_CARGO,2,F.MODULE,g.readGame(F.CARGO,0,F.SERIAL))
act(F.FIT_CARGO,3,F.MODULE,g.readGame(F.CARGO,1,F.SERIAL))
for(const owner of [3,4])for(const slot of owner===3?[F.HELMET]:[F.MODULE,F.SUIT,F.HELMET])
  act(F.STOW_ITEM,owner,slot,g.personItem(owner,slot,F.SERIAL))
act(F.INTERCEPT)
const team=[F.DUPLEX,F.LENS,F.COIL,F.ARC,F.EMPTY_GEAR]
const yaw=1.08,sin=Math.sin(yaw),cos=Math.cos(yaw)
const u=[],v=[]
for(const [id,k] of team.entries()){
  assert.equal(g.itemInfo(id,F.MODULE,F.KIND),k)
  const x=tile(cell(id),F.X),z=tile(cell(id),F.Z)
  u.push(x*cos-z*sin);v.push(x*sin+z*cos)
}
const span=a=>Math.max(...a)-Math.min(...a),middle=a=>Math.min(...a)+span(a)/2
const w=1200,h=820,du=middle(u),dv=middle(v)-.57
const zoom=Math.min(w/(span(u)+1.88),h/(span(v)*.78+2.09))
const n=g.draw(w,h,du*cos+dv*sin,dv*cos-du*sin,zoom,yaw,3.8,-1,0,0,0,-1)
renderFrame(g,n,w,h,'outfit-team')
shots.add('team')
// In-battle exchange, including a resumed, previously saved state.
g.start(42,F.TACTICAL)
const before=save(),initial=url(0,true),idle=hands(0,F.UNIT)
const held=sample({name:'swap-before'})
act(F.EQUIP,0,F.BACKUP,0)
const switched=sample({name:'swap-after'})
assert.ok(!held.equals(switched))
const after=save(),updated=url(0,true)
assert.notEqual(initial,updated)
assert.notDeepEqual(idle,hands(0,F.UNIT))
assert.deepEqual(photos.lens,hands(0,F.UNIT))
load(before)
assert.equal(initial,url(0,true))
load(after)
assert.equal(updated,url(0,true))
// Both the current item and the now stowed previous one remain in the
// save. Only the new lamp colour belongs on the founder's model.
function lamp(frame,rgb){
  for(let i=0;i<frame.length;i+=16){
    if(Math.abs(frame.readFloatLE(i))>.62||Math.abs(frame.readFloatLE(i+4))>.8)continue
    if(frame.readUInt32BE(i+12)===rgb*256+237)return true
  }
  return false
}
for(const [data,first,second] of [[held,0x21e5eb,0xc465ff],[switched,0xc465ff,0x21e5eb]]){
  assert.ok(lamp(data,first))
  assert.ok(!lamp(data,second))
}
console.log('Outfits: 64 slot masks, bag isolation, reorder, wear, four module hit/miss paths, reload,',shots.size,'field frames and eight portraits OK')
