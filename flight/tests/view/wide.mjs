import {loadPage,store} from './packed.mjs'
import assert from 'node:assert/strict'

// Use the actual handlers for practice, entry shots, saves and turn following.
for(const [w,h] of [[612,672],[1440,900]]){
  store.clear()
  const p=loadPage(w,h)
  const {game,F,$,click,key,read,paint,view,advance,snapshot}=p
  click('training')
  assert.equal(read(F.COLUMNS),39)
  assert.equal(read(F.ROWS),29)
  assert.equal(read(F.TILES),1131)
  assert.equal($('mapName').textContent,'Планета Альта')
  const near=view()[4]
  const pilot=i=>game.readGame(F.UNIT,i,F.CELL)
  const centre=id=>[F.X,F.Y].map(axis=>game.projectHex(id,axis,...view()))
  const before=snapshot()
  for(let i=0;i<read(F.CREW_COUNT);i++){
    const [u,v]=centre(pilot(i))
    assert.ok(u>50&&u<w-50&&v>150&&v<h-192)
  }
  click('home')
  paint()
  const explored=id=>game.readGame(F.TILE,id,F.EXPLORED)&&game.readGame(F.TILE,id,F.DISTRICT_PART)!==F.LOT_VOID
  // Home fits the explored area, even when it occupies only a fraction of the district.
  const scale=w===612?17.59623:25.96229
  assert.ok(Math.abs(view()[4]-scale)<.001)
  assert.equal(Array.from({length:1131},(_,id)=>id).filter(explored).length,134)
  for(let id=0;id<1131;id++){
    if(!explored(id))continue
    const [u,v]=centre(id)
    assert.ok(u>8&&u<w-8&&v>(w===612?127:150)&&v<h-(w===612?173:202))
    assert.equal(game.pickObject(u,v,...view()),id)
  }
  key('Home')
  paint()
  assert.ok(Math.abs(view()[4]-near)<.001)
  for(let i=0;i<35;i++)key('ArrowLeft')
  paint()
  assert.equal($('followTurn').hidden,false)
  click('followTurn')
  paint()
  assert.equal($('followTurn').hidden,true)
  key('KeyE')
  advance(9)
  assert.ok(view()[5]>.4)
  const wheel={clientX:w*.55,clientY:h*.48,deltaY:-168,preventDefault(){}}
  $('scene').onwheel(wheel)
  paint()
  assert.ok(view()[4]>near)
  assert.deepEqual(snapshot(),before)
  key('KeyF')
  const dest=game.neighbor(pilot(0),0)
  p.pick(dest)
  key('Enter')
  assert.equal(pilot(0),dest)
  const moved=snapshot()
  click('resume')
  click('training')
  assert.deepEqual(snapshot(),moved)
  key('KeyM')
  $('fieldSeed').value='-1'
  $('fieldSeed').oninput()
  assert.equal($('beginMap').disabled,true)
  click('cancelMap')
  assert.deepEqual(snapshot(),moved)
  click('chooseMap')
  click('shuffleField')
  click('beginMap')
  assert.equal(read(F.SEED),43)
  function change(host,i){
    key('KeyM')
    $(host).children[i].onclick()
    $('fieldSeed').value='42'
    $('fieldSeed').oninput()
    click('beginMap')
    assert.equal(read(F.TILES),host==='dockSite'?609:1131)
  }
  const cameraX=()=>new Float32Array(game.memory.buffer,game.worldView(),8)[4]
  change('shipSites',0)
  assert.ok(cameraX()<-33)
  const ship=snapshot()
  advance(7)
  assert.ok(cameraX()>-33&&cameraX()<-32)
  advance(19)
  assert.ok(Math.abs(cameraX()-view()[2])<.001)
  assert.deepEqual(snapshot(),ship)
  change('dockSite',0)
  assert.ok(cameraX()>25)
  key('KeyF')
  paint()
  assert.ok(cameraX()<0)
  change('beltSites',0)
  assert.equal(read(F.SITE),F.ASTEROID)
  change('landSites',0)
  assert.deepEqual(snapshot(),before)
  let hidden=0,seen=0
  for(let i=0;i<670&&(!seen||!hidden);i++){
    if(!read(F.AUTOMATIC))key('Space')
    advance(1)
    if(!read(F.AUTOMATIC))continue
    const id=pilot(read(F.ACTIVE))
    assert.doesNotMatch($('autoInfo').innerHTML,/Гекс 0\b|Гексы 0\b/)
    if(id<0){
      assert.equal(read(F.SELECTED),-1)
      assert.equal($('followTurn').hidden,true)
      hidden++
    }else if(!seen){
      // Entering sight starts a pan only outside the camera margin.
      // A comfortably visible actor on the larger viewport needs no cut.
      const start=view().slice(2,4)
      const [initialX,initialY]=centre(id)
      const saved=snapshot()
      advance(3)
      const mid=view().slice(2,4)
      advance(4)
      const end=view().slice(2,4)
      assert.deepEqual(snapshot(),saved)
      if(initialX>.88*w||initialX<.12*w||initialY<120||initialY>h-110){
        assert.ok(Math.hypot(start[0]-mid[0],start[1]-mid[1])>1&&Math.hypot(mid[0]-end[0],mid[1]-end[1])>1)
      }else{
        assert.ok(initialY>120&&initialY<h-110)
        assert.deepEqual(mid,start)
        assert.deepEqual(end,start)
      }
      const [x,y]=centre(id)
      assert.ok(x>25&&x<w-25&&y>120&&y<h-110)
      seen++
    }
  }
  assert.ok(seen&&hidden)
  click('resume')
  click('crew')
  click('crewTraining')
  click('crewAttributes')
  $('crewLine').children[0].onclick()
  assert.equal($('autoTraining').disabled,false)
  click('autoTraining')
  assert.equal(read(F.TILES),1131)
  assert.equal(game.readGame(F.PERSON,0,F.BATTLES),1)
  click('crewLaunch')
  assert.equal(read(F.TILES),1131)
  assert.equal(read(F.REVISION),0)
}

