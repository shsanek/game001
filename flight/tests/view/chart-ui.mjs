// Headless command wiring. Supply ordinary JS stand-ins for the canvas,
// buttons and storage, then exercise the actual packed app and Wasm module.
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

export function checkChartUI(html,script){
  const handlers={}
  const node=(id='')=>({
    id,hidden:id==='records',textContent:'',style:{},classList:{add(){},remove(){},toggle(){}},
    getAttribute(){},setAttribute(){},append(){},after(){},addEventListener(e,fn){handlers[id+e]=fn},
    querySelector(){return {}}
  })
  const ids=new Map([...html.matchAll(/ id="(\w+)"/g)].map(([,id])=>[id,node(id)]))
  const storage=new Map()
  const context={
    location:{hash:'#trial'},
    document:{body:node('body'),createElement:()=>node(),getElementById:id=>ids.get(id)},
    window:node('window'),addEventListener(){},atob,btoa,performance,setTimeout(){},clearTimeout(){},
    innerWidth:612,innerHeight:672,requestAnimationFrame(){},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}
  }
  const startup=script.replace('const gpu=renderer(canvas,game)','const gpu={resize(){},paint(){}}')
  const {game,F,paint,switchScene,chart,ports}=runInNewContext(
    startup+'\n;({game,F,paint,switchScene,chart,ports})',context)
  const click=chart=>handlers.recordsclick({target:{closest(){return {dataset:{chart}}}}})
  const save=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
  const act=(...args)=>assert.equal(game.act(...args),1)
  paint()
  assert.match(chart.findings(),/0 \/ 8/)
  click('overview')
  paint()
  assert.equal(ports.filter(p=>!p.label.hidden).length,9)
  act(F.COURSE,-15000,-13000,0)
  act(F.ADVANCE,180,0,0)
  paint()
  assert.match(chart.findings(),/Зонд «Эхо»/)
  act(F.PAUSE_FLIGHT,1,0,0)
  click('save')
  const before=save()
  switchScene()
  switchScene()
  paint()
  assert.deepEqual(save(),before)
  act(F.PAUSE_FLIGHT,0,0,0)
  act(F.COURSE,2000,26000,0)
  act(F.ADVANCE,1000,0,0)
  paint()
  assert.match(chart.findings(),/2 \/ 8/)
  click('load')
  paint()
  assert.deepEqual(save(),before)
  assert.match(chart.findings(),/1 \/ 8/)
  storage.set('astera.orbit','bad')
  click('load')
  assert.deepEqual(save(),before)
  console.log('Chart UI: 9 overview labels, journal, manual persistence and tactical return OK')
}
