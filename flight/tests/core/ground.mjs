import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const module=new WebAssembly.Module(readFileSync(process.argv[2]))
const g=new WebAssembly.Instance(module).exports
const tape=readFileSync('build/ground.txt','utf8').trim().split('\n')
const read=key=>g.readGame(F.GAME,0,key)
const ship=key=>g.readGame(F.SHIP,0,key)
const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
const send=(command,a=0,b=0)=>assert.equal(g.act(command,a,b,0),1,'command '+[command,a,b])
const save=()=>Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let checks=0,fights=0,visits=0,avoided=0,signed=0
function reload(bytes=save()){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length),'restore '+checks)
  assert.deepEqual(save(),bytes)
  ++checks
}
for(const [i,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  if(cmd===-2)g.start(a,F.GALAXY)
  const before=save()
  assert.equal(cmd===-2?1:cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command '+i)
  const data=save(),port=read(F.PORT_OPEN)
  if(!ok)assert.deepEqual(data,before)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+i)
  reload(data)
  if(port)send(F.PORT,1)
}
console.log('Ground Wasm: '+checks+' snapshots match C++ with identical markets, board, flight and clock')

if(process.argv.includes('--stress')){
  const types=new Set()
  function resume(){if(ship(F.PAUSED))send(F.PAUSE_FLIGHT)}
  function leg(town,landed){
    send(F.SELECT,town)
    for(let i=0;i<100&&read(F.ROSTER_COUNT);i++){
      if(pending()>=0){
        reload()
        if(landed){
          send(F.AVOID)
          avoided++
        }else{
          send(F.INTERCEPT);reload()
          assert.equal(g.voyageAuto(),1)
          reload();send(F.RETURN_CREW)
          fights++
        }
      }else if(!ship(F.UNDERWAY)){
        assert.equal(read(F.DOCKED),town)
        reload()
        return true
      }else{
        resume();send(F.ADVANCE,113);reload()
      }
    }
    assert.equal(read(F.ROSTER_COUNT),0)
    return false
  }
  // Visit a branch of the same voyage. Complete a delivery and an archive
  // from the actual issuer, including cities beyond the old 4-slot range.
  function contracts(from){
    const branch=save()
    const field=(i,k)=>g.readGame(F.TOWN,i,k)
    const amount=()=>read(F.CREDITS)+read(F.PAYROLL)
    for(const kind of [F.JOB_DELIVERY,F.JOB_ARCHIVE]){
      const offer=k=>g.readGame(F.JOB,kind,k)
      const id=offer(F.JOB_ID),total=offer(F.JOB_TOTAL),before=amount()
      assert.ok(id>600000000)
      assert.equal(offer(F.JOB_CLIENT),field(from,F.UID))
      let to=-1
      for(let i=0;i<read(F.TOWNS);i++)if(offer(F.JOB_TARGET)===field(i,F.UID))to=i
      const archive=kind===F.JOB_ARCHIVE
      assert.ok(to!==from && (archive ? to===0 : to>0))
      const [x,y,z]=[F.X,F.Y,F.Z].map(k=>field(from,k))
      const [a,b,c]=[F.X,F.Y,F.Z].map(k=>field(to,k))
      const angle=Math.atan2(Math.hypot(y*c-z*b,z*a-x*c,x*b-y*a),x*a+y*b+z*c)
      const distance=read(F.GROUND_LIMIT)*angle
      assert.equal(offer(F.JOB_BASE),archive?140+Math.floor(distance*4):100+Math.floor(distance*3))
      send(F.JOB_ORDER,F.JOB_ACCEPT,id)
      send(F.PORT);reload()
      assert.ok(leg(to,true))
      send(F.PORT,1)
      if(archive){
        send(F.JOB_ORDER,F.JOB_COLLECT,id)
        send(F.PORT);reload()
        assert.ok(leg(from,true))
        send(F.PORT,1)
      }
      send(F.JOB_ORDER,F.JOB_CLAIM,id)
      assert.equal(amount(),before+total)
      assert.equal(g.act(F.JOB_ORDER,F.JOB_CLAIM,id,0),0)
      signed++
      reload()
      reload(branch)
      send(F.PORT,1)
    }
  }
  for(let seed=0;seed<64;seed++){
    g.start(seed,F.GALAXY)
    if(!leg(0,false))continue
    send(F.PORT,1)
    for(let i=0;i<3;i++)send(F.HIRE,i)
    send(F.PORT)
    for(let i=0;i<2;i++){
      if(i){
        const system=1+seed%6,planet=[0,1,3,4,5,7][Math.floor(seed/6)%6]
        send(F.TRANSFER,system);resume();send(F.ADVANCE,3600);reload()
        if(!leg(planet,false))break
      }
      const planet=read(F.DOCKED)
      assert.ok(read(F.CAN_DESCEND))
      const x=ship(F.SHIP_X),z=ship(F.SHIP_Z),identity=read(F.GROUND_SEED)
      send(F.DESCEND);reload()
      types.add(read(F.GROUND_KIND))
      assert.equal(read(F.GROUND_PLANET),planet)
      for(let town=1;town<read(F.TOWNS);town++){
        assert.ok(leg(town,true))
        send(F.PORT,1)
        assert.ok(g.readGame(F.JOB,F.JOB_DELIVERY,F.JOB_ID)>0)
        if(process.argv.includes('--contracts') && (town===1 || town===read(F.TOWNS)-1))contracts(town)
        send(F.PORT)
        visits++
      }
      assert.equal(g.act(F.COURSE,-800000,0,600000),1);resume();send(F.ADVANCE,1);reload()
      if(pending()>=0)send(F.AVOID)
      send(F.ASCEND);reload()
      assert.equal(read(F.GROUND_SEED),identity)
      assert.equal(ship(F.SHIP_X),x)
      assert.equal(ship(F.SHIP_Z),z)
      send(F.DESCEND);reload()
      for(let town=0;town<read(F.TOWNS);town++)assert.equal(g.readGame(F.TOWN,town,F.VISITED),1)
      send(F.ASCEND)
    }
  }
  assert.equal(types.size,6)
  if(signed)console.log('Ground contracts: '+signed+' deliveries and archive round trips settled')
  console.log('Ground stress: '+types.size+' biome ids, '+visits+' remote towns, '+checks+' reloads, '+avoided+' packs avoided, '+fights+' orbital battles')
}

// Optional migration run against the actual pre-surface Wasm build. Reuse
// the yard recording to cover signed jobs, the infirmary, 28 people and
// active battles without checking in another copy of the binary.
const previous=process.argv.indexOf('--legacy')
if(previous!==-1){
  const old=new WebAssembly.Instance(new WebAssembly.Module(readFileSync(process.argv[previous+1]))).exports
  const lines=readFileSync('build/yard.txt','utf8').trim().split('\n')
  let flights=0,battles=0,descents=0
  for(const [i,line] of lines.entries()){
    const [cmd,a,b,c,ok]=line.split(' ').map(Number)
    if(cmd===-2)old.start(a,F.GALAXY)
    assert.equal(cmd===-2?1:cmd===-1?old.voyageAuto():old.act(cmd,a,b,c),ok,'legacy action '+i)
    const data=Buffer.from(new Uint8Array(old.memory.buffer,old.savePtr(),old.saveSize()))
    assert.ok(data[4]===25||data[4]===26)
    reload(data)
    if(data[4]===26)battles++
    else flights++
    if(read(F.CAN_DESCEND)){
      send(F.DESCEND)
      assert.equal(save()[4],29)
      reload()
      send(F.ASCEND)
      descents++
    }
  }
  assert.ok(flights&&battles&&descents)
  console.log('Ground migration: '+flights+' v25 maps, '+battles+' v26 battle states, '+descents+' descents')
}