// Cycle between different layouts to test cache invalidation as well as
// the far and near mesh budgets. Check real sight bits against the shader.
const {game,F,read,snapshot}=loadPage(1440,900)
const sites=[[F.REEF,0],[F.DECK,0],[F.DECK,101],
  ...[0,1,3,4,5,7].map(i=>[F.SURFACE,i]),...[4,5,6,7].map(i=>[F.ASTEROID,i])]
let peak=0,frames=0,picks=0
for(const [site,id] of sites){
  for(const seed of [42,23145,4294967295]){
    assert.ok(game.startBattle(seed,site,id))
    const district=site!==F.REEF,gallery=site===F.ASTEROID&&(id===5||id===6)
    const tile=(cell,key)=>game.readGame(F.TILE,cell,key)
    const count=read(F.TILES),base=39*29
    assert.equal(read(F.DISTRICT_LAYOUT),district?19:0)
    if(gallery)assert.ok(count>base&&count<=base+6)
    else assert.equal(count,district?base:609)
    const known=cell=>!district||tile(cell,F.EXPLORED)&&tile(cell,F.DISTRICT_PART)!==F.LOT_VOID
    const saved=snapshot()
    for(const [w,h] of [[612,672],[1440,900],[3840,2160]]){
      for(const [i,z] of [8,17,28,40,52,76,76.1,90,120,168].entries()){
        const view=[w,h,i<4?0:i%3===0?22:-11,i%2?5:-3,z,i*.81]
        const gate=site===F.DECK&&i%2?.83:0
        const n=game.draw(...view,1.35,-1,0,0,gate)
        frames++
        peak=Math.max(peak,n)
        assert.ok(n>0&&n<319990&&n%3===0&&game.opaqueCount()<=n)
        const transform=new Float32Array(game.memory.buffer,game.worldView(),48)
        assert.equal(transform[47],1)
        // The visibility texture covers the base floor. Raised gallery
        // cells use the second camera floor and are picked separately.
        const survey=district&&new Uint8Array(game.memory.buffer,transform[8],base)
        for(let cell=0;cell<count;cell++){
          const visible=tile(cell,F.VISIBLE)
          if(!district)assert.equal(transform[8+cell%29]>>Math.floor(cell/29)&1,visible)
          else if(cell<base)assert.equal(survey[cell],visible?255:tile(cell,F.EXPLORED)?127:0)
          if(seed!==42||i>=4)continue
          if(gallery&&(cell===0||cell===base))assert.equal(game.setCameraFloor(tile(cell,F.STOREY)),1)
          const x=game.projectHex(cell,F.X,...view),y=game.projectHex(cell,F.Y,...view)
          if(x<0||y<0||x>=w||y>=h)continue
          const hit=game.pickObject(x,y,...view)
          if(!known(cell)){
            assert.ok(hit===-1||known(hit))
            continue
          }
          assert.equal(hit,cell)
          picks++
        }
      }
    }
    assert.deepEqual(snapshot(),saved)
  }
}
console.log('Wide fields: training, automatic turns, camera, masks, layout,',picks,'centre picks,',frames,'frames, peak',peak)
