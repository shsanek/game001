// Inspect the public geometry of the packed browser release, including a
// normal campaign encounter. No private board access or fixture writes.
import assert from 'node:assert/strict'
import {loadPage,store} from './packed.mjs'

const p=loadPage(1440,900,true,'',true)
p.click('titleTraining')
const {F}=p
const unit=(page,id,key)=>page.game.readGame(F.UNIT,id,key)
const cell=(page,id)=>unit(page,id,F.CELL)
const tile=(page,id,key)=>page.game.readGame(F.TILE,id,key)
const all=page=>Array.from({length:page.read(F.UNITS)},(_,i)=>i)
const wearer=(page,role)=>all(page).find(i=>unit(page,i,F.COMBAT_ROLE)===role)
function frame(page,view=page.view()){
  const {game:g}=page
  const before=page.snapshot()
  const n=g.draw(...view,1.22,-1,0,0,0,-1)
  assert.ok(n>g.opaqueCount()&&n<319990)
  assert.deepEqual(page.snapshot(),before)
  const xyz=new Float32Array(g.memory.buffer,g.mesh(),4*g.opaqueCount()).slice()
  const color=new Uint32Array(xyz.buffer)
  function points(rgb){
    const hits=[]
    for(let i=0;i<xyz.length;i+=4)
      if(color[i+3]===rgb)hits.push([(xyz[i]+1)*view[0]/2,(1-xyz[i+1])*view[1]/2])
    return hits
  }
  return points
}
// Opaque ABGR, material 237 for equipment and 239 for tactical guides.
const lamp=new Map([[F.ROLE_GUARD,0xedcedd68],[F.ROLE_REACH,0xedffb3cf],
                    [F.ROLE_CLOSE,0xed79adff],[F.ROLE_RANGED,0xedffca82]])
const activeCrest=0xefbce85b,viaRing=0xefff8ec1
function centre(page,id,view){
  return [F.X,F.Y].map(axis=>page.game.projectHex(id,axis,...view))
}
for(const angle of [-.21,1.7,-2.5]){
  // Keep the entire board in frame. A concealed unit cannot add a uniform
  // or role light even when the camera happens to cover its spawn point.
  const view=[2560,2048,0,0,32,angle]
  const points=frame(p,view)
  for(const [role,color] of lamp){
    const visible=all(p).filter(i=>unit(p,i,F.COMBAT_ROLE)===role)
    assert.ok(visible.length)
    const lights=points(color)
    for(const id of visible){
      const [x,y]=centre(p,cell(p,id),view)
      assert.ok(lights.some(([u,v])=>Math.abs(u-x)<.9*view[4]&&Math.abs(v-y+.74*view[4])<.77*view[4]),'Missing role '+id)
    }
    for(const [u,v] of lights){
      assert.ok(visible.some(id=>{
        const [x,y]=centre(p,cell(p,id),view)
        return Math.hypot(u-x,v-y+.74*view[4])<1.53*view[4]
      }),'Unattributed role light')
    }
  }
  assert.equal(points(activeCrest).length,0)
}
const before=frame(p)
p.key('Digit2')
assert.equal(frame(p)(activeCrest).length,0)
p.key('Enter')
assert.equal(unit(p,0,F.PROTECTION),30)
const covered=all(p).filter(i=>unit(p,i,F.GUARD_SOURCE)===0)
assert.ok(covered.length>1)
assert.equal(frame(p)(activeCrest).length,12*covered.length)
p.click('inHand')
p.click('equipModule')
const after=frame(p)
assert.equal(unit(p,0,F.COMBAT_ROLE),F.ROLE_CLOSE)
assert.equal(after(activeCrest).length,0)
assert.equal(unit(p,1,F.PROTECTION),5)
assert.ok(after(lamp.get(F.ROLE_GUARD)).length<before(lamp.get(F.ROLE_GUARD)).length)
assert.ok(after(lamp.get(F.ROLE_CLOSE)).length>before(lamp.get(F.ROLE_CLOSE)).length)

store.clear()
const source=loadPage(),g=source.game
function turn(round,id){
  for(let i=0;source.read(F.ROUND)!==round||source.read(F.ACTIVE)!==id;i++){
    assert.ok(i<120)
    assert.ok(g.act(source.read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,source.read(F.ACTIVE),0,0))
  }
}
function fly(){
  if(g.readGame(F.SHIP,0,F.PAUSED))g.act(F.PAUSE_FLIGHT,0,0,0)
  assert.ok(g.act(F.ADVANCE,3600,0,0))
}
assert.ok(g.startCampaign(42,F.START_SETTLERS))
assert.ok(g.act(F.SELECT,0,0,0))
for(let n=0;g.readGame(F.SHIP,0,F.UNDERWAY);n++){assert.ok(n<5);fly()}
assert.ok(g.act(F.DESCEND)&&g.act(F.PURSUE,0))
for(let n=0;g.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;n++){assert.ok(n<5);fly()}
assert.ok(g.act(F.INTERCEPT))
const guard=wearer(source,F.ROLE_GUARD),pike=wearer(source,F.ROLE_REACH)
turn(2,guard)
const via=cell(source,guard)
assert.ok(g.act(F.ATTACK_SKILL,guard,via,F.GUARD_WALL))
turn(3,pike)
const foe=all(source).find(i=>i>=source.read(F.BATTLE_LIMIT)&&cell(source,i)>=0&&
  tile(source,cell(source,i),F.VISIBLE)&&g.hexDistance(cell(source,pike),cell(source,i))===2)
assert.ok(foe>=0)
store.set('astera.stellar',source.snapshot().toString('base64'))
const fight=loadPage(612,672,true)
function hover(id){
  fight.$('queue').onpointerover({target:{closest:()=>({dataset:{unit:id}})}})
  fight.paint()
}
function bridge(page,view=page.view()){
  assert.equal(page.game.actionInfo(F.REACH_CELL),via)
  const ring=frame(page,view)(viaRing)
  assert.equal(ring.length,36)
  const target=centre(page,via,view)
  for(const k of [0,1]){
    const mean=ring.reduce((sum,p)=>sum+p[k],0)/ring.length
    assert.ok(Math.abs(mean-target[k])<.05*view[4],'Misplaced intermediate hex')
  }
}
fight.key('Digit1')
hover(foe)
bridge(fight)
hover(pike)
assert.equal(frame(fight)(viaRing).length,0)
hover(foe)
fight.key('KeyN')
assert.equal(fight.read(F.SELECTED),cell(fight,foe))
hover(guard)
bridge(fight)
const restored=loadPage(1440,900,true)
for(const angle of [-.74,0,1.19,3.55])
  bridge(restored,[1440,900,tile(restored,via,F.X),tile(restored,via,F.Z),114,angle])
restored.key('Escape')
assert.equal(frame(restored)(viaRing).length,0)
console.log('Role art · four rigs, field visibility, protection, swap, hover, pin, reload, rotation and cancel OK')
