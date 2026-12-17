// Only the contracted coordinates are known beyond sight. The markers
// never ask for occupants, doors, route previews or any other hidden cells.
function downloadPanel(update){
  const job=k=>game.readGame(F.JOB,-1,k)
  const target=job(F.DATA_CELL),active=target>=0
  const panel=$('transferPanel'),markers=$('transferMarkers'),button=$('plugIn')
  const labels=[$('transferTarget'),$('transferGateA'),$('transferGateB')]
  const posts=active?[target,job(F.DATA_GATE_A),job(F.DATA_GATE_B)]:[]
  $('transferGuide').hidden=!active
  panel.hidden=markers.hidden=!active
  button.onclick=()=>{
    if(active&&game.act(F.JOB_ORDER,F.JOB_CONNECT,job(F.JOB_ID),0))update()
  }
  function refresh(){
    if(!active)return
    panel.hidden=markers.hidden=!!read(F.OUTCOME)||!!read(F.WITHDRAWING)
    if(panel.hidden)return
    const linked=job(F.DATA_CONNECTED),holder=job(F.DATA_HOLDER)
    const total=job(F.JOB_DURATION),done=job(F.DATA_PROGRESS),left=total-done
    const wave=job(F.DATA_WAVE),waves=job(F.JOB_WAVES),next=job(F.DATA_NEXT_GATE),eta=job(F.DATA_ETA)
    const gate=next===posts[1]?'А':'Б'
    const both=job(F.JOB_SIZE)>waves&&next===posts[1]&&job(F.DATA_ENTRANTS)%2===0
    const open=holder<0
    const canLink=!linked&&!open&&read(F.ACTIVE)===holder&&!read(F.AUTOMATIC)
    button.hidden=!canLink
    panel.classList.toggle('lost',!!linked&&open)
    $('transferGoal').textContent=open?(linked?'Пауза · верните точку':'Займите терминал'):
      'Терминал · '+crewName(game.readGame(F.PERSON,holder,F.PERSON_ID))
    const incoming=both?'А и Б':gate
    $('transferWaves').textContent=(!linked?'Охрана · '+waves+' волны':'Волна '+wave+' из '+waves)+
      (next<0?' · все вошли':' · '+(eta>0?incoming+' через '+eta+' р.':(linked?'задержка ':'вход ')+incoming))
    $('transferPercent').textContent=Math.floor(100*done/total)+'%'
    $('transferLeft').textContent='ещё '+left+(left===1?' раунд':left<5?' раунда':' раундов')
    $('transferFill').style.width=100*done/total+'%'
    labels[0].textContent=linked?(open?'Вернитесь':'Копирование'):open?'Терминал':canLink?'Точка занята':'Ждите своего хода'
    for(let i=1;i<3;i++){
      labels[i].hidden=next<0
      labels[i].classList.toggle('imminent',both||posts[i]===next)
    }
  }
  function project(camera,entry){
    if(!active||panel.hidden)return
    markers.hidden=!!entry
    if(entry)return
    const [w,h]=camera.view
    const top=w<=585?160:w<=850?119:143,bottom=h-(w<=585?242:185)
    const latest=$('latest')
    const placed=[]
    for(let i=0;i<posts.length;i++){
      const label=labels[i]
      if(label.hidden)continue
      const x=game.projectHex(posts[i],F.X,...camera.view)
      const y=game.projectHex(posts[i],F.Y,...camera.view)
      const rise=Math.min(145,camera.zoom*(i?1.32:1.55))+14
      const half=i?18:63
      let u=Math.min(w-half-45,Math.max(half,x))
      const avoid=w<=850&&!latest.hidden&&u+half>w*.44
      const ceiling=top+(avoid?45:0)
      let v=Math.min(bottom,Math.max(ceiling,y-rise))
      for(const other of placed)if(Math.abs(u-other.u)<other.half+half&&Math.abs(v-other.v)<27)
        v=other.v+30<=bottom?other.v+30:other.v-30
      placed.push({u,v,half})
      label.style.left=Math.round(u)+'px'
      label.style.top=Math.round(v)+'px'
      const direction=Math.atan2(y-v,x-u)-Math.PI/2
      label.style.setProperty?.('--bearing',direction+'rad')
    }
  }
  return {active,refresh,project}
}
