import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance(process.argv[2])
const save=(core=g)=>Buffer.from(new Uint8Array(core.memory.buffer,core.savePtr(),core.saveSize()))
const read=key=>g.readGame(F.GAME,0,key)
const hash=(h,n)=>Math.imul(h^n,16777619)>>>0
let checks=0
function reload(bytes=save()){
  const shop=read(F.PORT_OPEN)
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(bytes)
  assert.ok(g.restore(bytes.length),'restore '+checks)
  assert.ok(save().equals(bytes))
  if(shop)assert.equal(g.act(F.PORT,1,0,0),1)
  ++checks
}
const tape=readFileSync('build/goods.txt','utf8').trim().split('\n')
for(const [i,line] of tape.entries()){
  const [cmd,a,b,c,ok,code]=line.split(' ').map(Number)
  const before=save()
  assert.equal(cmd===-2?g.startCampaign(a,b):cmd===-1?g.voyageAuto():g.act(cmd,a,b,c),ok,'command '+i)
  const data=save()
  if(!ok)assert.deepEqual(data,before)
  assert.equal(data.reduce(hash,2166136261),code,'C++ checksum at '+i)
  reload(data)
}
console.log('Goods Wasm: '+checks+' snapshots match C++ with identical gear, stock, repair and salvage')
const legacy=process.argv.indexOf('--legacy')
if(legacy>=0){
  const old=instance(process.argv[legacy+1])
  const base=checks
  const send=(cmd,a=0,b=0,c=0)=>assert.equal(old.act(cmd,a,b,c),1)
  for(const origin of [F.START_FOUNDERS,F.START_COURIERS,F.START_SETTLERS]){
    old.startCampaign(42,origin);reload(save(old))
    send(F.SELECT);send(F.ADVANCE,250);send(F.PORT,1)
    send(F.BUY_CARGO,F.SUPPLY_COUNT+F.ARC)
    send(F.FIT_CARGO,1,F.MODULE,old.readGame(F.CARGO,0,F.SERIAL));reload(save(old))
    send(F.TRYOUT,0);send(F.HIRE,0);reload(save(old))
    send(F.PORT);send(F.DESCEND);reload(save(old))
  }
  for(let seed=42;seed<58;seed++){
    old.startCampaign(seed,F.START_SETTLERS)
    send(F.SELECT,3)
    const pending=()=>old.readGame(F.FLEET,-1,F.FLEET_PENDING)
    for(let i=0;i<45&&pending()<0;i++){
      if(old.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,120)
    }
    assert.equal(pending(),1)
    send(F.INTERCEPT);reload(save(old))
    assert.equal(g.itemInfo(12,F.HELMET,F.KIND),F.VISOR)
    assert.equal(old.voyageAuto(),1)
    assert.equal(g.voyageAuto(),1)
    assert.ok(save().equals(save(old)))
    reload(save(old))
    send(F.RETURN_CREW);reload(save(old))
  }
  console.log('Goods Wasm migration: '+(checks-base)+' legacy saves match including 16 complete patrol replays')
}
if(process.argv.includes('--stress')){
  const base=checks,types=new Set()
  let raids=0,trophies=0
  for(let seed=0;seed<128;++seed){
    const send=(cmd,a=0,b=0,c=0)=>assert.equal(g.act(cmd,a,b,c),1,'seed '+seed+' step '+[cmd,a,b,c])
    g.startCampaign(seed,F.START_SETTLERS)
    send(F.SELECT,0);send(F.ADVANCE,250);send(F.PORT,1)
    const choices=[]
    for(let k=F.MOD_TICK;k<F.ITEM_KIND_COUNT;++k){
      const id=k+F.SUPPLY_COUNT,offer=key=>g.readGame(F.MARKET,id,key)
      if(offer(F.STOCK)<0)continue
      types.add(k)
      if(!offer(F.CAN_BUY))continue
      const slot=g.readGame(F.CATALOG,k,F.GEAR_SLOT),member=(seed+k)%read(F.ROSTER_COUNT)
      const sight=g.fitInfo(F.MARKET,id,member,slot,F.SIGHT_RANGE)
      const load=g.fitInfo(F.MARKET,id,member,slot,F.LOAD_AFTER)
      const next=read(F.CARGO_COUNT)
      send(F.BUY_CARGO,id)
      const serial=g.readGame(F.CARGO,next,F.SERIAL)
      send(F.FIT_CARGO,member,slot,serial)
      assert.equal(g.personItem(member,slot,F.CONDITION),offer(F.CONDITION))
      assert.equal(g.readGame(F.PERSON,member,F.SIGHT_RANGE),sight)
      assert.equal(g.readGame(F.PERSON,member,F.LOAD),load)
      choices.push(k);reload()
    }
    assert.ok(choices.length>0)
    send(F.PORT)
    send(F.SELECT,3)
    const pending=()=>g.readGame(F.FLEET,-1,F.FLEET_PENDING)
    for(let i=0;i<45&&pending()<0&&read(F.DOCKED)<0;i++){
      if(g.readGame(F.SHIP,0,F.PAUSED))send(F.PAUSE_FLIGHT)
      send(F.ADVANCE,120)
    }
    if(pending()<0)continue
    send(F.INTERCEPT);reload()
    assert.ok(g.voyageAuto(),'seed '+seed)
    reload();raids++
    const loot=read(F.TROPHIES),count=read(F.CARGO_COUNT)
    send(F.RETURN_CREW);reload()
    for(let i=count;i<read(F.CARGO_COUNT);++i){
      const source=g.readGame(F.CARGO,i,F.DISPOSITION),kind=g.readGame(F.CARGO,i,F.KIND)
      if(source===F.TROPHY&&kind>F.EMPTY_GEAR)trophies++
    }
    assert.ok(read(F.CARGO_COUNT)>=count+loot)
  }
  assert.equal(types.size,F.ITEM_KIND_COUNT-F.MOD_TICK)
  assert.ok(raids>0&&trophies>0)
  console.log('Goods stress: 128 campaigns, '+(checks-base)+' restores, '+raids+' patrols, '+trophies+' new trophies')
}
