import {readFileSync, writeFileSync,renameSync} from 'node:fs'
const root=new URL('../',import.meta.url)
const read=(path,format='utf8')=>readFileSync(new URL(path,root),format)
const wasm=read('dist/game.wasm','base64')
const historicalExercises=/^#define ASTERA_16 1$/m.test(read('core/pace.h'))
// Only ship player-facing fields, keyed by ABI domain and persistent ID.
// Skip artwork instructions and numeric tables owned by Wasm. The game
// needs no extra file at runtime.
function productCards(){
  const {items,manufacturers,eras,proposals,variants}=JSON.parse(read('data/producers.json'))
  const cards={Rig:[],IrtKit:[]}
  const year=n=>n>0?'+'+n:String(n).replace('-','−')
  function card({name,short,model,note,manufacturer,generation,years}){
    const maker=manufacturers.find(m=>m.id===manufacturer).name
    const era=eras.find(e=>e.from<=years[0]&&e.to>=years[0]).name
    return {name,short,model,note,maker,generation,era,years:years.map(year).join('…')}
  }
  for(const entry of items)(cards[entry.domain]??=[])[entry.id]=card(entry)
  for(const entry of proposals)if(entry.status==='fitting')cards.Rig.push(card(entry))
  for(const entry of variants)cards.IrtKit[items.find(x=>x.code===entry.source).id]=card(entry)
  return 'const products='+JSON.stringify(cards).replaceAll('<','\\u003c')+';'
}
const page=read('web/index.html')
  .replace(/<!--(gear|loadout|debrief|crew|campaign|origins|workshop|intercept)-->/g,(_,name)=>read('web/'+name+'.html'))
  .replace(/<!--(studies|hull|ward|yard|helm31)-->/g,(_,name)=>read('web/'+name+'.html'))
  .replace('<!--perks-->',()=>read('web/perks.html'))
  .replace('/*style*/',()=>['style','chart','tactical','combat','pirates','gear','maps','crew','perks','debrief','campaign','intercept','stellar','jobs','download','mine31','shuttle','shift26','salvage26','port','hire','kit','exchange','workshop','studies','hull','ward','yard','ground','origins','stern31','helm31','reputation31','saves'].map(name=>read('web/'+name+'.css')).join('\n'))
  .replace('/*code*/',()=>[read('dist/abi.js'),productCards(),...['renderer','outfit','camera','chart','itemskills','movement','combat','gear','perks','designs','kit','trade','exchange','crew','hire','voyage','factions31','reputation31','stories','debt25','storyflow29','echo31','convoy31','salt31','urban28','jobs','download','mine31','shuttle','shift26','salvage26','port','studies','hull','ward','units31','yard','workshop','saves','campaign','fauna','intercept','debrief','tactical','pirates','maps','stellar','ground','stern31','helm31','origins','app'].map(name=>read('web/'+name+'.js'))].join('\n'))
  .replace(/\/\*(nebula|world|ship|suit|stellar|port|ground|stern31)\*\//g,(_,name)=>read('web/'+name+'.glsl'))
  .replace('/*exerciseMode*/',()=>'const historicalExercises='+historicalExercises)
  .replace('__WASM__',()=>wasm)
writeFileSync(new URL('dist/index.tmp',root),page)
renameSync(new URL('dist/index.tmp',root),new URL('dist/index.html',root))
console.log('dist/index.html', Buffer.byteLength(page), 'bytes')
