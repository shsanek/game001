// Display exactly one command per step. Only the core chooses the action,
// checks legality and consumes AP. Timing never enters the game snapshot.
function automaticTurns(scene){
  const panel=$('autoPanel'),info=$('autoInfo')
  const speed=$('autoSpeed'),pause=$('autoPause'),next=$('autoNext')
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const log=key=>game.readGame(F.LOG,0,key)
  const pilot=scene.pilot
  const running=()=>read(F.AUTOMATIC)===1
  let revision=-1,delay=0,rate=1,paused=false,showingResult=false

  function controls(){
    speed.textContent='×'+rate
    speed.title='Темп движения и автоматических ходов · ×'+rate+' · Переключить на ×'+(rate===4?1:rate*2)+' (Y)'
    speed.setAttribute('aria-label',speed.title)
    pause.textContent=paused?'Продолжить':'Пауза'
    pause.title=(paused?'Продолжить':'Остановить')+' автоматические ходы (Пробел)'
    pause.setAttribute('aria-pressed',String(paused))
  }
  function display(title,detail){
    info.innerHTML='<strong>'+title+'</strong><span>'+detail+'</span>'
  }
  function prepare(){
    revision=read(F.REVISION)
    showingResult=false
    panel.hidden=!running()
    if(panel.hidden)return
    const actor=read(F.ACTIVE),dest=read(F.AUTO_DESTINATION)
    const name=pilot(actor)
    if(scene.wide){
      const cell=unit(actor,F.CELL)
      if(cell<0){
        display('Ход противника','Вне обзора отряда')
        delay=read(F.INFILTRATION)===1?.035:.22
        return
      }
      scene.followCell(cell)
    }
    const leaving=read(F.BEACON_HOLDER)===actor?'Несёт маяк':unit(actor,F.MORALE)===F.FLEEING?'Бегство':
      actor<read(F.CREW_COUNT)&&read(F.WITHDRAWING)?'Отступление':''
    if(unit(actor,F.STUN_TURNS)){
      display(name+' · Оглушение','Пропуск хода')
      delay=.55
      return
    }
    const status=unit(actor,F.AP)+' ОД · Усталость '+unit(actor,F.FATIGUE)+'/'+unit(actor,F.MAX_FATIGUE)
    if(dest>=0&&game.readGame(F.TILE,dest,F.OCCUPANT)<0&&game.previewPath(actor,dest)){
      const cost=k=>game.routeInfo(0,k)
      display(name+' · '+(leaving||'Переход')+' на гекс '+(dest+1),
        cost(F.PATH_AP)+' ОД · +'+cost(F.PATH_FATIGUE)+' уст.')
      delay=read(F.INFILTRATION)===1?.4:.8
    }else if(dest>=0&&game.previewAttack(actor,dest)){
      const a=game.actionInfo
      const type=faunaAction(unit(actor,F.SPECIES),a(F.ACTION_TYPE))
      const stance=a(F.SELF_TARGET)
      const detail=stance?moduleSkill(game,F,a(F.ACTION_TYPE)).effect:String(a(F.PROBABILITY)).replace('.',',')+'%'
      display(stance?name:name+' → '+pilot(a(F.VICTIM)),type+' · '+detail+
        ' · '+a(F.VALUE)+' ОД · +'+a(F.EXTRA)+' уст.')
      delay=.75
    }else if(read(F.AUTO_EQUIP)>=0){
      const slot=read(F.AUTO_EQUIP)
      display(name+' · Смена снаряжения',itemNames[game.itemInfo(actor,slot,F.KIND)]+' · '+read(F.EQUIP_AP)+' ОД')
      delay=.6
    }else{
      display(name+' · '+(leaving||'Конец хода'),status)
      delay=read(F.INFILTRATION)===1?.1:.28
    }
  }
  function step(){
    if(!running()||!$('battleLog').hidden)return
    const actor=read(F.ACTIVE),from=unit(actor,F.CELL)
    if(!scene.advance(F.AUTO_STEP)){
      paused=true
      controls()
      display('Ход остановлен','Не удалось выполнить команду')
      return
    }
    const result=scene.report()
    const event=log(F.EVENT)
    const intent=battleIntent(F,log(F.AI_INTENT))
    if(!running()){
      if(result&&read(F.OUTCOME)===F.ONGOING)note(result)
      prepare()
      return
    }
    revision=read(F.REVISION)
    showingResult=true
    if(result){
      const parts=result.split(' · ')
      display(intent||parts.slice(0,2).join(' · '),intent?result:parts.slice(2).join(' · '))
      delay=1.35
    }else if(event===F.SALVAGE_TAKEN||event===F.SALVAGE_STOWED){
      display('Артель «Скат» · '+salvageParts[log(F.ITEM_SLOT)],event===F.SALVAGE_TAKEN?'Деталь снята':'Груз в челноке')
      delay=.7
    }else if(event===F.EVACUATION){
      display(pilot(actor)+' покинул поле',log(F.TARGET)<0?'Вне обзора':'Гекс '+(log(F.TARGET)+1))
      delay=.55
    }else if(event===F.MOVED||event===F.INTERRUPTED){
      if(scene.wide&&(from<0||log(F.TARGET)<0)){
        const now=unit(actor,F.CELL)
        if(now>=0)scene.followCell(now)
        display(pilot(actor),now<0?'Вне обзора':(intent||'В поле зрения')+' · Гекс '+(now+1))
        delay=now<0?(read(F.INFILTRATION)===1?.035:.13):.65
        return
      }
      display(pilot(actor)+' · '+(intent||(event===F.INTERRUPTED?'Остановка':'Переход')),
        'Гексы '+(from+1)+' → '+(log(F.TARGET)+1)+' · '+log(F.VALUE)+' ОД · +'+log(F.EXTRA)+' уст.')
      delay=.52
    }else prepare()
  }
  function tick(dt){
    // Keep the result and the camera on this command until its final
    // footfall and any reactions have played. The button for an explicit
    // single step remains live, as do the pause and speed controls.
    if(scene.playing){
      if(panel.hidden&&running())
        display('Следующий ход · '+pilot(read(F.ACTIVE)),'Завершается предыдущее действие')
      panel.hidden=!running()
      if(showingResult&&!paused&&!document.hidden)delay=Math.max(0,delay-dt*rate)
      return
    }
    if(revision!==read(F.REVISION)||panel.hidden===running())prepare()
    if(panel.hidden||paused||!$('battleLog').hidden||document.hidden||scene.camera.gliding)return
    delay-=dt*rate
    if(delay<=0){
      if(showingResult)prepare()
      else step()
    }
  }
  speed.onclick=()=>{rate=rate===4?1:rate*2;controls()}
  pause.onclick=()=>{paused=!paused;controls()}
  next.title='Выполнить одно действие и остановиться (Enter)'
  function hold(){paused=true;controls()}
  next.onclick=()=>{hold();step()}
  controls()
  prepare()
  return {tick,running,hold,get rate(){return rate}}
}
