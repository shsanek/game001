// Both slots contain a complete C++ snapshot. Even a failed write leaves
// the previous value in place. Never clear a slot to make room for a save.
function campaignSlots(){
  const auto={key:saveKey},manual={key:saveKey+'.manual'}
  const warning=$('voyageWarning')
  let storage,stale=false
  const unavailable='Хранилище недоступно. Рейс останется только в этой вкладке.'
  const conflict='Рейс изменён в другой вкладке. Для записи обновите страницу.'
  const read=slot=>storage.getItem(slot.key)??null
  function fail(text){
    warning.textContent=text
    if($('titleScreen').open)$('titleNotice').textContent=text
    return false
  }
  try{
    storage=localStorage
    auto.value=read(auto)
    manual.value=read(manual)
  }catch{storage=null;fail(unavailable)}
  function changed(){
    stale=true
    return fail(conflict)
  }
  // Also catch a change followed by a rollback to the original bytes.
  addEventListener('storage',e=>{
    if(e.key===null||e.key===auto.key)changed()
    if(e.key===manual.key)manual.stale=true
  })
  function current(slot){
    if(stale||read(auto)!==auto.value)return changed()
    if(slot===manual&&(manual.stale||read(manual)!==manual.value)){
      manual.stale=true
      return fail('Ручное сохранение изменено в другой вкладке. Обновите страницу.')
    }
    return true
  }
  function write(slot,data){
    if(!storage)return fail(unavailable)
    try{
      const next=data?encodeSnapshot(data):null
      if(!current(slot))return false
      if(next!==slot.value){
        if(next===null)storage.removeItem(slot.key)
        else storage.setItem(slot.key,next)
        if(read(slot)!==next)return changed()
        slot.value=next
      }
      if(slot===auto)warning.textContent=''
      return true
    }catch(error){
      const reason=error.name==='QuotaExceededError'?'В хранилище нет места.':'Ошибка записи.'
      return fail(reason+' '+(slot===auto?'Рейс не сохранён.':'Ручной слот не обновлён.'))
    }
  }
  function bytes(slot){
    if(!slot.value||slot.value.length>4*Math.ceil(game.saveCapacity()/3))return null
    try{return Uint8Array.from(atob(slot.value),c=>c.charCodeAt(0))}catch{return null}
  }
  function loadManual(){
    try{return storage&&current(manual)?bytes(manual):null}
    catch{fail(unavailable);return null}
  }
  return {
    auto:()=>bytes(auto),loadManual,save:data=>write(auto,data),
    saveManual:data=>write(manual,data),remove:()=>write(manual,null),
    get exists(){return auto.value!=null},get hasManual(){return manual.value!=null},
    get available(){return !!storage&&!stale&&!manual.stale}
  }
}

// A different scenario, damaged world or invalid battle is rejected by
// the same decoder before it can replace the active board or modal holds.
function restoreCampaignBytes(engine,bytes){
  if(!bytes||!bytes.length||bytes.length>engine.saveCapacity())return 0
  new Uint8Array(engine.memory.buffer,engine.savePtr(),bytes.length).set(bytes)
  return engine.restoreCampaign(bytes.length,campaignMode)
}
