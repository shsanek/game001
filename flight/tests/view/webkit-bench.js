// Optional measurement in the real page, after its normal scene snapshot.
// In an offscreen view there is no display clock. Read a pixel on every
// iteration to include GL completion, not just JavaScript submission.
window.uiBench=name=>{
  const gl=canvas.getContext('webgl2')
  const pixel=new Uint8Array(4)
  const sync=()=>gl.readPixels(canvas.width>>1,canvas.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  function check(ok,msg){
    if(!ok)throw Error(name+' — '+msg)
  }
  function stats(list){
    const sorted=list.slice().sort((a,b)=>a-b)
    const at=q=>+sorted[Math.ceil(q*list.length)-1].toFixed(3)
    return {n:list.length,mean:+(list.reduce((a,b)=>a+b)/list.length).toFixed(3),p50:at(.5),p95:at(.95)}
  }
  const memory=game.memory.buffer.byteLength
  const scene={name,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],memory,
               samples:gl.getParameter(gl.SAMPLES),save:game.saveSize()}
  if(name==='title'){
    check($('titleScreen').open&&!$('error').textContent,'failed to open title')
    check(!performance.getEntriesByType('resource').length,'unexpected external resource')
    paint()
    sync()
    check(!gl.isContextLost()&&!gl.getError(),'WebGL2 startup error')
    return JSON.stringify({...scene,capacity:game.saveCapacity()})
  }
  const field=name==='fight'
  if(field){
    scene.units=read(F.UNITS)
    check(read(F.TILES)===609&&read(F.CREW_COUNT)===12&&tactical.wide,'expected full board')
  }else{
    scene.towns=read(F.TOWNS)
    check(ground.active&&scene.towns>1,'expected globe')
  }
  const snapshot=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  const original=snapshot()
  function measureView(){
    const bearing=camera.angle
    const pose=i=>camera.rotate(bearing+.35*Math.sin(2*Math.PI*i/64))
    const draw=field?()=>tactical.draw(tacticalTime,hover):()=>ground.draw(read(F.WORLD_TICKS)/60)
    const geometry=[],frame=[]
    let peak=0
    for(let i=-8;i<64;i++){
      pose(i)
      const start=performance.now()
      const n=draw()
      if(i>=0)geometry.push(performance.now()-start)
      check(n>0&&n%3===0&&n<319990&&game.opaqueCount()<=n,'invalid mesh')
      peak=Math.max(peak,n)
    }
    for(let i=-8;i<64;i++){
      pose(i)
      const start=performance.now()
      paint()
      sync()
      if(i>=0)frame.push(performance.now()-start)
    }
    camera.rotate(bearing)
    paint()
    check(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)===16*draw(),'invalid vertex buffer')
    check(!gl.isContextLost()&&!gl.getError(),'WebGL2 error')
    return {vertices:peak,geometryMs:stats(geometry),paintSyncMs:stats(frame)}
  }
  scene.initial=measureView()
  home()
  if(field)check(tactical.overview(),'expected field overview')
  else ground.track(2)
  scene.home=measureView()
  if(field)home()
  else{
    ground.overview()
    ground.track(2)
  }
  paint()

  // Replay command batches separately. Reset a private instance each time
  // so a preview or a course change cannot affect the journey under test.
  const engine=new WebAssembly.Instance(flightModule).exports
  const batches=[]
  for(let batch=-2;batch<(field?16:128);batch++){
    new Uint8Array(engine.memory.buffer,engine.savePtr(),original.length).set(original)
    check(engine.restore(original.length),'invalid benchmark state')
    if(field){
      const actor=read(F.ACTIVE)
      let reachable=0
      const start=performance.now()
      for(let cell=0;cell<609;cell++)reachable+=engine.previewPath(actor,cell)
      if(batch>=0)batches.push(performance.now()-start)
      check(reachable>0,'no affordable destinations')
    }else{
      check(engine.act(F.SELECT,1,0,0),'no route to town 2')
      engine.act(F.PAUSE_FLIGHT,0,0,0)
      const start=performance.now()
      for(let t=0;t<120;t++)engine.act(F.ADVANCE,1,0,0)
      if(batch>=0)batches.push(performance.now()-start)
      check(engine.readGame(F.GAME,0,F.WORLD_TICKS)===read(F.WORLD_TICKS)+120,'route interrupted')
    }
  }
  scene[field?'paths609ms':'ticks120ms']=stats(batches)
  const after=snapshot()
  check(memory===game.memory.buffer.byteLength&&after.length===original.length&&
        original.every((v,i)=>after[i]===v),'memory size or simulation changed')
  return JSON.stringify(scene)
}
void 0
