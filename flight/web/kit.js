// The same silhouettes appear in the ship's stores, loadout and tactical HUD.
// The service set keeps its old marks. Catalogue designs follow it by ID.
const itemGlyphs=[
  ['#85f6fa','<path stroke="#bcecf0" fill="#366675" d="M5 3h10v6h-5v14h5v6H5l-3-4V7zM27 3H17v6h5v14h-5v6h10l3-4V7z"/>'+
    '<path fill="#d0e9e9" stroke="none" d="M5 3h10v6H5zM17 3h10v6H17zM5 23h10v6H5zM17 23h10v6H17z"/>'+
    '<path d="M8 6h4m8 0h4M8 26h4m8 0h4M6 11v10m20-10v10" stroke="#1dbfc6" stroke-width="2.6"/>'+
    '<path fill="#17d8eb" stroke="#adfaff" d="m16 9 7 6H9zm0 14 7-6H9z"/><path fill="#fff" d="M13 16h6l-3 2z"/>'],
  ['#93bafe','<path fill="#314e91" stroke="#a1b9f4" d="M3 5h8l3 5v12l-3 5H3z"/>'+
    '<path fill="#5776db" d="M18 5a14 14 0 0 1 0 22l-5-7v-8z"/><path fill="#9ae2ff" d="M23 2a20 20 0 0 1 0 28l-4-4a14 14 0 0 0 0-20z"/>'+
    '<path stroke="#eff4ff" d="M5 8v16M25 5l-2 2m4 4-2 1m3 4h-3m2 5-2-1m0 7-2-2"/><circle fill="#fff" cx="11" cy="16" r="5"/>'],
  ['#e1a3ff','<path fill="#8688ad" stroke="#dad8ec" d="m16 1 15 15-15 15L1 16z"/>'+
    '<path stroke="#74549b" fill="#382856" d="M3 11 7 5l7-3 8 1 6 6 2 7-2 7-6 6-8 1-7-3-4-6z"/>'+
    '<circle cx="16" cy="16" r="11.5" stroke-width="2.3" stroke="#ec98ff" fill="#261b35"/><circle cx="16" cy="16" r="8" fill="#ee7eff"/>'+
    '<circle cx="16" cy="16" r="5.5" stroke="none" fill="#fff"/><path d="m9 12 3-3" stroke="#fff"/>'],
  ['#ffc273','<path fill="#8f4922" stroke="#f59146" d="M2 7 9 2l8 6-6 9 6 8-7 5-8-7 5-7zM30 7l-7-5-8 6 6 9-6 8 7 5 8-7-5-7z"/>'+
    '<path fill="#ff7f2d" stroke="none" d="M2 7 9 2l8 6-5 5zm28 16-8 7-7-5 6-8zM23 2l7 5-6 9-5-5zM2 23l5-7 6 6-4 5z"/>'+
    '<path fill="#b9c9c7" stroke="#e1e4dc" d="M2 11l6 3-3 5-3-1zm28 9-6-3 3-5 3 1z"/><path fill="#ffdf53" stroke="#fff1b1" d="m18 7-8 10h6l-1 8 7-11h-6z"/>'],
  ['#a8e8b3','<path fill="#426456" d="M12 3h8v4h4l2 3v16l-3 3H9l-3-3V10l2-3h4z"/>'+
    '<path fill="#0f342e" stroke="#92b9bc" d="M9 10h14v16H9z"/><path d="M12 7h8M12 23h8m-8-5h8m-8-5h8" stroke="#89f5a1" stroke-width="2.6"/>'+
    '<path stroke="#f0ffee" d="M12 13h3M12 18h3M12 23h3"/><path stroke="#d7bb88" d="M14 4h4"/>'],
  ['#d3dfe9','<path fill="#9dbdca" d="M5 13V9l3-5 5-2h6l5 2 3 5v4H5Z"/><path fill="#18374a" d="M5 10h22v12l-4 5h-2V15H11v12H9l-4-5Z"/><path fill="#94f6ff" stroke="none" d="M11 10h10v3H11z"/><path d="M3 14h5v9H3zM24 14h5v9h-5zM24 24l-4 4h-5"/><path d="M3 17v4m26-4v4" stroke="#fd9f44" stroke-width="2"/>'],
  ['#c5dae0','<path fill="#4a697b" d="M8 5h4v3h8V5h4l5 4v8h-5v11H8V17H3V9z"/><path fill="#a6c0cd" d="M7 11h18v10H7zM3 8h4v8H3zm22 0h4v8h-4z"/><path fill="#192d3e" stroke="none" d="M9 12h14v5H9z"/><path d="M11 14.5h6" stroke="#89f8ff"/><path d="M19 14.5h2M4 17h3m18 0h3" stroke="#fd9f44" stroke-width="2"/><path d="M11 24h10"/>'],
  ['#8c929a','<path d="M10 5H5v5m17-5h5v5M5 22v5h5m12 0h5v-5" fill="none"/>'],
  ...designMarks
]
function itemIcon(kind){
  const [ink,shape]=itemGlyphs[kind]||itemGlyphs[F.EMPTY_GEAR]
  return '<svg class="itemIcon" aria-hidden="true" viewBox="0 0 32 32" width="32" height="32" style="color:'+ink+
    '"><g stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" fill="#35414b">'+shape+'</g></svg>'
}

