import {loadPage,store} from './packed.mjs'
import {dock31} from './dock31.mjs'
import assert from 'node:assert/strict'

// Reach every industry with ordinary routes and the live trade ledger.
// Do not compare RGB. The silhouettes themselves must be different.
const names=['Фитогель','Термоткань','Пенокамень','Титанат','Светосмола','Криосоль','Фотонить','Гелиодрузы']
const routes=[
  [42,0],[42,2],[42,1],[42,5],[42,7],[42,4],[12,8],[108,3],
  [42,0,1],[42,0,5],[12,6],[108,0],[42,1,1]
]
let frames=0,peak=0
for(const [w,h] of [[612,672],[1240,760],[1440,900]]){
  const halls=new Set(),origins=new Set(),stations=new Set(),climates=new Set()
  for(const [seed,id,town] of routes){
    store.clear()
    const {game,F,$,read,paint,click,snapshot}=loadPage(w,h,false,'',false,()=>seed)
    assert.equal(read(F.WORLD_SEED),seed)
    Object.assign($('portView'),{clientWidth:w,clientHeight:h})
    function trip(id){
      assert.ok(game.act(F.SELECT,id,0,0))
      for(let i=0;i<100&&read(F.DOCKED)!==id;i++){
        if(game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0){
          if(read(F.GROUND_PLANET)>=0)assert.ok(game.act(F.AVOID,0,0,0))
          else{
            dock31(game,F)
            assert.ok(game.voyageAuto())
            assert.equal(read(F.OUTCOME),F.VICTORY)
            assert.ok(game.act(F.RETURN_CREW,0,0,0))
          }
          continue
        }
        if(game.readGame(F.SHIP,0,F.PAUSED))game.act(F.PAUSE_FLIGHT,0,0,0)
        assert.ok(game.act(F.ADVANCE,1800,0,0))
      }
      assert.equal(read(F.DOCKED),id)
      paint()
    }
    function port(){
      click('dock')
      const before=snapshot()
      const n=game.drawPort(w,h),solid=game.opaqueCount()
      assert.ok(n%3===0&&n<319990&&solid>0&&solid<n)
      const uniforms=new Float32Array(game.memory.buffer,game.worldView(),48)
      const port=read(F.DOCKED)
      assert.equal(uniforms[47],-1)
      assert.equal(uniforms[12],read(F.GROUND_KIND))
      assert.equal(uniforms[13],game.readGame(F.TRADE,port,F.PRODUCES))
      assert.equal(uniforms[14],game.readGame(F.TRADE,port,F.SETTLEMENT))
      const row=$('portType').children.find(e=>e.className==='tradeLine')
      assert.ok(row.innerHTML.includes(names[uniforms[13]]))
      assert.ok(row.innerHTML.includes(names[game.readGame(F.TRADE,port,F.NEEDS)]))
      assert.match($('portCourses').innerHTML,/Маршруты/)
      const coords=new Float32Array(game.memory.buffer,game.mesh(),n*4)
      let hash=2166136261
      for(let i=0;i<coords.length;i+=4){
        const x=coords[i],y=coords[i+1],depth=coords[i+2]
        assert.ok(Number.isFinite(x)&&Number.isFinite(y)&&depth>=0&&depth<=1)
        if(i<solid*4&&Math.abs(x)<.16&&y>.28)
          hash=Math.imul(hash^(x*4096|0)^((y*4096|0)<<13),16777619)
      }
      assert.deepEqual(snapshot(),before)
      peak=Math.max(peak,n);frames++
      return hash
    }
    trip(id)
    if(town){click('descend');trip(town)}
    const hash=port(),product=game.readGame(F.TRADE,read(F.DOCKED),F.PRODUCES)
    if(!origins.has(product))halls.add(hash)
    origins.add(product)
    if(read(F.GROUND_KIND)<0)stations.add(product)
    else climates.add(read(F.GROUND_KIND))
    if(seed===42&&id===0&&!town){
      const offered=Array.from({length:F.STORY_COUNT},(_,i)=>game.readGame(F.STORY,i,F.STORY_OFFERED)).filter(v=>v===1).length
      // Port demand now decides which commissions can actually be issued.
      const jobs=[F.JOB_HUNT,F.JOB_DELIVERY,F.JOB_ARCHIVE,F.JOB_DOWNLOAD,F.JOB_SHUTTLE,F.JOB_SHIFT,F.JOB_SALVAGE,F.JOB_RAID]
        .filter(kind=>game.readGame(F.JOB,kind,F.JOB_ID)>0)
      assert.deepEqual(jobs,[F.JOB_HUNT,F.JOB_DELIVERY])
      assert.ok(jobs.every(kind=>game.readGame(F.JOB,kind,F.JOB_NEED)>0))
      assert.ok($('portOrders').innerHTML.endsWith('<span>Заказы</span><b>'+(jobs.length+offered)+'</b>'))
      click('portOrders')
      const board=$('portJobs').children[0].children.find(e=>e.className==='jobList')
      assert.equal(board.children.length,jobs.length+offered)
      assert.deepEqual(board.children.map(row=>row['data-job']).filter(Number.isInteger).sort(),jobs.sort())
      click('portBack')
      assert.ok(!$('portUrban'))
      click('portCourses');click('portBack')
      click('leavePort');click('descend')
      assert.equal(read(F.GROUND_PLANET),id)
      // The capital should be identical when approached from below.
      assert.equal(port(),hash)
    }
    click('leavePort')
    assert.equal(game.drawPort(w,h),0)
  }
  assert.equal(origins.size,8);assert.equal(halls.size,8)
  assert.equal(stations.size,3);assert.equal(climates.size,6)
}
console.log('Towns:',frames,'frames, 8 production halls, 3 stations, 6 climates, peak',peak,'vertices')
