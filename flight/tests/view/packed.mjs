// Drive the packed handlers through plain DOM stand-ins. Only drawing is
// replaced. The real commands, storage, queue and camera are exercised.
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'
const html=readFileSync('dist/index.html','utf8')
const script=html.match(/<script>([\s\S]+?)<\/script>/)[1]
const source=script.replace('const gpu=renderer(canvas,game)',`let lastDraw=0;const gpu={
  resize(w,h){canvas.width=w;canvas.height=h},
  paint(count){lastDraw=count},
  port(target){
    const n=game.drawPort(target.width,target.height)
    target.frame={n,w:target.width,h:target.height}
  },
  cabin(target){
    const n=game.drawCabin(target.width,target.height)
    target.model={room:true,n}
  },
  yard(target,id,yaw,tilt){
    const n=game.drawYard(target.width,target.height,id,yaw,tilt)
    target.model={id,yaw,tilt,n}
  }
}`)
export const store=new Map()
export function loadLegacy(w,h,reduced){
  return loadPage(w,h,reduced,'#legacy')
}
export function loadTrial(w,h,reduced){
  return loadPage(w,h,reduced,'#trial')
}
// Closing the helm removes only its own handlers. In particular, the
// campaign must still receive pagehide and visibilitychange afterwards.
function listen(events,name,fn){
  if(!events[name]){
    const handlers=new Set()
    events[name]=event=>{for(const handle of handlers)handle(event)}
    events[name].handlers=handlers
  }
  events[name].handlers.add(fn)
}
function unlisten(events,name,fn){
  const handlers=events[name]?.handlers
  if(handlers?.delete(fn)&&!handlers.size)delete events[name]
}
export function loadPage(innerWidth=612,innerHeight=672,reducedMotion=false,hash='',title=false,random=()=>42,storage=store){
  const listeners={},capture={}
  let frame,now=0
  const node=()=>({
    dataset:{},events:{},querySelector(){return {}},style:{setProperty(k,v){this[k]=v}},classList:{add(){},remove(){},toggle(){}},getAttribute(k){return this[k]},setAttribute(k,v){this[k]=v},
    get textContent(){return this.text},set textContent(text){this.text=text;this.children.length=0},
    // The helm inserts instrument labels, weapon groups and bars
    // dynamically. Resolve the real handlers just as for static nodes.
    get innerHTML(){return this.markup},set innerHTML(value){
      this.markup=value
      for(const [,id] of String(value).matchAll(/ id="(nh\w+)"/g))ids.set(id,node())
    },
    // No hover or keyboard focus in this synthetic DOM.
    matches(selector){
      assert.ok(selector.split(',').every(test=>test===':hover'||test===':focus-visible'),selector)
      return false
    },
    firstChild:{},firstElementChild:{style:{}},getBoundingClientRect(){return {bottom:0,top:innerHeight}},
    children:[],add(el){this.children.push(el)},append(el){this.children.push(el);if(el.id)ids.set(el.id,el)},after(){},focus(){},showModal(){this.open=true},close(){this.open=false},setPointerCapture(){},
    addEventListener(e,fn){listen(this.events,e,fn)},
    removeEventListener(e,fn){unlisten(this.events,e,fn)}
  })
  const ids=new Map([...html.matchAll(/ id="(\w+)"/g)].map(([,id])=>[id,node()]))
  const $=id=>ids.get(id)
  // The quarry locates its three exit labels by class instead of ID.
  const gates=Array.from(html.matchAll(/<span class="oreGate">([^<]+)<\/span>/g),([,text])=>Object.assign(node(),{textContent:text}))
  $('quarryMarkers').querySelectorAll=selector=>{
    assert.equal(selector,'.oreGate')
    assert.equal(gates.length,3)
    return gates
  }
  for(const [,id,attrs] of html.matchAll(/ id="(\w+)"([^>]*)>/g))if(/\bhidden\b/.test(attrs))$(id).hidden=true
  const env={
    Option:class{constructor(text,value){this.text=text;this.value=value}},
    crypto:{getRandomValues:array=>array.fill(random())},location:{hash},document:{...node(),body:node(),createElement:node,getElementById:$},window:node(),
    matchMedia:()=>({matches:reducedMotion}),
    removeEventListener(e,fn,first){unlisten(first?capture:listeners,e,fn)},
    addEventListener(e,fn,first){listen(first?capture:listeners,e,fn)},atob,btoa,performance,setTimeout(){},clearTimeout(){},
    innerWidth,innerHeight,devicePixelRatio:1,requestAnimationFrame(fn){frame=fn},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
  }
  const {game,F,read,paint,view,encounter,lastDrawn,gpu}=runInNewContext(
    source+'\n;({game,F,read,paint,gpu,view:()=>camera.view,encounter:journey.encounter,lastDrawn:()=>lastDraw})',env)
  if(title)gpu.portrait=(slot,source,engine=game)=>{
    const n=engine.drawPortrait(slot,source)
    assert.ok(n>0&&n<320000,'portrait '+slot)
    return 'portrait:'+slot+'/'+n
  }
  const snapshot=()=>Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()))
  const key=(code,repeat=false,shiftKey=false)=>listeners.keydown({target:{},code,repeat,shiftKey,preventDefault(){}})
  const click=id=>{capture.click?.();return $(id).onclick()}
  // Existing suites begin on the chart. Drive the real title buttons
  // with the fixture's deterministic key unless testing the title itself.
  if(!hash&&!title&&$('titleScreen')?.open){
    if($('titleContinue').disabled){click('titleNew');click('startWorld')}
    else click('titleContinue')
  }
  function pick(id){
    const e={button:0,pointerId:1,isPrimary:true,
      clientX:game.projectHex(id,F.X,...view()),clientY:game.projectHex(id,F.Y,...view())}
    $('scene').onpointermove(e)
    paint()
    $('scene').onpointerdown(e)
    $('scene').onpointerup(e)
    paint()
    assert.equal(read(F.SELECTED),id)
  }
  const advance=frames=>{while(frames-->0)frame(now+=100)}
  function autoplay(){
    let frames=0
    while(read(F.AUTOMATIC)){
      assert.ok(++frames<=1000,'automatic phase stalled')
      advance(1)
    }
  }
  return {$,F,read,game,snapshot,key,click,pick,advance,autoplay,encounter,paint,view,lastDrawn,listeners,document:env.document}
}
