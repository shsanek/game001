// One storage entry owns both the suspended map and either a COMPANY or
// a TACTICAL snapshot. Never keep a second, writable pre-battle company.
function voyageState(){
  const key='astera.voyage'
  const capture=()=>new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  const encode=data=>btoa(String.fromCharCode(...data))
  const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
  function restore(data){
    if(!data||data.length>game.saveCapacity())return false
    new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(data)
    return !!game.restore(data.length)
  }
  let pending=false,state,storage,stored,invalid=false
  try{storage=localStorage;stored=storage.getItem(key)}catch{storage=null}
  function status(){
    $('ongoing').hidden=!pending
    $('pause').hidden=pending
    $('crewVoyage').textContent=pending?'К бою':'Рейс'
    $('voyageWarning').textContent=invalid?'Сохранение рейса недоступно.':
      state&&!storage?'Рейс хранится только до закрытия страницы.':''
    $('crewVoyage').disabled=invalid
  }
  function load(){
    if(!stored)return status()
    const original=capture()
    try{
      const data=JSON.parse(stored),snapshot=decode(data.state)
      if(!restore(snapshot)||read(F.ROSTER_ORIGIN)!==F.VOYAGE||
        ![F.COMPANY,F.TACTICAL].includes(read(F.SCENARIO)))throw Error()
      const battle=read(F.SCENARIO)===F.TACTICAL
      if(!restore(decode(data.orbit))||read(F.SCENARIO)!==F.ORBIT)throw Error()
      state=snapshot
      pending=battle
      $('pause').setAttribute('aria-pressed',String(!!ship(F.PAUSED)))
      $('pause').setAttribute('aria-label',ship(F.PAUSED)?'Продолжить полёт':'Пауза')
    }catch{
      invalid=true
      restore(original)
    }
    status()
  }
  function persist(orbit){
    if(!storage)return
    try{
      if(storage.getItem(key)!==stored){
        // A tab with an earlier report must not overwrite a later return.
        storage=null
        $('voyageWarning').textContent='Рейс изменён в другой вкладке. Здесь сохранение отключено.'
        return
      }
      const next=JSON.stringify({orbit:encode(orbit),state:encode(state)})
      storage.setItem(key,next)
      stored=next
    }catch{storage=null;status()}
  }
  function save(orbit){
    if(invalid||read(F.ROSTER_ORIGIN)!==F.VOYAGE)return false
    state=capture()
    pending=read(F.SCENARIO)===F.TACTICAL
    status()
    persist(orbit)
    return true
  }
  function prepare(){
    if(pending||invalid)return false
    return state?restore(state):!!game.startCrew(42,F.VOYAGE)
  }
  function resume(){
    if(tactical||!pending)return false
    switchScene(state,true)
    return true
  }
  // Stage 10 handoff. Either the formation currently on screen or the
  // last committed company is the sole source of people and inventory.
  function encounter(seed,site,location){
    if(tactical||pending||invalid)return false
    if(roster.open())return roster.depart(seed,site,location)
    const orbit=capture()
    const started=prepare()&&game.restartEncounter(seed,site,location)
    const ready=started&&capture()
    if(!restore(orbit))throw Error('Не удалось вернуть рейс')
    if(!ready)return false
    switchScene(ready)
    return true
  }
  $('ongoing').onclick=resume
  addEventListener('pagehide',()=>{
    if(state&&!tactical&&!roster.open())persist(capture())
  })
  return {load,prepare,save,resume,encounter,pending:()=>pending,exists:()=>!!state}
}
