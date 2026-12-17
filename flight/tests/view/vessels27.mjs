// Exercise the game module as delivered. Never mutate the map, the
// survey, the roster or a save. The optional SVG is a test instrument.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {createHash} from 'node:crypto'

const F=runInNewContext(readFileSync('dist/abi.js','utf8')+';F')
const instance=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=instance('dist/game.wasm')
const all=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
const read=k=>g.readGame(F.GAME,0,k),tile=(i,k)=>g.readGame(F.TILE,i,k)
const save=s=>Buffer.from(new Uint8Array(s.memory.buffer,s.savePtr(),s.saveSize()))
function recover(data,campaign=false){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(campaign?g.restoreCampaign(data.length,F.GALAXY):g.restore(data.length),campaign?data[4]:1)
  assert.deepEqual(save(g),data)
}
const names=['Стриж','Волна','Веспер','Иней','Игла','Мантия']
const roles=['Курьер · открытый вал и боковой обход','Транспорт · два трюма и грузовая ось','Корвет · палубы батарей','Сухогруз · разрыв на грузовой оси','Ирт · два плеча резонатора','Ирт · выводковые камеры вокруг полости']
const width=39,height=29,n=width*height
const ids=all(n,i=>i)
let to
const palette=['#07101b','#8198af','#b45951','#6e6f97','#c48b51','#b16863','#4aa38d','#5f529d','#a8659d','#4689a0','#67b0cc','#698496','#ba7863','#53778a','#e06e52','#53bca1','#b07147']
const diagrams=[],variants=[]
function chart(model,seed,p,z,plates=diagrams){
  const x=plates.length%2*590+46,y=Math.floor(plates.length/2)*350+95
  const label=names[model]+(plates===variants?' · ключ '+seed:'')
  const paths=new Map()
  for(const i of ids)if(p[i]!==F.LOT_VOID){
    const row=Math.floor(i/width),col=i%width
    const color=p[i]===F.LOT_WALL?'#344158':palette[z[i]]
    const hex='M'+(13*col+6.5*(row&1))+' '+(row*11.25)+'l6,-3.5v-6.5l-6,-3.5l-6,3.5v6.5Z'
    paths.set(color,(paths.get(color)||'')+hex)
    if([F.LOT_BENCH,F.LOT_CRATE,F.LOT_MACHINE].includes(p[i])){
      const dot='M'+(13*col+6.5*(row&1)-3)+' '+(row*11.25-9)+'h6v5h-6Z'
      paths.set('#f5dea8',(paths.get('#f5dea8')||'')+dot)
    }
  }
  plates.push('<g transform="translate('+x+' '+y+')"><text font-size="21" fill="#e8ecec">'+label+'</text><text y="23" font-size="16" fill="#9baec0">'+roles[model]+'</text><g transform="translate(0 41) scale(1 .84)">'+
    [...paths].sort(([a],[b])=>(a==='#f5dea8')-(b==='#f5dea8')).map(([fill,d])=>'<path fill="'+fill+'" d="'+d+'"/>').join('')+'</g></g>')
}
function inspect(model,seed){
  assert.ok(g.startFormation(seed,F.DECK,model))
  assert.equal(read(F.DECK_MODEL),model+1)
  assert.equal(read(F.TILES),n)
  const data=save(g)
  const screened=model>=1&&model<=3
  assert.equal(data[4],screened?63:58)
  const crew=all(read(F.UNITS),i=>data.readInt32LE(1056+4*i)).filter(i=>i>=0)
  to??=ids.map(i=>all(6,d=>g.neighbor(i,d)).filter(v=>v>=0))
  const p=ids.map(i=>tile(i,F.DISTRICT_PART)),z=ids.map(i=>tile(i,F.DISTRICT_ZONE))
  const rails=ids.filter(i=>p[i]===F.LOT_WALL&&tile(i,F.COVER)===F.LOW_COVER)
  assert.ok(screened?rails.length>=2:!rails.length)
  for(const i of rails){
    assert.ok(!z[i]&&!tile(i,F.PROP_KIND)&&to[i].length===6&&to[i].every(v=>p[v]!==F.LOT_VOID))
    assert.ok(to[i].some(v=>p[v]>F.LOT_BENCH))
  }
  const walk=ids.filter(i=>p[i]>F.LOT_BENCH)
  const blocked=new Set(crew)
  function flood(start,block){
    const q=[start],d=new Int16Array(n).fill(-1)
    d[start]=0
    for(const i of q)for(const j of to[i])if(d[j]<0&&p[j]>F.LOT_BENCH&&!block(j)){
      d[j]=d[i]+1
      q.push(j)
    }
    return {d,count:q.length}
  }
  assert.equal(flood(walk.find(i=>!blocked.has(i)),i=>blocked.has(i)).count,walk.length-crew.length)
  for(const i of crew)assert.ok(to[i].some(j=>p[j]>F.LOT_BENCH&&!blocked.has(j)))
  const start=crew[0],end=walk.find(i=>i%width===width-1)
  assert.equal(z[start],F.BAY_LOCK)
  assert.ok(end>=0)
  const {d,count}=flood(start,()=>false)
  assert.equal(count,walk.length)
  let via=end
  while(d[via]>d[end]/2)via=to[via].find(i=>d[i]===d[via]-1)
  const alt=flood(start,i=>g.hexDistance(i,via)<=2).d[end]
  const has=(zone,part)=>ids.some(i=>z[i]===zone&&p[i]===part)
  if(model<4){
    for(const [zone,part] of [[F.BAY_BRIDGE,F.LOT_BENCH],[F.BAY_FREIGHT,F.LOT_CRATE],[F.BAY_DRIVE,F.LOT_MACHINE],[F.BAY_CABINS,F.LOT_BENCH]])
      assert.ok(has(zone,part),names[model]+' seed '+seed+' missing '+zone+'/'+part)
    if(model===2)assert.ok(has(F.BAY_BATTERY,F.LOT_MACHINE))
    if(model===3)assert.ok(has(F.BAY_CORE,F.LOT_MACHINE)&&has(F.BAY_SICKBAY,F.LOT_BENCH))
    else assert.ok(has(F.BAY_HANGAR,F.LOT_MACHINE))
  }else{
    assert.ok(has(model===4?F.BAY_FORK:F.BAY_NURSERY,F.LOT_MACHINE))
    assert.ok(ids.every(i=>!tile(i,F.PROP_KIND)&&tile(i,F.PIPE_END)<0&&p[i]!==F.LOT_CRATE))
  }
  if(seed===42)chart(model,seed,p,z)
  // Remove both row translation and mirroring from the fingerprint.
  // Ignore colours, props, equipment details and decoration entirely.
  const shape=all(height,r=>p.slice(width*r,width*(r+1)).map(v=>+(v>F.LOT_BENCH)).join('')).filter(r=>r.includes('1'))
  const key=createHash('sha256').update([shape.join(''),shape.reverse().join('')].sort()[0]).digest('hex')
  recover(data)
  assert.equal(read(F.DECK_MODEL),model+1)
  assert.deepEqual(ids.map(i=>tile(i,F.DISTRICT_PART)),p)
  assert.deepEqual(ids.filter(i=>p[i]===F.LOT_WALL&&tile(i,F.COVER)===F.LOW_COVER),rails)
  return {open:count,key,distance:d[end],bypass:alt>=0}
}
for(let model=0;model<6;model++){
  const runs=all(128,seed=>inspect(model,seed))
  for(let seed=runs.length;seed<512;seed++){
    assert.ok(g.startFormation(seed,F.DECK,model),names[model]+" seed "+seed)
    assert.equal(read(F.DECK_MODEL),model+1)
  }
  const unique=new Set(runs.map(r=>r.key)).size
  const range=key=>[Math.min(...runs.map(r=>r[key])),Math.max(...runs.map(r=>r[key]))].join('–')
  const bypass=runs.filter(r=>r.bypass).length
  console.log(names[model],unique,'shapes, floor',range('open'),'route',range('distance'),'detours',bypass+'/'+runs.length)
  assert.ok(unique>=(model===0?40:100)&&bypass>=runs.length*.95)
  // Revisit both ends of each human class's observed floor-area range.
  if(model<3&&process.argv.includes('--atlas')){
    const counts=runs.map(r=>r.open)
    for(const n of [Math.min(...counts),Math.max(...counts)]){
      const seed=counts.indexOf(n)
      assert.ok(g.startFormation(seed,F.DECK,model))
      chart(model,seed,ids.map(i=>tile(i,F.DISTRICT_PART)),ids.map(i=>tile(i,F.DISTRICT_ZONE)),variants)
    }
  }
}
if(process.argv.includes('--atlas')){
  mkdirSync('snapshots',{recursive:true})
  const base='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1160" viewBox="0 0 1200 1160" font-family="system-ui, sans-serif"><rect width="100%" height="100%" fill="#0c1521"/><text x="46" y="46" fill="#caa577" font-weight="600" font-size="20">ПАЛУБЫ   /   УЧЕНИЯ   ·   КЛЮЧ 42</text>'
  const caption='<text x="46" y="1132" fill="#adbecd" font-size="16">Слева шлюз, справа нос корабля. Цветом отмечены отсеки, светлыми метками показано оборудование и груз.</text></svg>'
  writeFileSync('snapshots/vessels27-plans.svg',base+diagrams.join('')+caption)
  writeFileSync('snapshots/vessels27-variants.svg',base.replace('ПАЛУБЫ   /   УЧЕНИЯ   ·   КЛЮЧ 42','ОТ ТЕСНОЙ ПАЛУБЫ К ПРОСТОРНОЙ   /   ПО ДВА ВАРИАНТА КОРПУСА')+variants.join('')+caption)
}
const prior=process.argv.slice(2).find(a=>a.endsWith('.wasm'))
if(prior){
  const old=instance(prior)
  function legacy(campaign){
    const data=save(old)
    assert.equal(data[4],campaign?57:44)
    recover(data,campaign)
    assert.equal(read(F.DECK_MODEL),F.DECK_LEGACY)
    for(const i of ids)for(const k of [F.DISTRICT_ZONE,F.DISTRICT_PART,F.VISIBLE,F.EXPLORED])
      assert.equal(tile(i,k),old.readGame(F.TILE,i,k))
    const step=[read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE)]
    assert.ok(old.act(...step)&&g.act(...step))
    assert.deepEqual(save(g),save(old))
  }
  for(const id of [0,1]){
    assert.ok(old.startFormation(37,F.DECK,id))
    legacy(false)
  }
  assert.ok(old.startCampaign(1,F.START_FOUNDERS))
  assert.ok(old.act(F.SELECT,0))
  while(old.readGame(F.SHIP,0,F.UNDERWAY))assert.ok(old.act(F.ADVANCE,3600))
  assert.ok(old.act(F.PORT,1))
  const id=old.readGame(F.JOB,F.JOB_SALVAGE,F.JOB_ID)
  for(const op of [F.JOB_ACCEPT,F.JOB_LAND])assert.ok(old.act(F.JOB_ORDER,op,id))
  legacy(true)
  console.log('v44 exercises and v57 wreck loaded unchanged, including another turn')
}