// A selection contains a slot and, optionally, the serial of a candidate.
// Rows can move after a sale, assignment or recovery. Never commit by row.
function shipInventory({person,name,remember,render,prepare}){
  const slots=['crewModule','crewBackup','crewBattery','crewSpare','crewHelmet','crewSuit']
  const places=['В руках','Сумка · модуль','Питание','Сумка · ячейка','Голова','Тело']
  const labels=['В руки','В сумку','Подключить','В сумку','Надеть','Надеть']
  const filter=$('kitFilter'),list=$('kitList')
  stockFilter(filter,false,'all')
  const bag=s=>s===F.BACKUP||s===F.SPARE
  const get=(s,k)=>game.personItem(owner,s,k)
  const cargo=(i,k)=>game.readGame(F.CARGO,i,k)
  const project=(source,id,s,k)=>game.fitInfo(source,id,owner,s,k)
  const fits=(i,s)=>project(F.CARGO,i,s,F.LOAD_AFTER)>=0
  const why={[F.SLOT_EMPTY]:'Сумка пуста',[F.SAME_CHARGE]:'Заряд одинаковый',[F.EMPTY_CELL]:'Ячейка пуста',
    [F.BROKEN_MODULE]:'Модуль сломан',[F.TIRED]:'Не хватает сил',[F.BAD_ACTOR]:'Смена недоступна'}
  let owner=0,target=F.MODULE,serial=-1,live=false,locked=false,dragging=null,inspecting=false
  function reset(selection=-1,slot=F.MODULE){
    target=slots[slot]?slot:F.MODULE
    serial=selection
    inspecting=selection>=0
    filter.value='all'
    list.scrollTop=0
  }
  function find(){
    if(serial<0)return -1
    for(let i=0;i<read(F.CARGO_COUNT);i++)if(cargo(i,F.SERIAL)===serial)return cargo(i,F.IN_WORKSHOP)===1?-1:i
    return -1
  }
  function cancel(){
    if(!inspecting)return false
    inspecting=false
    serial=-1
    show()
    $(slots[target]).focus()
    return true
  }
  function prepared(active){
    // Keep an inspected item in view when it moves from bag to hand.
    const follow=inspecting&&target===active+1&&serial<0
    reset(-1,active)
    inspecting=follow
  }
  const personal=s=>gearData(k=>get(s,k))
  function draw(item,where){
    const title=item.cell?'Ячейка':item.title
    const fill=item.empty?'':('<span class="condition '+(item.cell?'charged':item.amount<item.max?'worn':'')+'">'+
      '<i style="width:'+100*item.amount/item.max+'%"></i></span>')
    return itemIcon(item.kind)+'<span class="gearLabel"><small>'+where+'</small><span><b>'+title+'</b>'+
      (item.empty?'':'<em>'+item.value+'</em>')+'</span>'+fill+'</span>'
  }
  function chooseSlot(s){
    const i=find()
    if(i<0&&inspecting&&target===s)return cancel()
    if(i<0||!fits(i,s))serial=-1
    inspecting=true
    target=s
    show()
  }
  // Keep the source node mounted for the whole drag. A drop uses the same
  // serial and command as the explicit buttons. Invalid drops do nothing.
  const hold=$('kitHold')
  function dragItem(button,item,s,i){
    button.draggable=!item.empty&&!locked
    button.ondragstart=e=>{
      if(!button.draggable)return e.preventDefault()
      closeStockTip()
      dragging={item,s,i}
      e.dataTransfer.effectAllowed='move'
      e.dataTransfer.setData('text/plain',item.title)
      hold.classList.toggle('landing',i<0&&live&&!!read(F.CAN_STOW))
      slots.forEach((id,index)=>$(id).classList.toggle('landing',canDrop(index)))
    }
    button.ondragend=stopDrag
  }
  function stopDrag(){
    dragging=null
    hold.classList.remove('landing')
    slots.forEach(id=>$(id).classList.remove('landing'))
  }
  function canDrop(destination){
    if(!dragging||locked)return false
    const {s,i}=dragging
    if(destination<0)return i<0&&live&&!!read(F.CAN_STOW)
    if(i>=0)return fits(i,destination)
    return destination===(s^1)&&get(Math.max(s,destination),F.SWAP_REASON)===F.READY
  }
  function dropAt(button,destination){
    button.ondragover=e=>{if(canDrop(destination))e.preventDefault()}
    button.ondrop=e=>{
      if(!canDrop(destination))return
      e.preventDefault()
      const {item,s,i}=dragging
      stopDrag()
      if(destination<0)return commit(F.STOW_ITEM,s,item.id,item)
      if(i>=0)return commit(F.FIT_CARGO,destination,item.id,item)
      prepare(Math.max(s,destination))
    }
  }
  dropAt(hold,-1)
  const slotLayout=[[F.MODULE,F.HELMET],[F.BATTERY,F.SUIT],[F.BACKUP,F.SPARE]]
  slotLayout.forEach((row,y)=>row.forEach((s,x)=>{
    const control=$(slots[s])
    dropAt(control,s)
    control.onkeydown=e=>{
      if(!e.code.startsWith('Arrow'))return
      e.preventDefault()
      const dx={ArrowLeft:-1,ArrowRight:1}[e.code]||0
      const dy={ArrowUp:-1,ArrowDown:1}[e.code]||0
      const adjacent=slotLayout[y+dy]?.[x+dx]
      if(adjacent!==undefined)$(slots[adjacent]).focus()
      else if(dx>0)Array.from(list.children).find(entry=>entry.tabIndex===0)?.focus()
    }
  }))
  function drawHold(){
    const n=live?read(F.CARGO_COUNT):0
    $('holdName').textContent=live?'Склад · '+n:'Действия'
    filter.hidden=!n
    const offset=list.scrollTop
    list.textContent=''
    let selected
    for(const item of live?stockItems(F.CARGO):[]){
      if(!matchStock(item,filter.value))continue
      const button=stockTile(list,item,item.id===serial,false,()=>{
        if(item.id===serial)return cancel()
        serial=item.id
        inspecting=true
        show()?.focus()
      },()=>stockHelp(item,owner,target,false))
      button.disabled=item.reserved||locked
      if(!item.reserved&&!item.commodity)dragItem(button,item,-1,item.index)
      if(item.id===serial)selected=button
    }
    stockNavigation(list,selected,()=>$(slots[target]).focus())
    list.scrollTop=offset
    const note=$('holdNote')
    note.hidden=!!list.children.length
    if(live)stockEmpty(note,n)
    else note.innerHTML=stockSkills(owner,person(owner,F.AVAILABLE_ACTIONS),get(F.BATTERY,F.CONDITION)).map(row=>'<div>'+row+'</div>').join('')||
      '<b>Нет действий</b>Проверьте модуль и заряд.'
    note.classList.toggle('practiceMoves',!live)
    $('kitResources').textContent=live?'Заряды '+read(F.AMMUNITION)+' · Ремкомплекты '+amountText(read(F.REPAIR_KITS)):
      'Учебное снаряжение'
    return selected
  }
  function button(id,text,action,reason=''){
    const b=$(id)
    b.hidden=!text
    b.disabled=!!reason||locked
    b.textContent=reason||text
    b.title=reason||text
    b.onclick=()=>{if(!b.hidden&&!b.disabled)action()}
  }
  function commit(cmd,s,id,item){
    if(!live||locked)return
    const ok=cmd===F.REPAIR_CARGO?game.act(cmd,id,0,0):game.act(cmd,owner,s,id)
    if(!ok)return render('Вещь уже недоступна. Выберите её ещё раз.')
    const report=cmd===F.REPAIR_CARGO?'Очередь ремонта обновлена.':
      cmd===F.STOW_ITEM?name(owner)+' → склад · '+item.title:
      name(owner)+' · '+places[s]+' · '+item.title
    if(cmd!==F.REPAIR_CARGO){
      serial=-1
      inspecting=false
      filter.value='all'
      target=s
    }
    remember()
    render(report+(!person(owner,F.AVAILABLE_ACTIONS)?' · Нет действий у бойца':''))
    if(cmd!==F.REPAIR_CARGO)$(slots[s]).focus()
  }
  function detail(i){
    if(i>=0&&cargo(i,F.TRADE_KIND)>=0){
      $('kitInfo').innerHTML=commodityHelp(commodityItem(F.CARGO,i))+'<br>Откройте рынок в порту для продажи.'
      for(const id of ['kitApply','kitAlternate','kitRepair'])button(id,'')
      button('kitCancel','Закрыть',cancel)
      return
    }
    const equipped=personal(target),fromHold=i>=0,swap=!fromHold&&bag(target)
    const item=fromHold?gearData(k=>cargo(i,k)):equipped
    const destination=swap?target-1:target
    const next=k=>project(fromHold?F.CARGO:F.PERSON,fromHold?i:swap?target:-1,destination,k)
    const gate=swap?get(target,F.SWAP_REASON):F.READY
    const allowed=live&&read(F.CAN_STOW)
    const change=fromHold||swap&&gate===F.READY
    const fit=change?fitProjection(owner,destination,next):null
    const repair=!live?'':!read(F.REPAIR_KITS)?'Нужны ремкомплекты':
      !fromHold?'Ремонт в пути':cargo(i,F.IN_REPAIR)?'В очереди ремонта':'Полный ремонт'
    let info=stockGear(item,owner,fit,false,true,change?'':places[target],repair)
    if(!change&&!item.empty){
      if(bag(target))info+='<div class="stockNote">В сумке вещь вдвое легче.</div>'
      if(allowed){
        const remove=k=>project(F.PERSON,-1,target,k)
        const actions=remove(F.AVAILABLE_ACTIONS)
        info+='<div class="stockFacts">'+stockFact('stamina','Силы без вещи',remove(F.CAPACITY_AFTER))+
          (person(owner,F.AVAILABLE_ACTIONS)!==actions?stockFact('skill','Действия',stockActions(actions)):'')+'</div>'
      }
    }
    $('kitInfo').innerHTML=info
    if(change&&!bag(destination)){
      fittingPortrait($('crewFace'),owner,fromHold?F.CARGO:F.PERSON,fromHold?i:target,destination)
      $('kitPreview').hidden=false
      $('kitPreview').textContent='Примерка · '+item.title+(item.mask?' · '+combatRole(F,fit.nextRole).name:'')
    }
    const stow=()=>commit(F.STOW_ITEM,target,equipped.id,equipped)
    const blocked=allowed?'':'Склад заполнен'
    if(fromHold){
      const other=target^1
      button('kitApply',labels[target]+' · '+name(owner),()=>commit(F.FIT_CARGO,target,item.id,item))
      button('kitAlternate',fits(i,other)?'Сравнить · '+labels[other].toLowerCase():'',()=>chooseSlot(other))
    }else{
      const move=()=>prepare(target)
      button('kitApply',swap?'Взять из сумки':live&&!item.empty?'Снять на склад':'',swap?move:stow,swap?why[gate]:blocked)
      button('kitAlternate',swap&&live&&!item.empty?'Снять на склад':'',stow,blocked)
    }
    button('kitRepair',fromHold&&!item.cell&&item.amount<item.max?
      (cargo(i,F.IN_REPAIR)?'Снять с ремонта':'В ремонт'):'',()=>commit(F.REPAIR_CARGO,target,item.id,item))
    button('kitCancel',fromHold?'Отмена':'Закрыть',cancel)
    $('kitInfo').scrollTop=0
  }
  function show(member=owner,enabled=live,busy=locked){
    closeStockTip()
    if(member!==owner&&serial<0)inspecting=false
    owner=member;live=enabled;locked=busy
    const i=find()
    if(i>=0&&cargo(i,F.TRADE_KIND)<0&&!fits(i,target))target=slots.findIndex((_,s)=>fits(i,s))
    if(i<0&&serial>=0){serial=-1;inspecting=false}
    const load=person(owner,F.LOAD)
    $('kitCompare').hidden=!inspecting||locked
    $('kitPreview').hidden=true
    outfitPortrait($('crewFace'),owner)
    slots.forEach((id,s)=>{
      const item=personal(s),b=$(id)
      b.setAttribute('aria-pressed',String(inspecting&&s===target))
      b.classList.toggle('compatible',i>=0&&fits(i,s))
      b.title=places[s]+' · '+itemLabel(item)
      b.setAttribute('aria-label',b.title)
      b.innerHTML=draw(item,places[s])
      b.onclick=()=>{if(!locked)chooseSlot(s)}
      stockHint(b,()=>{
        if(i>=0&&fits(i,s))return stockHelp({...gearData(k=>cargo(i,k)),source:F.CARGO,index:i},owner,s,false)
        const swap=bag(s)&&get(s,F.SWAP_REASON)===F.READY
        const fit=swap?fitProjection(owner,s-1,k=>project(F.PERSON,s,s-1,k)):null
        return stockGear(item,owner,fit,false,false,places[s])
      })
      dragItem(b,item,s,-1)
    })
    for(const s of [F.BACKUP,F.SPARE]){
      const key=s===F.SPARE?'prepareBattery':'prepareModule'
      const item=personal(s),gate=get(s,F.SWAP_REASON)
      const reason=item.empty?(s===F.SPARE?'Нет ячейки':'Нет модуля'):why[gate]
      button(key,s===F.SPARE?'Подключить':'В руки',()=>prepare(s),reason)
      $(key).setAttribute('aria-label',reason||(s===F.SPARE?'Подключить ячейку из сумки':'Взять «'+item.title+'» из сумки'))
      $(key).title=reason||'Из сумки · 0 ОД · '+itemLabel(item)+' · Нагрузка '+load+' → '+get(s,F.LOAD_AFTER)
    }
    const selected=drawHold()
    if(inspecting&&!locked)detail(i)
    else $('kitInfo').innerHTML=''
    // The port prepares the roster before showModal. Reveal the serial
    // after the comparison has taken its share of the available height.
    if(selected){
      const reveal=()=>selected.scrollIntoView?.({block:'nearest',inline:'nearest'})
      if($('crewScreen').open)reveal()
      else globalThis.queueMicrotask?.(reveal)
    }
    return selected
  }
  filter.onchange=()=>{serial=-1;inspecting=false;list.scrollTop=0;show()}
  return {show,reset,cancel,prepared,focus:()=>$(slots[target]).focus()}
}
