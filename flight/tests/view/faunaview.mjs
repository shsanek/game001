// Feed actual campaign actions to the packed renderer. No edits to saves,
// simulated combat records or alternate model path.
import {loadPage} from './packed.mjs'
import {portraitFrame,portraitSheet} from './portrait-frames.mjs'
import {renderFrame} from './render-frame.mjs'
import {runInNewContext} from 'node:vm'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {game:g,read,F,snapshot}=loadPage()
const script=readFileSync('dist/index.html','utf8')
const outfit=readFileSync('web/outfit.js','utf8')
assert.ok(script.includes(outfit))
let cacheMisses=0
const portrait=runInNewContext(outfit+';outfitPortrait',{
  game:g,F,gpu:{portrait(id,source){
    cacheMisses++
    return portraitFrame(g,id,source).data.toString('base64')
  }}
})
const icon={style:{}}
const unit=(i,k)=>g.readGame(F.UNIT,i,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const log=k=>g.readGame(F.LOG,0,k),active=()=>read(F.ACTIVE),action=(k,i=0)=>g.readGame(F.ACTION,i,k)
const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1)
const cell=i=>unit(i,F.CELL),species=i=>unit(i,F.SPECIES)
const actors=Array.from({length:6},(_,k)=>k+12)
const kinds=['','sparkpaw','shellback','needlebloom']
const seen=new Set(),faces=new Map(),steps=new Set()
let samples=0,peak=0,hidden=0,countBattles=0
function draw(cam,age=-1,path=[]){
  const n=g.draw(...cam,1,-1,0,0,0,age,path.length,...path)
  assert.ok(n>0&&n<319990&&n%3===0&&g.opaqueCount()<n)
  peak=Math.max(peak,n)
  samples++
  return n
}
function frame(name,cam,age=-1,path=[]){
  if(seen.has(name))return
  const before=snapshot()
  const n=draw(cam,age,path)
  const data=Buffer.from(new Uint8Array(g.memory.buffer,g.mesh(),n*16))
  assert.equal(draw(cam,age,path),n)
  assert.ok(data.equals(Buffer.from(g.memory.buffer,g.mesh(),n*16)))
  renderFrame(g,n,cam[0],cam[1],'fauna-'+name)
  assert.deepEqual(snapshot(),before)
  seen.add(name)
}
const angle=(a,b)=>Math.atan2(tile(b,F.X)-tile(a,F.X),tile(b,F.Z)-tile(a,F.Z))
function camera(ids,zoom,yaw,rise=.65,w=880,h=580){
  const at=k=>ids.reduce((sum,id)=>sum+tile(id,k),0)/ids.length
  const shift=rise+.801*at(F.Y)
  return [w,h,at(F.X)-shift*Math.sin(yaw),at(F.Z)-shift*Math.cos(yaw),zoom,yaw]
}
function inspect(id){
  const kind=species(id),key=kinds[kind]
  if(faces.has(kind))return
  const hex=cell(id)
  const crew=Array.from({length:read(F.CREW_COUNT)},(_,i)=>cell(i)).filter(i=>i>=0)
  crew.sort((a,b)=>g.hexDistance(a,hex)-g.hexDistance(b,hex))
  const yaw=angle(hex,crew[0])+.96
  const before=snapshot()
  const image=portraitFrame(g,id,F.UNIT)
  assert.equal(new Float32Array(g.memory.buffer,g.worldView(),48)[47],0)
  portrait(icon,id,true)
  const expected='url("'+image.data.toString('base64')+'")'
  assert.equal(icon.style.backgroundImage,expected)
  portrait(icon,id,true)
  assert.equal(icon.style.backgroundImage,expected)
  assert.ok(image.solid>800&&image.solid<10000)
  assert.deepEqual(image,portraitFrame(g,id,F.UNIT))
  faces.set(kind,image)
  frame(key,camera([hex],231,yaw,.74))
  frame(key+'-field',camera([hex,crew[0]],54,.18,.61,1024,654))
  assert.deepEqual(snapshot(),before)
}
function stride(actor,path){
  const kind=species(actor),key=kinds[kind]
  if(steps.has(kind)||!path.length||cell(actor)<0)return
  const first=path[0],next=path[1]??cell(actor)
  const duration=g.actionDuration(path.length,...path)
  if(duration<.959||[...path,cell(actor)].some(id=>!tile(id,F.VISIBLE)))return
  const yaw=angle(first,next)+1.15
  const cam=camera([...path,cell(actor)],Math.min(157,620/(1.732*path.length+2.3)),yaw,.66)
  const before=snapshot()
  const mesh=t=>Buffer.from(new Uint8Array(g.memory.buffer,g.mesh(),draw(cam,t,path)*16))
  const idle=mesh(-1)
  assert.ok(mesh(duration).equals(idle))
  assert.ok(!mesh(.431).equals(mesh(.612)))
  for(let i=0;i<32;i++)draw(cam,i*duration/32,path)
  frame(key+'-step',camera([first,next],157,yaw,.66),.39,path)
  steps.add(kind)
  assert.deepEqual(snapshot(),before)
}
function actionFrame(){
  if(action(F.SEQUENCE)!==read(F.REVISION))return
  const i=action(F.EVENT)===F.SCATTERED?1:0
  const a=k=>action(k,i)
  const actor=a(F.ACTOR),victim=a(F.VICTIM),from=a(F.FROM_CELL),to=a(F.TARGET)
  if(cell(actor)<0||victim<0||!tile(to,F.VISIBLE)||!tile(from,F.VISIBLE))return
  const kind=species(actor),prey=species(victim)
  const near=a(F.ACTION_TYPE)===F.CONTACT
  const arrival=near?.345:.388+Math.min(.21,.028*a(F.DISTANCE))
  const yaw=angle(from,to)-1.21
  const cam=camera([from,to],near?159:Math.min(127,820/(1.732*g.hexDistance(from,to)+3.42)),yaw,.79)
  if(kind){
    if(near){
      frame(kinds[kind]+'-contact',cam,.328)
      if(!a(F.HIT))frame('evade',cam,.391)
    }else{
      frame('needles',cam,(.256+arrival)*.5)
      if(!a(F.HIT))frame('miss',cam,arrival+.092)
    }
  }
  if(prey&&a(F.HIT)){
    const dead=g.readGame(F.DAMAGE,i,F.HP_AFTER)===0
    const name=kinds[prey]+(dead?'-fall':'-hit')
    frame(name,camera([to],176,angle(to,from)+.91,.73),arrival+(dead?.267:.107))
  }
}
// Branch at a legal departure and rewind it to keep the main set of
// snapshots reproducible. The core decides if a reaction interrupts it.
function reaction(actor){
  if(seen.has('reaction')||!unit(actor,F.CONTROL_COUNT))return
  const from=cell(actor)
  for(let i=0;i<6;i++){
    const to=g.neighbor(from,i)
    if(to<0||!g.previewPath(actor,to)||!g.reactionRisk())continue
    const saved=snapshot()
    send(F.MOVE,actor,to)
    const source=action(F.ACTOR)
    if(action(F.EVENT)===F.REACTED&&cell(source)>=0&&species(source)){
      const path=cell(actor)===to?[from]:[]
      frame('reaction',camera([cell(source),from],155,angle(cell(source),from)-1.21,.77),.328,path)
    }
    restore(saved)
    break
  }
}
function restore(bytes){
  new Uint8Array(g.memory.buffer,g.savePtr(),bytes.length).set(bytes)
  assert.ok(g.restore(bytes.length))
  assert.deepEqual(snapshot(),bytes)
}
function groupView(){
  if(seen.has('pack'))return
  const visible=actors.filter(id=>cell(id)>=0&&species(id))
  if(visible.length<4||new Set(visible.map(species)).size<2)return
  const crew=Array.from({length:read(F.CREW_COUNT)},(_,i)=>i)
  const ids=visible.concat(crew).map(cell).filter(i=>i>=0)
  frame('pack',camera(ids,52,.16,.63,1280,790))
  frame('distant',camera(ids,25,.16,.63,612,672))
  const before=snapshot()
  for(const [w,h] of [[612,672],[1440,900],[3840,2160],[3900,620]]){
    for(const scale of [11,25,48,76,77,132,205]){
      for(let j=0;j<6;j++){
        const cam=camera(ids,scale,j*Math.PI/3,.63,w,h)
        const n=draw(cam)
        const data=new Float32Array(g.memory.buffer,g.mesh(),4*n)
        for(let i=0;i<n;i+=113)assert.ok(Number.isFinite(data[i*4])&&
          Number.isFinite(data[i*4+1])&&data[i*4+2]>=0&&data[i*4+2]<=1)
      }
    }
  }
  assert.deepEqual(snapshot(),before)
}
function battle(){
  countBattles++
  for(let j=0;j<93&&!read(F.OUTCOME);j++){
    const actor=active(),from=cell(actor),kind=species(actor)
    const paths=[]
    if(kind&&from<0){
      assert.equal(g.drawPortrait(actor,F.UNIT),0)
      portrait(icon,actor,true)
      assert.equal(icon.style.backgroundImage,'none')
      hidden++
    }
    for(const id of actors)if(cell(id)>=0&&species(id))inspect(id)
    groupView()
    if(read(F.AUTOMATIC)){
      const dest=read(F.AUTO_DESTINATION)
      if(dest>=0&&from>=0&&g.previewPath(actor,dest))
        for(let k=0;k<g.routeInfo(0,F.PATH_STEPS);k++)paths.push(g.routeInfo(k,F.PATH_CELL))
      send(F.AUTO_STEP,actor)
    }else{
      reaction(actor)
      const target=actors.find(k=>cell(k)>=0&&g.previewAttack(actor,cell(k)))
      if(target)send(F.ATTACK,actor,cell(target))
      else send(F.END_TURN,actor)
    }
    if(kind&&from!==cell(actor)&&log(F.EVENT)===F.MOVED)stride(actor,paths)
    actionFrame()
    if(j%5===0){
      const before=snapshot()
      const cam=camera([Math.floor(read(F.TILES)/2)],j%2?13:24,.123*j,0,1440,900)
      draw(cam,.34)
      draw(cam,.62)
      assert.deepEqual(snapshot(),before)
    }
  }
}
g.start(42,F.GALAXY)
send(F.SELECT,0)
send(F.ADVANCE,3600)
send(F.DESCEND)
const home=snapshot()
for(let i=0;i<8;i++){
  restore(home)
  send(F.PURSUE,i)
  send(F.PAUSE_FLIGHT)
  send(F.ADVANCE,3600)
  send(F.INTERCEPT)
  battle()
}
assert.ok(hidden>0)
assert.equal(faces.size,3)
assert.equal(cacheMisses,3)
assert.equal(steps.size,3)
for(const name of kinds.slice(1))for(const suffix of ['-contact','-fall','-hit'])
  assert.ok(seen.has(name+suffix),name+suffix)
