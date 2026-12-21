// Exercise the packed release, including a return to the ordinary field
// with identical world seed. No local storage, browser or debug API.
import {signedHunt31} from './patrol31.mjs'
import assert from 'node:assert/strict'
import {loadPage} from './packed.mjs'
const {game,F,read,snapshot}=loadPage(1440,900)
const tile=(id,k)=>game.readGame(F.TILE,id,k)
const cases=[
  [F.DECK,101,45661756],[F.DECK,102,3236309964],[F.DECK,0,42],[F.DECK,1,3456],
  ...[0,1,3,4,5,7].map(id=>[F.SURFACE,id,42]),
  ...[4,5,6,7].map(id=>[F.ASTEROID,id,42])]
let peak=0,frames=0,picked=0,missed=0
for(const [site,id,seed] of cases){
  assert.ok(game.startFormation(seed,site,id))
  const entry=game.readGame(F.UNIT,0,F.CELL)
  const cx=tile(entry,F.X),cz=tile(entry,F.Z)
  const draw=()=>game.draw(1440,900,cx,cz,16,.22,1,-1,0,0,0)
  const plain=draw()
  assert.equal(read(F.INFILTRATION),0)
  assert.ok(game.restartApproach(seed,site,id))
  assert.equal(read(F.INFILTRATION),1)
  assert.equal(read(F.DISTRICT_LAYOUT),19)
  const gallery=site===F.ASTEROID&&(id===5||id===6)
  const base=39*29,span=read(F.TILES)-base
  assert.ok(gallery?span>=3&&span<=6:span===0)
  assert.equal(read(F.CAMERA_FLOOR),gallery?1:-1)
  const selectable=i=>tile(i,F.EXPLORED)&&tile(i,F.DISTRICT_PART)!==F.LOT_VOID
  const save=snapshot()
  for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
    for(const [i,z] of [8,17,26,34,45,57,65,76,76.1,83,98,120,168].entries()){
      const view=[w,h,cx+(i<4?0:i%3===0?7:-4),cz+(i%2?4:-3),z,i*.615]
      const n=game.draw(...view,1.11,-1,0,0,i===5?1.32:0)
      frames++
      peak=Math.max(peak,n)
      assert.ok(n>0&&n<319990&&n%3===0&&game.opaqueCount()<=n,
        JSON.stringify({n,site,id,seed,view}))
      const projection=new Float32Array(game.memory.buffer,game.worldView(),48)
      assert.equal(projection[46],19)
      assert.equal(projection[47],1)
      if(i<4 && w===1440){
        for(let cell=0;cell<read(F.TILES);cell++){
          // A gallery can occlude the projected centre of a lower cell.
          if(gallery&&(cell===0||cell===base))assert.equal(game.setCameraFloor(tile(cell,F.STOREY)),1)
          const x=game.projectHex(cell,F.X,...view),y=game.projectHex(cell,F.Y,...view)
          if(x<0||y<0||x>=w||y>=h)continue
          const hit=game.pickObject(x,y,...view)
          if(selectable(cell)){
            assert.equal(hit,cell)
            picked++
          }else{
            // A foreground wall may project over an uncharted cell.
            assert.ok(hit===-1||selectable(hit))
            if(hit===-1)missed++
          }
        }
      }
    }
  }
  assert.deepEqual(snapshot(),save)
  assert.ok(game.restartBattle(seed,site,id))
  assert.equal(read(F.INFILTRATION),0)
  assert.equal(draw(),plain)
  assert.equal(new Float32Array(game.memory.buffer,game.worldView(),48)[46],19)
}
assert.ok(picked>0&&missed>0)
console.log('District views',frames,'picks',picked,'fog misses',missed,'peak vertices',peak)

// Follow the first bounty to a warehouse. Aim from the southern lane
// or slip away through the northern halls.
function flank(route) {
  const page=loadPage(1440,900,false,'',false,()=>13,new Map())
  const {game,F,$,read,advance,click}=page
  const get=(id,k)=>game.readGame(F.FLEET,id,k)
  const unit=(id,k)=>game.readGame(F.UNIT,id,k)
  const tile=(id,k)=>game.readGame(F.TILE,id,k)
  const nodes=parent=>[parent,...parent.children.flatMap(nodes)]
  function order(text){
    const button=nodes($('portJobs')).find(n=>n.onclick && n.innerHTML?.includes(text))
    assert.ok(button,text)
    button.onclick()
    page.paint()
  }
  click('firstPort')
  advance(64)
  click('dock')
  click('portOrders')
  order('Перехват')
  order('Принять заказ')
  assert.equal(game.readGame(F.JOB,-1,F.JOB_KIND),F.JOB_HUNT)
  click('portBack');click('leavePort')
  // Both routes below are tied to a particular layout. Resume the signed
  // pre-31 commission at the same berth, then fly the whole pursuit.
  signedHunt31(game,F,13)
  page.paint();click('dock');click('portOrders')
  order('Вылететь к цели')
  for(let n=0;n<550&&!$('boardingNotice').open;n++){
    if(get(0,F.FLEET_VISIBLE)===1&&get(-1,F.FLEET_TRACK)!==0)click('jobRoute')
    if(game.readGame(F.SHIP,0,F.PAUSED))click('pause')
    advance(1)
  }
  click('boardingStart')
  advance(25)
  assert.equal(read(F.SEED),2329596763)
  assert.equal(read(F.SITE),F.SURFACE)
  assert.equal(read(F.DISTRICT_LAYOUT),19)
  assert.equal(tile(route.at(-1),F.EXPLORED),0)
  for(const id of route){
    for(let i=0;i<14&&(read(F.ACTIVE)!==2||unit(2,F.AP)!==9);i++){
      assert.ok(game.act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE),0,0))
    }
    assert.equal(read(F.ACTIVE),2)
    assert.equal(tile(id,F.EXPLORED),1)
    assert.equal(game.previewPath(2,id),1)
    assert.equal(game.routeInfo(0,F.PATH_EXPOSURE),0)
    const ap=unit(2,F.AP)-game.routeInfo(0,F.PATH_AP)
    for(let i=1;i<=game.routeInfo(0,F.PATH_STEPS);i++){
      assert.equal(tile(game.routeInfo(i,F.PATH_CELL),F.EXPLORED),1)
    }
    assert.equal(game.act(F.MOVE,2,id,0),1)
    assert.equal(read(F.INFILTRATION),1)
    assert.equal(unit(2,F.CELL),id)
    assert.equal(unit(2,F.AP),ap)
  }
  assert.equal(unit(0,F.CELL),864)
  assert.equal(unit(1,F.CELL),863)
  assert.equal(read(F.ATTEMPTS),0)
  return {watch:unit(12,F.CELL),round:read(F.ROUND)}
}
assert.deepEqual(flank([944,985,988,990,992]),{watch:796,round:5})
assert.deepEqual(flank([747,671,594,598,520,405,248]),{watch:-1,round:7})
console.log('Both routes completed unnoticed in the first contract.')
