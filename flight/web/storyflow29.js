// Short field discoveries and the same customer's follow-up at settlement.
// The contract and its dated receipt come from the campaign, never the DOM.
function storyClue(id,kind){
  switch(id){
    case F.STORY_CONVOY:return 'В журнале захваченного корабля четыре позывных пропавшего конвоя. Мара узнала их.'
    case F.STORY_SALT:return 'У причала Лея попросила место в вашем трюме. В клинике остановились холодильники.'
    case F.STORY_ECHO:return 'В файлах Сев нашёл лишнюю звуковую дорожку. Оригинал остался в студии.'
    case F.STORY_SHAFT:return (kind===F.JOB_SHIFT?'Пока вы поднимали смену, Ника услышала звонок':kind===F.JOB_URBAN?
      'В освобождённом районе Нике передали вызов':'В архиве Ника нашла вызов')+' из закрытой шахты.'
    case F.STORY_WARDS:return (kind===F.JOB_SHUTTLE?'На частоте вашего челнока':'На разгрузке')+' Ива поймала сигнал маяка из пропавшей партии лекарств.'
    case F.STORY_DEBT:return (kind===F.JOB_SALVAGE?'При сверке номеров снятых деталей':'В возвращённом архиве')+' Рея нашла вторую запись о продаже вашего первого корабля.'
    default:return ''
  }
}
function storyReason(id){
  const get=key=>storyRead(key,id)
  if(!get(F.STORY_SOURCE))return ''
  const kind=get(F.STORY_KIND)
  const name=['Перехват','Доставка','Архив','Выгрузка','Вывоз со склада','Вывод смены','Разбор сухогруза','Освобождение района'][kind]
  return name+' · '+storyPlace(get(F.STORY_CLIENT))+' · день '+get(F.STORY_DAY)+'. '+storyClue(id,kind)
}
function storyNext(kind){
  const job=(key,id=-1)=>game.readGame(F.JOB,id,key)
  const trace=storyRead(F.STORY_TRACE)
  if(trace>=0&&kind===job(F.JOB_KIND)){
    if(!job(F.JOB_RETURNING)&&job(F.JOB_ACTION)!==F.JOB_CLAIM)return ''
    return storyClue(trace,kind)
  }
  if(job(F.JOB_EVENT,0)!==F.JOB_COMPLETED)return ''
  const found=storyIds.find(id=>storyRead(F.STORY_SOURCE,id)===job(F.JOB_EVENT_ID,0)&&storyRead(F.STORY_OFFERED,id)===1)
  return found==null?'':storyClue(found,storyRead(F.STORY_KIND,found))
}
function storyLand(id,{panel,add,button,act,controls,help,cancel}){
  if(storyRead(F.STORY_STAGE,id)!==F.STORY_STAGE_ECHO||!storyRead(F.STORY_HERE,id))return false
  add(panel,'p','jobBody','«Сорок подписей, сорок один голос. Сводку уже подменили. Пока охрана не стёрла исходник, снимите копию с пульта студии».')
  add(panel,'div','storyStep','<span>Две волны охраны</span><b>3 раунда</b>')
  help('Займите терминал и подключитесь. Если отойдёте, копирование прервётся до возвращения. При отступлении запись и оплата пропадут.')
  const row=controls(),ready=read(F.CAN_DEPART)
  button(row,'jobMain','Войти в студию',act(F.STORY_LAND)).disabled=!ready
  cancel(row)
  if(!ready)help('Проверьте состав отряда и свободное место в трюме.')
  return true
}
function storyAftermath(outcome,labels,reasons){
  if(supplyAftermath(outcome,labels,reasons)||echoAftermath(outcome,labels,reasons)||convoyAftermath(outcome,labels,reasons))return
  const job=k=>game.readGame(F.JOB,-1,k)
  if(storyRead(F.STORY_STAGE)===F.STORY_STAGE_ECHO&&job(F.DATA_CELL)>=0){
    labels[F.VICTORY]='Запись получена'
    reasons[F.VICTORY]='Оригинал скопирован полностью. Вернитесь к Севу в местный порт и решите, кому отдать запись.'
    if(outcome!==F.VICTORY)reasons[outcome]='Скопировано '+Math.floor(100*job(F.DATA_PROGRESS)/job(F.JOB_DURATION))+'%. Неполную запись восстановить не удалось. Заказ закрыт без оплаты.'
    return
  }
  const id=storyRead(F.STORY_TRACE),kind=job(F.JOB_KIND)
  if(outcome!==F.VICTORY||id<0||kind<F.JOB_DOWNLOAD&&
    (kind!==F.JOB_HUNT||job(F.JOB_RETURNING)||read(F.GROUND_PLANET)>=0||
     game.readGame(F.FLEET,-1,F.FLEET_PENDING)!==(job(F.JOB_TARGET)&255)||
     read(F.SYSTEM_ID)!==(job(F.JOB_TARGET)>>16)))return
  // A random patrol on the approach is not a successful warehouse raid.
  if(kind>=F.JOB_DOWNLOAD&&![F.DATA_CELL,F.SHUTTLE_CRATE,F.SHIFT_STAGE,F.SALVAGE_PAD].some(key=>job(key)>=0)&&read(F.URBAN_KIND)<0)return
  reasons[outcome]+=' '+storyClue(id,kind)
}