for(const name of ['pack','distant','reaction','needles','miss'])assert.ok(seen.has(name),name)
const portraits=Array.from({length:3},(_,i)=>faces.get(i+1))
assert.equal(new Set(portraits.map(p=>p.data.toString('base64'))).size,3)
portraitSheet(portraits,3,384,'fauna-portraits')
console.log('Wildlife: '+countBattles+' battles, '+hidden+' hidden turns, '+samples+
  ' samples, peak '+peak+'/320000 vertices, '+seen.size+' field frames, three portraits')
console.log([...seen].join(' '))

// Optional performance sweep. Only time Wasm geometry generation, keeping
// snapshot copies, AI decisions and off-screen readback out of the samples.
if(process.argv.includes('--stress')){
  const climates=new Set(),timings=[]
  let battles=0,maxMesh=0
  for(const seed of [42,1,7,0xffffffff]){
    for(const planet of [0,1,3,4,5,7]){
      g.start(seed,F.GALAXY)
      g.act(F.SELECT,planet)
      for(let j=0;j<20&&!read(F.CAN_DESCEND)&&read(F.ROSTER_COUNT);j++){
        if(g.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
          send(F.INTERCEPT)
          assert.ok(g.voyageAuto())
          send(F.RETURN_CREW)
        }else if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
        else send(F.ADVANCE,3600)
      }
      if(!g.act(F.DESCEND))continue
      const climate=read(F.GROUND_KIND)
      const arrival=snapshot()
      for(const pack of [2,6,7]){
        restore(arrival)
        send(F.PURSUE,pack)
        send(F.PAUSE_FLIGHT)
        send(F.ADVANCE,3600)
        send(F.INTERCEPT)
        for(let j=0;j<64&&!read(F.OUTCOME);j++){
          send(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,active())
          const visible=actors.filter(id=>cell(id)>=0&&species(id))
          if(!visible.length||j%3)continue
          const before=snapshot()
          for(const [w,h,zoom] of [[612,672,36],[1440,900,59],[3840,2160,77],[1440,900,23]]){
            const cam=camera(visible.map(cell),zoom,j*.13,.68,w,h)
            const start=performance.now()
            const count=g.draw(...cam,1,-1,0,0,0,.33)
            timings.push(performance.now()-start)
            maxMesh=Math.max(maxMesh,count)
            assert.ok(count%3===0&&count>0&&count<319990&&g.opaqueCount()<count)
          }
          assert.deepEqual(before,snapshot())
          climates.add(climate)
        }
        battles++
      }
    }
  }
  assert.equal(climates.size,6)
  timings.sort((a,b)=>a-b)
  const percentile=q=>timings[Math.floor(q*timings.length)].toFixed(2)
  console.log('Wildlife Wasm: '+battles+' battles, '+climates.size+' climates, '+timings.length+
    ' draws, peak '+maxMesh+' vertices, median '+percentile(.5)+' ms, p95 '+percentile(.95)+' ms')
}
