// The order carries a verb, a target and the revision on which the player
// confirmed their selection. The pointer can preview, but never arm an order.
function orderPanel(game,F,read,$,pilot,combat,locked,selectActive,storage,storageKey,resumed,ground,framePipe,scrap){
  const button=$('move'),label=$('route'),details=$('details'),strip=$('orders')
  const unit=(id,key)=>game.readGame(F.UNIT,id,key)
  const tile=(id,key)=>game.readGame(F.TILE,id,key)
  const log=key=>game.readGame(F.LOG,0,key)
  const cost=(ap,fatigue)=>ap+' ОД · +'+fatigue+' уст.'
  const number=n=>String(n).replace('.',',')
  const distance=id=>{
    const from=unit(read(F.ACTIVE),F.CELL)
    const n=game.hexDistance(from,id)
    return n===0&&id!==from?'по вертикали':n
  }
  const selected=()=>read(F.SELECTED)
  const pinned=()=>selected()!==unit(read(F.ACTIVE),F.CELL)
  const occupant=id=>tile(id,F.VISIBLE)?tile(id,F.OCCUPANT):-1
  const enemy=id=>occupant(id)>=read(F.BATTLE_LIMIT)
  const district=()=>read(F.DISTRICT_LAYOUT)===19
  const surveyed=id=>!district()||id>=0&&tile(id,F.EXPLORED)===1&&tile(id,F.DISTRICT_PART)!==F.LOT_VOID
  const messages={
    [F.TOO_FAR]:'Слишком далеко',[F.NO_CONTACT]:'Нет контакта',[F.POINT_BLANK]:'Слишком близко',
    [F.ENGAGED]:'Под контролем',[F.OBSCURED]:'Нет обзора',[F.EMPTY_CELL]:'Нет заряда',
    [F.BROKEN_MODULE]:'Модуль сломан',[F.NO_MODULE]:'Нет модуля',[F.NO_PULSE]:'Нужен контакт',
    [F.ALREADY_TAUNTED]:'Уже вызван',[F.BAD_SKILL]:'Нет такого навыка',[F.BAD_TARGET]:'Нужен противник',[F.BAD_ACTOR]:'Чужой ход',
    [F.NO_LANDING]:'Некуда оттолкнуть',[F.IMMUNE]:'Цель защищена',[F.ACTIVE_STANCE]:'Уже действует',
    [F.NO_AP]:'Не хватает ОД',[F.TIRED]:'Не хватает сил'
  }
  let choices=[],chosen=null,armed=null,owner=-1
  // Generated campaigns keep the uncommitted order with its target in
  // the C++ snapshot. Exercises still use their separate per-board hint.
  const onboard=read(F.SYSTEMS)>0
  function fingerprint(){
    return new DataView(game.memory.buffer).getUint32(game.savePtr()+game.saveSize()-4,true)
  }
  function remember(persist=false){
    if(onboard){
      const order=chosen?.reason===F.BROKEN_MODULE||chosen?.reason===F.EMPTY_CELL?null:chosen
      if(game.act(F.PLAN_ORDER,read(F.ACTIVE),order?.cmd??-1,order?.id??0)&&persist)
        journey.save()
      return
    }
    if(!storage)return
    try{
      const data=chosen?[fingerprint(),chosen.cmd,chosen.id]:[]
      storage.setItem(storageKey,JSON.stringify(data))
    }catch{storage=null}
  }
  function resume(){
    if(onboard&&read(F.PLANNED_COMMAND)>=0){
      chosen=choices.find(item=>item.cmd===read(F.PLANNED_COMMAND)&&item.id===read(F.PLANNED_ACTION))
      return
    }
    if(!storage)return
    try{
      const old=storage.getItem(storageKey)
      if(!old)return
      const [stamp,cmd,id]=JSON.parse(old)
      if(stamp!==fingerprint())return
      chosen=choices.find(item=>item.cmd===cmd&&item.id===id)
      if(onboard&&chosen){
        // Consume an old hint only after its replacement was written.
        remember()
        if(journey.save()&&storage.getItem(storageKey)===old)storage.removeItem(storageKey)
      }
    }catch{}
  }
  const intent=$('intent'),face=$('targetFace')
  const step={cmd:F.MOVE,id:0,name:'Идти',hint:'Цифры показывают расход ОД. Между союзниками нужен свободный гекс. Остановиться можно только на свободном гексе.'}
  // A pair of footprints, an impact arc, a pulse and a converging ring.
  // Active perks reuse the engravings from the crew tree.
  function icon({cmd,id}){
    if(cmd===F.USE_PIPE)return '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="15" rx="10" ry="5"/><path d="M7 11v9m10-9v9M7 14h10m-10 3h10M12 2v8m-4-4 4 4 4-4"/></svg>'
    if(cmd===F.USE_PERK)return perkEngraving(id)
    const drawings=[
      '<path fill="currentColor" d="M5 6q6-3 5 9l-5 1q-4-7 0-10m1 12 4-1 1 4-4 1zm13-16q4 3 0 10l-5-1q-1-12 5-9m-5 11 4 1-1 4-4-1z"/>',
      '<path d="M5 3c17 3 16 15 0 18M3 6c9 3 10 10 0 12" stroke-width="2.3"/><path fill="currentColor" d="m18 7 1 4 4 1-4 1-1 4-1-4-4-1 4-1z"/>',
      '<path d="M3 6h7M1 12h6m-4 6h7M18 3q8 9 0 18"/><path fill="currentColor" d="m8 12 7-6 4 6-4 6z"/><path d="M12 12h3" stroke="#fff"/>',
      '<circle cx="12" cy="12" r="8"/><path d="M1 12h5m12 0h5M12 1v5m0 12v5"/><path fill="currentColor" d="m8 12 4-5 4 5-4 5z"/>'
    ]
    const path=moduleGlyph(F,id)
    const glyph=cmd===F.MOVE?drawings[0]:path?'<path d="'+path+'"/>':
      drawings[id>=F.GLINT_PULSE?(id-F.GLINT_PULSE)%2+2:id+1]
    return '<svg viewBox="0 0 24 24" aria-hidden="true">'+glyph+'</svg>'
  }
  function options(actor){
    const list=[step]
    const mask=game.itemInfo(actor,F.MODULE,F.ACTION_MASK)
    const role=unit(actor,F.COMBAT_ROLE)
    for(const id of abilityNames.keys()){
      if(!hasAction(mask,id))continue
      const skill=moduleSkill(game,F,id,actor)
      skill.hint=fieldName(actor,game.itemInfo(actor,F.MODULE,F.KIND))+' · '+skill.hint
      const sight=unit(actor,F.SIGHT_RANGE)
      skill.range=skillRange(skill.self,skill.min,Math.min(skill.reach,sight))
      const reason=!game.itemInfo(actor,F.MODULE,F.CONDITION)?F.BROKEN_MODULE:
        skill.charge&&!unit(actor,F.CHARGES)?F.EMPTY_CELL:
        skill.charge&&!skill.angle&&unit(actor,F.CONTROL_COUNT)?F.ENGAGED:
        skill.self&&(unit(actor,F.DEFLECTING)||unit(actor,F.GUARDING))?F.ACTIVE_STANCE:F.READY
      const family=role===F.ROLE_HYBRID?(skill.charge?F.ROLE_RANGED:F.ROLE_CLOSE):role
      list.push({cmd:F.ATTACK_SKILL,...skill,reason,color:combatRole(F,family).color})
    }
    for(let id=0;id<F.PERK_COUNT;id++){
      const get=k=>game.perkInfo(actor,id,k)
      if(!get(F.PERK_KNOWN)||get(F.PERK_AP)<0)continue
      const [name,hint]=perkCatalog[id],self=![F.PERK_PASSAGE,F.PERK_EXCHANGE,F.PERK_TAUNT].includes(id)
      const invalid=id===F.PERK_TAUNT?'Нужен противник в строю':id===F.PERK_EXCHANGE?'Нужен союзник':id===F.PERK_PASSAGE?'Нужен пустой гекс':
        id===F.PERK_REST?'Нет усталости':id===F.PERK_RALLY?'Нет нуждающихся':'Уже действует'
      list.push({cmd:F.USE_PERK,id,name,ap:get(F.PERK_AP),fatigue:get(F.PERK_FATIGUE),hint,self,invalid,range:get(F.PERK_RANGE),
        reason:self?get(F.PERK_REASON):F.READY})
    }
    const end=tile(unit(actor,F.CELL),F.PIPE_END)
    if(end>=0){
      const pipe=k=>game.readGame(F.PIPE,end,k)
      const id=pipe(F.PIPE_EXIT)
      if(id>=0)list.push({cmd:F.USE_PIPE,id,name:'Труба',color:'#ffbb73',self:true,end,
        ap:pipe(F.PIPE_AP),fatigue:pipe(F.PIPE_FATIGUE),busy:pipe(F.PIPE_BUSY),
        hint:'Спуститься в люк и выйти за стеной. Патруль может заметить бойца на выходе.',
        reason:pipe(F.PIPE_REASON)})
    }
    for(const item of list.slice(1)){
      item.price=cost(item.ap,item.fatigue)
      item.block=item.cmd===F.USE_PIPE&&item.busy?'Выход занят':item.reason===F.BAD_TARGET?item.invalid:messages[item.reason]||
        (item.ap>unit(actor,F.AP)?messages[F.NO_AP]:
          unit(actor,F.MAX_FATIGUE)-unit(actor,F.FATIGUE)<item.fatigue?messages[F.TIRED]:'')
    }
    return list
  }
  let markup=''
  function drawStrip(current){
    const html=choices.map((item,key)=>{
      const {name,price,hint,block}=item
      const shortcut=item.cmd===F.USE_PIPE?'U':key===10?'R':key
      const reach=item.cmd===F.ATTACK_SKILL?item.range:''
      const range=reach&&!item.self?'Дальность '+reach:reach
      const title=[name+' ('+shortcut+')',price,range,block,hint].filter(Boolean).join(' · ')
      const fee=item.cmd===F.MOVE?'':item.ap+' ОД'
      const tone=item.color?' style="--role-color:'+item.color+'"':''
      return '<button data-order="'+key+'"'+tone+' title="'+title+'" aria-label="'+title+'" aria-keyshortcuts="'+shortcut+
        '" class="'+(block?'limited':'')+'" aria-pressed="'+(current===item)+'"><kbd>'+shortcut+'</kbd>'+icon(item)+
        '<b>'+name+'</b><small>'+fee+'</small>'+(reach?'<span class="orderRange"'+(item.self?' data-self':'')+'>'+reach+'</span>':'')+'</button>'
    }).join('')
    if(markup===html)return
    markup=html
    const focused=document.activeElement?.closest?.('#orders button')?.dataset.order
    strip.innerHTML=html
    if(focused)strip.querySelector('[data-order="'+focused+'"]')?.focus()
  }
  function describe(title,subtitle,verb,head,tail,ok=false){
    intent.classList.remove('ownSector')
    label.innerHTML='<strong>'+title+'</strong><span>'+subtitle+'</span>'
    label.title=title+' · '+subtitle
    button.textContent=verb
    button.disabled=!ok
    button.hidden=!verb
    button.title=ok?verb+' · '+title+' (Enter)':subtitle
    details.innerHTML='<div>'+head+'</div><div>'+tail+'</div>'
    details.title=(head+' · '+tail).replace(/<[^>]+>/g,' ')
  }
  function path(actor,dest,pin){
    const info=key=>game.routeInfo(0,key)
    const canMove=!!game.previewPath(actor,dest)
    const steps=info(F.PATH_STEPS),danger=canMove?info(F.PATH_EXPOSURE):0
    const target=occupant(dest),hatch=tile(dest,F.PIPE_END),cover=tile(dest,F.COVER)
    const blocked=info(F.PATH_ALLY_BLOCK)===1
    const gap='Между союзниками нужен свободный гекс'
    if(!steps){
      const high=cover===F.HIGH_COVER
      const title=target>=0?pilot(target):'Гекс '+(dest+1)+' · '+ground(dest)
      const reason=target>=0?'Клетка занята':cover!==F.OPEN?'Укрытие':'Нет прохода'
      const effect=blocked?gap:target>=0?enemy(dest)?'Через врага пройти нельзя':'Можно пройти, нельзя встать. '+gap:
        cover===F.OPEN?'Выберите другой гекс':
        high?'Преграда для обзора и огня':tile(dest,F.DISTRICT_PART)===F.LOT_WALL?
          'Можно стрелять поверх · Прикрывает соседний гекс':'Мешает выстрелу · Сокращает обзор патруля'
      describe('Путь закрыт',reason,'Идти','<strong>'+title+'</strong>',effect)
      return
    }
    const last=danger||steps,stop=game.routeInfo(last,F.PATH_CELL)
    let ap=0,fatigue=0,firstThreat=0,remembered=false
    const floors=[],allies=[]
    for(let i=1;i<=last;i++){
      const to=game.routeInfo(i,F.PATH_CELL)
      ap+=game.routeInfo(i,F.PATH_AP)
      fatigue+=game.routeInfo(i,F.PATH_FATIGUE)
      if(!firstThreat&&game.routeInfo(i,F.PATH_THREATS))firstThreat=i
      if(occupant(to)>=0)allies.push(occupant(to)+1)
      if(district()&&!tile(to,F.VISIBLE))remembered=true
      if(read(F.CAMERA_FLOOR)>=0&&tile(to,F.STOREY)!==tile(game.routeInfo(i-1,F.PATH_CELL),F.STOREY))
        floors.push((tile(to,F.STOREY)>tile(game.routeInfo(i-1,F.PATH_CELL),F.STOREY)?'Подъём':'Спуск')+' · '+game.routeInfo(i,F.PATH_AP)+' ОД')
    }
    const threats=info(F.PATH_THREATS)
    const hint=!canMove?ap>unit(actor,F.AP)?'Не хватает ОД':'Не хватает сил':
      danger?'Тревога на шаге '+danger:
      threats?'Риск прерывания ×'+threats:info(F.PATH_CONTROL)>0?'Вход под контроль':remembered?'Путь по памяти':
      pin?'Маршрут выбран':read(F.INFILTRATION)===1?'Без отметок патруля':'Путь свободен'
    const terrain=read(F.URBAN_KIND)===7?'Этаж '+(41+tile(stop,F.STOREY)):
      floors.length?(tile(stop,F.STOREY)?'Галерея':read(F.URBAN_KIND)===5?'Проход':'Шахта'):ground(stop)
    const left=info(F.PATH_LEFT),command=info(F.PATH_NEXT_COMMAND),id=info(F.PATH_NEXT_ACTION)
    const follow=command===F.ATTACK_SKILL?abilityNames[id]:command===F.USE_PERK?perkCatalog[id][0]:
      command===F.MOVE?'Ещё шаг':command===F.EQUIP?'Смена вещей':command===F.USE_PANEL?'Пульт':
      command===F.JOB_ORDER?(scrap?.active?scrap.follow(id,stop):jobHint(id)):''
    let title='<strong>Гекс '+(stop+1)+'</strong> · '+terrain+' · Шагов '+last
    let detail=''
    if(!canMove){
      detail='Сейчас '+unit(actor,F.AP)+' ОД · Сил '+(unit(actor,F.MAX_FATIGUE)-unit(actor,F.FATIGUE))
    }else{
      const budget='<b class="afterStep">Останется '+left+' ОД</b>'
      if(danger)title='<em>Остановка на гексе '+(stop+1)+'</em>'
      if(firstThreat){
        const source=info(F.PATH_REACTOR)
        const chance=number(Math.round(game.reactionRisk()*100)/100)
        title='<em>Шаг '+firstThreat+' · '+(source>=0?'Ответит '+pilot(source):'Ответный удар')+'</em> · При проходе '+left+' ОД'
        detail='<em>Вероятность попадания '+chance+'%</em> · При попадании стоп'
      }else{
        detail=budget+(hatch>=0&&!danger?' · Труба (U)':follow?' · '+follow:'')
        if(!danger&&!floors.length&&tile(stop,F.VISIBLE)){
          let high=0,low=0
          for(let d=0;d<6;d++){
            const near=game.neighbor(stop,d)
            if(near<0||!tile(near,F.VISIBLE))continue
            if(tile(near,F.COVER)===F.HIGH_COVER)high++
            if(tile(near,F.COVER)===F.LOW_COVER)low++
          }
          if(high||low)title='<strong>Гекс '+(stop+1)+'</strong> · '+terrain+' · Рядом '+
            [low?'низкое':'',high?'высокое':''].filter(Boolean).join(' и ')+(low&&high?' укрытия':' укрытие')
        }
      }
    }
    if(floors.length)title=floors.join(' → ')+' · '+(danger||firstThreat?title:terrain)
    if(blocked)title='<em>Обход · '+gap+'</em>'
    else if(allies.length){
      const via='Через своих № '+allies.join(', ')
      if(!firstThreat&&!danger&&!floors.length)title='<strong>Гекс '+(stop+1)+'</strong> · '+via
      else detail+=' · '+via
    }
    if(remembered)detail+=' · Часть пути вне обзора'
    describe(cost(ap,fatigue),hint,'Идти',title,detail,canMove&&pin)
    details.title+=' · Дистанция '+distance(dest)+' · Шагов '+last+(canMove?' · По видимым целям':'')
    if(canMove&&pin)armed={cmd:F.MOVE,actor,dest,id:0,revision:read(F.REVISION)}
  }
  function aim(actor,dest,pin){
    const get=game.actionInfo
    const target=occupant(dest)
    const ready=chosen?game.previewSkill(actor,dest,chosen.id):game.previewAttack(actor,dest)
    const reason=get(F.REASON)
    const id=chosen?.id??get(F.ACTION_TYPE)
    const item=choices.find(o=>o.cmd===F.ATTACK_SKILL&&o.id===id)
    const name=item?.name||'Атака'
    const reach=reason===F.BAD_TARGET?item?.reach:get(F.MAX_RANGE)
    const range='Дистанция '+distance(dest)+(reach>0?' / '+reach:'')
    const price=item?.price||'—'
    const why=!tile(dest,F.VISIBLE)?'Вне обзора':
      read(F.CAMERA_FLOOR)>=0&&tile(dest,F.STOREY)!==tile(unit(actor,F.CELL),F.STOREY)&&
        game.sight(unit(actor,F.CELL),dest)===F.BLOCKED_LINE?'Обзор закрывает настил':
      reason===F.OBSCURED&&id===F.PIKE_REACH?'Путь через гекс закрыт':
      reason===F.NO_CONTACT&&item?.charge?'Слишком близко · от '+item.min+' гексов':
      reason===F.NO_CONTACT?'Большой перепад высоты':
      reason===F.BAD_TARGET&&item?.block?item.block:messages[reason]||'Действие недоступно'
    const odds=ready?' '+number(get(F.PROBABILITY))+'%':''
    const who=target>=0?pilot(target):'Гекс '+(dest+1)
    const storey=read(F.URBAN_KIND)===7?' · Этаж '+(41+tile(dest,F.STOREY)):read(F.CAMERA_FLOOR)>=0?(tile(dest,F.STOREY)?' · Галерея':read(F.URBAN_KIND)===5?' · Проход':' · Шахта'):''
    const title='<b>'+who+'</b>'+storey+' · '+range+(target>=0?combat.stats(target):'')
    const breakdown=get(F.OBSTRUCTIONS)?' · '+number(get(F.CHANCE))+'% × '+get(F.PASS_CHANCE)+'%'+
      (get(F.SCREEN_COVER)===1?' (укрытие)':''):''
    const via=get(F.REACH_CELL),penalty=get(F.CONTACT_PENALTY)
    const through=via<0?-1:occupant(via)
    const effect=via>=0&&surveyed(via)?(through>=0?'Через союзника · '+crewName(game.readGame(F.PERSON,through,F.PERSON_ID)):'Через гекс '+(via+1)):
      penalty<0?'Вплотную '+String(penalty).replace('-','−')+' к точности':
      id===F.TICK_PUSH?(surveyed(get(F.PUSH_CELL))?'Сдвиг на гекс '+(get(F.PUSH_CELL)+1):'Сдвиг за пределы обзора'):
      id===F.CORE_LOCK&&unit(target,F.ACTIVE_AEGIS)?'Бастион защищает от оглушения':
      id>F.FOCUSED&&id<F.GLINT_PULSE?item?.effect:''
    const height=ready&&storey&&tile(dest,F.STOREY)!==tile(unit(actor,F.CELL),F.STOREY)?
      ' · Высота '+(get(F.HEIGHT_BONUS)>0?'+':'')+get(F.HEIGHT_BONUS):''
    const detail='<strong>'+name+odds+'</strong>'+height+(ready?breakdown+(effect?' · '+effect:''):' · <em>'+why+' · Без броска</em>')
    const charge=item?.charge?'−'+item.charge+' заряд':''
    const ok=!!ready&&pin
    describe(price,[ready&&read(F.INFILTRATION)===1?'Тревога':ok?'Цель выбрана':'',charge].filter(Boolean).join(' · '),id===F.TICK_PUSH?'Сдвинуть':'Атаковать',title,detail,ok)
    if(ready&&item?.angle){
      const enemies=[],friends=[]
      for(let who=0;who<read(F.UNITS);who++){
        const cell=unit(who,F.CELL)
        if(cell<0||who===actor)continue
        const power=tile(cell,F.SECTOR_POWER)
        if(!power)continue
        const ally=who<read(F.BATTLE_LIMIT)
        const chance=number(tile(cell,F.SECTOR_CHANCE)),pass=tile(cell,F.SECTOR_PASS)
        const cover=pass<100?' · проход '+pass+'%':''
        const floor=tile(cell,F.STOREY)!==tile(dest,F.STOREY)?' · другой этаж':''
        const label=pilot(who)+' <b>'+chance+'%</b> · мощь '+power+'%'+cover+floor
        const warning=ally?'<em>Свои · '+label+'</em>':label
        if(ally)friends.push(warning)
        else if(cell===dest)enemies.unshift(warning)
        else enemies.push(warning)
      }
      const danger=friends.length>0
      const summary='<strong>'+name+' · '+item.angle+'°</strong> · Враги '+enemies.length+
        (danger?' · <em>Свои '+friends.length+'</em>':' · Своих нет')
      const affected=[...friends,...enemies].map(s=>'<span>'+s+'</span>').join('')
      describe(price,charge+(read(F.INFILTRATION)===1?' · Тревога':''),danger?'Рискнуть':'Атаковать',
        summary,'<div class="sectorList">'+affected+'</div>',ok)
      intent.classList.toggle('ownSector',danger)
      if(danger)button.title='В секторе свои. Выстрелить с риском для отряда (Enter)'
      details.title+=' · Указан шанс попадания с учётом укрытия и доля мощности на этой дистанции.'
    }
    if(ready)details.title+=' · '+combat.line(get)+' · Состояния и расчёт (S)'
    else button.title=why
    if(ok)armed={cmd:F.ATTACK_SKILL,actor,dest,id,revision:read(F.REVISION)}
    return item
  }
  function panel(actor,dest,pin){
    const paired=tile(dest,F.PROP_LINK),isPanel=tile(dest,F.PROP_KIND)===F.CONTROL_PANEL
    const control=isPanel?dest:paired,gate=isPanel?paired:dest
    const open=gate>=0&&tile(gate,F.PROP_KIND)===F.DOOR_OPEN
    const reason=control<0?F.OBSCURED:tile(control,F.PANEL_REASON)
    const ap=tile(dest,F.PANEL_AP),ok=reason===F.READY&&pin
    const why=reason===F.TOO_FAR?'Подойдите к пульту':reason===F.NO_LANDING?'Проход занят':
      paired<0||reason===F.OBSCURED||reason===F.BAD_TARGET?'Вне обзора':messages[reason]
    const head=(control<0?'Пульт не виден':'Пульт '+(control+1))+' · '+(gate<0?'Дверь не видна':'Дверь '+(gate+1))
    const result=open?'Перекроет проход и обзор':'Откроет проход и обзор'
    const risk=!open&&read(F.INFILTRATION)===1?' · <em>Возможна тревога</em>':''
    describe(ap+' ОД',why||'Останется '+(unit(actor,F.AP)-ap)+' ОД',open?'Закрыть':'Открыть',
      '<strong>'+head+'</strong>',paired<0?'Осмотрите обе клетки':result+risk,ok)
    if(ok)armed={cmd:F.USE_PANEL,actor,dest,id:control,revision:read(F.REVISION)}
  }
  function barrel(actor,dest,pin){
    const ready=chosen?game.previewSkill(actor,dest,chosen.id):game.previewAttack(actor,dest)
    const get=game.actionInfo,reason=get(F.REASON),id=chosen?.id??get(F.ACTION_TYPE)
    const skill=choices.find(o=>o.cmd===F.ATTACK_SKILL&&o.id===id)
    const why=!tile(dest,F.VISIBLE)?'Вне обзора':reason===F.OBSCURED?'Помеха на линии':
      reason===F.NO_PULSE&&skill?.angle?'Дробовик не подрывает бочки':reason===F.NO_PULSE?'Нужен излучатель':reason===F.NO_CONTACT?'Слишком близко':messages[reason]
    const allies=[],foes=[]
    let hidden=false,protectedCount=0
    for(let d=0;d<6;d++){
      const n=game.neighbor(dest,d)
      if(n<0||!tile(n,F.VISIBLE)){hidden=true;continue}
      const u=occupant(n)
      if(u<0||!game.contact(dest,n))continue
      if(unit(u,F.ACTIVE_AEGIS)){protectedCount++;continue}
      if(u<read(F.BATTLE_LIMIT))allies.push(u+1)
      else foes.push(u-read(F.BATTLE_LIMIT)+1)
    }
    const danger=allies.length?'<em>Свои № '+allies.join(', ')+'</em>':'Своих нет'
    const targets=foes.length?'Враги № '+foes.join(', '):'Врагов не видно'
    const affected=[danger,targets,protectedCount?'Защищены '+protectedCount:'',hidden?'Есть туман':''].filter(Boolean).join(' · ')
    const price=skill?.charge?skill.price:'Дистанция '+distance(dest)
    const charge='−1 заряд'+(read(F.INFILTRATION)===1?' · Тревога':'')
    const ok=!!ready&&pin
    describe(price,why||charge,'Взорвать',
      '<strong>Бочка'+(ready?' · 100%':'')+'</strong> · Оглушение на ход · Завалы',affected,ok)
    if(ok)armed={cmd:F.ATTACK_SKILL,actor,dest,id,revision:read(F.REVISION)}
    return skill?.charge?skill:null
  }
  function guardEffect(actor){
    // At equal strength another field adds nothing. Use the same height
    // test as the board, also for an ally on a visually adjacent ledge.
    const origin=unit(actor,F.CELL)
    const field=key=>game.readGame(F.ABILITY,F.GUARD_WALL,key)
    const allies=[]
    for(let d=0;d<(read(F.CAMERA_FLOOR)>=0?7:6);d++){
      const cell=game.neighbor(origin,d)
      if(cell<0||!game.contact(origin,cell))continue
      const id=occupant(cell)
      if(id<0||id>=read(F.BATTLE_LIMIT)||unit(id,F.PROTECTION)>=field(F.ALLY_PROTECTION))continue
      allies.push(String(id+1).padStart(2,'0'))
    }
    return 'Защита +'+unit(actor,F.PROTECTION)+' → +'+field(F.PROTECTION)+' · Соседям +'+field(F.ALLY_PROTECTION)+
      (allies.length?' (№ '+allies.sort().join(', ')+')':'')
  }
  function perk(actor,dest,pin){
    const {id,price,name,hint,self,invalid,range}=chosen
    const reason=game.previewPerk(actor,id,dest)
    const why=reason===F.BAD_TARGET?invalid:messages[reason]
    const target=occupant(dest)
    const who=self?pilot(actor):target>=0?pilot(target):'Гекс '+(dest+1)
    const head='<strong>'+name+'</strong> · '+who+(self?'':' · Дистанция '+distance(dest)+' / '+range)
    const ok=reason===F.READY&&pin
    const rally=[]
    if(id===F.PERK_RALLY){
      for(let i=0;i<read(F.CREW_COUNT);i++){
        const chance=unit(i,F.RALLY_CHANCE)
        if(chance>=0)rally.push(pilot(i)+' '+chance+'%')
      }
    }
    const detail=rally.length?'Сплочение · '+rally.join(' · '):
      target>=0&&!self?combat.stats(target):self?hint:''
    const danger=read(F.INFILTRATION)===1&&(id===F.PERK_TAUNT||id===F.PERK_PASSAGE&&tile(dest,F.EXPOSURE))
    describe(price,why||(danger?'Тревога':pin?'Выбрано':'Клик для выбора'),'Применить',head,(why?'<em>'+why+'</em> · ':'')+detail,ok)
    if(ok)armed={cmd:F.USE_PERK,actor,dest,id,revision:read(F.REVISION)}
  }
  function render(hover=-1){
    if(!surveyed(hover))hover=-1
    const actor=read(F.ACTIVE),pin=pinned()||!!chosen?.self
    // A pinned order owns both the summary and the Wasm route. Even an
    // unaffordable order stays visible until a click or explicit cancel.
    if(pin&&hover>=0)return
    armed=null
    const dest=surveyed(selected())?(pin||hover<0?selected():hover):unit(actor,F.CELL)
    const target=occupant(dest)
    const other=target>=0&&actor!==target
    intent.hidden=!pin&&!chosen&&dest===unit(actor,F.CELL)
    intent.classList.toggle('preview',!pin)
    face.hidden=!other
    face.disabled=!pin
    if(other){
      outfitPortrait(face,target,true)
      face.title=pilot(target)+' · Состояния и расчёт (S)'
    }
    $('equipment').hidden=!pin||!other||target>=read(F.BATTLE_LIMIT)
    $('cancelOrder').hidden=!pin&&!chosen
    const aimAt=chosen?.cmd===F.ATTACK_SKILL||(!chosen&&enemy(dest))
    const fixture=tile(dest,F.PROP_KIND)
    const control=(!chosen||chosen===step)&&(fixture===F.CONTROL_PANEL||fixture===F.DOOR_SHUT)
    const drum=(!chosen||aimAt)&&!chosen?.self&&fixture===F.PULSE_DRUM
    const walk=!control&&!drum&&(chosen===step||(!chosen&&target<0))
    if(!walk)game.previewPath(actor,-1)
    // Returning the pointer to the active unit must clear a previous
    // through-ally preview even if the same attack remains selected.
    if(!aimAt||(!chosen?.self&&dest===unit(actor,F.CELL)))game.previewAttack(actor,-1)
    let current=chosen
    if(control)panel(actor,dest,pin)
    else if(drum)current=barrel(actor,dest,pin)
    else if(chosen?.cmd===F.USE_PIPE){
      const {id,end,price,ap,busy,block,reason}=chosen
      const danger=tile(id,F.VISIBLE)&&tile(id,F.EXPOSURE)
      const status=busy?'Выход занят':reason===F.ENGAGED?'Вход под контролем':block||'Останется '+(unit(actor,F.AP)-ap)+' ОД'
      const sign='Выход '+(end?'А':'Б')+' · гекс '+(id+1)+(busy?' · занят':' · свободен')
      const warning=danger?'<em>На выходе тревога</em>':tile(id,F.VISIBLE)?'Выход в поле зрения':
        read(F.INFILTRATION)===1?'В тумане возможна тревога':'Местность за люком не видна'
      describe(price,status,'Пройти','<strong>'+sign+'</strong>',warning,!block)
      if(!block)armed={cmd:F.USE_PIPE,actor,dest:selected(),id,revision:read(F.REVISION)}
    }else if(chosen?.self&&aimAt){
      const ready=!!game.previewSkill(actor,selected(),chosen.id)
      const why=messages[game.actionInfo(F.REASON)]||chosen.block
      const wall=chosen.id===F.GUARD_WALL
      describe(chosen.price,ready?'На себя':why,'Включить','<strong>'+chosen.name+'</strong> · '+pilot(actor)+' · До следующего хода',
        wall&&ready?guardEffect(actor):chosen.effect,ready)
      details.title=chosen.hint
      if(ready)armed={cmd:F.ATTACK_SKILL,actor,dest:selected(),id:chosen.id,revision:read(F.REVISION)}
    }else if(chosen?.self)perk(actor,selected(),true)
    else if(dest!==unit(actor,F.CELL)&&aimAt)current=aim(actor,dest,pin)
    else if(dest!==unit(actor,F.CELL)&&walk){path(actor,dest,pin);current=step}
    else if(chosen?.cmd===F.USE_PERK&&dest!==unit(actor,F.CELL))perk(actor,dest,pin)
    else if(chosen){
      const what=chosen===step?'Выберите гекс':chosen.id===F.PERK_EXCHANGE&&chosen.cmd===F.USE_PERK?'Выберите союзника':
        chosen.cmd===F.USE_PERK&&chosen.id===F.PERK_PASSAGE?'Свободный гекс':'Выберите противника'
      const caption=chosen===step?'Между союзниками нужен свободный гекс':
        aimAt?'Дальность '+chosen.range+(chosen.effect?' · '+chosen.effect:''):''
      describe(chosen.price||'',chosen.charge?'−'+chosen.charge+' заряд':'','',
        '<strong>'+chosen.name+'</strong> · '+(chosen.block||what),caption)
      details.title=chosen.hint
    }else{
      const who=target>=0?target:actor
      const actions=choices.slice(1).map(item=>item.name).join(' · ')
      const moved=log(F.ACTOR)===actor&&[F.MOVED,F.INTERRUPTED].includes(log(F.EVENT))
      const what=moved?cost(log(F.VALUE),log(F.EXTRA)):'Выбор действия'
      const hint=moved?(log(F.EVENT)===F.MOVED?'Пройдено':'Движение прервано'):''
      const basic=game.itemInfo(actor,F.MODULE,F.KIND)===F.EMPTY_GEAR?'Нет модуля':!game.itemInfo(actor,F.MODULE,F.CONDITION)?'Модуль сломан':''
      const head='<strong>'+pilot(who)+'</strong>'+combat.stats(who)
      const challenged=log(F.EVENT)===F.ACTIVATED_PERK&&log(F.ITEM_SLOT)===F.PERK_TAUNT
      const info=challenged?'Вызов · '+pilot(log(F.VICTIM))+' → '+pilot(log(F.ACTOR))+' · До конца хода противника':''
      if(other)describe('Дистанция '+distance(dest),unit(who,F.AP)+' ОД','',head,'')
      else{
        if(info||basic)intent.hidden=false
        describe(moved?what:'',hint,'',info||basic||head,basic?'Снаряжение (I)':actions)
      }
    }
    if(scrap?.active)scrap.preview(dest,!chosen&&!pin&&dest===unit(actor,F.CELL))
    if(!pin)button.hidden=true
    if(hover<0){
      const marked=chosen||(pin?current:null)
      drawStrip(marked)
      game.prepareZone(actor,marked?.cmd??-1,marked?.id??-1)
      $('cancelOrder').disabled=!chosen&&!pin
    }
  }
  function refresh(){
    const actor=read(F.ACTIVE)
    if(owner!==actor||!read(F.REVISION)||chosen?.self&&log(F.EVENT)===F.ATTACKED||[F.EQUIPPED,F.ACTIVATED_PERK,F.MOVED,F.USED_PIPE,F.DOOR_OPENED,F.DOOR_CLOSED,F.INTERRUPTED,F.WAITED,F.TURN_ENDED,F.SALVAGE_TAKEN,F.SALVAGE_STOWED].includes(log(F.EVENT)))chosen=null
    if(actor<0)return
    const first=owner<0
    owner=actor
    choices=options(actor)
    // Choosing the very first training order writes only the signed hint.
    // The identical fresh board is a valid match even with no move yet.
    if(first&&(resumed||!onboard))resume()
    if(chosen)chosen=choices.find(item=>chosen.cmd===item.cmd&&chosen.id===item.id)
    if(chosen?.self&&pinned())return selectActive()
    render()
    remember()
    if(chosen?.cmd===F.USE_PIPE)framePipe(chosen.id)
  }
  function pick(key){
    const item=choices[key]
    if(!item||locked())return
    chosen=item
    // Keep an existing compatible target when changing skill. Clicking
    // a skill never commits, including skills that affect the actor.
    if(pinned()&&(item.self||(item.cmd===F.ATTACK_SKILL||item.id===F.PERK_TAUNT)&&!enemy(selected())&&!(item.charge&&tile(selected(),F.PROP_KIND)===F.PULSE_DRUM)||item===step&&occupant(selected())>=0))
      selectActive()
    else {
      render();remember(true)
      if(item.cmd===F.USE_PIPE)framePipe(item.id)
    }
  }
  strip.onclick=e=>{
    const b=e.target.closest('button[data-order]')
    if(b)pick(Number(b.dataset.order))
  }
  function cancel(){
    if(locked()||!chosen&&!pinned())return false
    chosen=null
    if(pinned())selectActive()
    else {render();remember(true)}
    return true
  }
  $('cancelOrder').onclick=cancel
  function commit(){
    if(!armed||locked())return false
    const {cmd,actor,dest,id,revision}=armed
    if(read(F.REVISION)!==revision||actor!==read(F.ACTIVE)||selected()!==dest)return false
    return !!(cmd===F.USE_PERK||cmd===F.USE_PIPE||cmd===F.USE_PANEL?game.act(cmd,actor,id,0):game.act(cmd,actor,dest,id))
  }
  return {refresh,hover:render,pick,cancel,commit,walkTarget:()=>armed?.cmd===F.MOVE?armed.dest:-1,self:()=>!!chosen?.self,
    pipe:()=>chosen?.cmd===F.USE_PIPE?chosen:null,
    choosePipe:()=>pick(choices.findIndex(o=>o.cmd===F.USE_PIPE))}
}

// Keep the price and warning on an affordable step legible even when
// the camera puts a nearby hatch, console or barrel behind its number.
function overlapsStep(camera,x,y){
  if(game.routeInfo(0,F.PATH_LEFT)<0)return false
  const stop=game.routeInfo(0,F.PATH_EXPOSURE)||game.routeInfo(0,F.PATH_STEPS)
  const extent=Math.max(16,camera.zoom*.4)
  for(let i=1;i<=stop;i++){
    const id=game.routeInfo(i,F.PATH_CELL)
    if(Math.abs(x-game.projectHex(id,F.X,...camera.view))<extent+38&&
        Math.abs(y-game.projectHex(id,F.Y,...camera.view))<extent+19)return true
  }
  return false
}

// Keep objective labels on the wreck legible at map scale. The models
// remain in the scene and a selected pipe always shows its outlet.
function overlapsCargo(marks,x,y,half){
  return marks?.some(p=>Math.abs(p.v-y)<31&&Math.abs(p.u-x)<p.half+half)
}

// A survey chart gives a bearing to the outlet, never terrain height,
// routes or figures in unexplored rooms. Ignore the line for picking.
function projectPipe(camera,hide,order,salvageMarks){
  const marks=$('pipeMarks'),trace=$('pipeTrace')
  const a=game.readGame(F.PIPE,0,F.PIPE_CELL),b=game.readGame(F.PIPE,1,F.PIPE_CELL)
  marks.hidden=!!hide||a<0&&b<0
  if(marks.hidden)return
  const [w,h]=camera.view,points=[]
  const origin=game.readGame(F.UNIT,read(F.ACTIVE),F.CELL)
  const top=(w<=585?120:95)+($('transferPanel').hidden&&$('shuttlePanel').hidden&&$('scrapPanel').hidden?0:60)
  const bottom=h-(w<=585?280:w<=850?205:226)
  for(const end of [0,1]){
    const label=$(end?'pipeSignB':'pipeSignA')
    const out=order&&end!==order.end
    const id=out?order.id:end?b:a
    label.hidden=id<0
    if(label.hidden)continue
    const tile=k=>game.readGame(F.TILE,id,k)
    const known=tile(F.EXPLORED)
    const [x,y]=known?[F.X,F.Y].map(axis=>game.projectHex(id,axis,...camera.view)):
      camera.project(tile(F.X),tile(F.Z))
    points.push([x,y])
    const standing=id===origin
    const rise=Math.min(155,camera.zoom*(standing||known&&tile(F.OCCUPANT)>=0?1.65:.65))+20
    let u=x,v=y-rise
    if(out){
      u=Math.max(57,Math.min(w-98,u))
      v=Math.max(top,Math.min(bottom,v))
    }else if(!tile(F.VISIBLE)||(!standing&&tile(F.OCCUPANT)>=0)||u<42||u>w-55||v<top||v>bottom||overlapsStep(camera,u,v)||
              (!order&&!standing&&overlapsCargo(salvageMarks,u,v,45))){
      label.hidden=true
      continue
    }
    if((out||standing)&&overlapsCargo(salvageMarks,u,v,45)){
      const free=[-32,32,-64,64].map(d=>v+d).find(y=>y>=top&&y<=bottom&&!overlapsCargo(salvageMarks,u,y,45))
      if(free!==undefined)v=free
    }
    const caption=(out?'Выход ':standing&&!order?'Труба · U':'Труба ')+(standing&&!order?'':end?'Б':'А')
    if(label.textContent!==caption)label.textContent=caption
    label.className=out?order.busy?'occupied':'outlet':''
    label.style.left=Math.round(u)+'px'
    label.style.top=Math.round(v)+'px'
    salvageMarks?.push({u,v,half:standing?53:42})
    label.style.setProperty?.('--direction',(Math.atan2(y-v,x-u)-Math.PI/2)+'rad')
  }
  trace.hidden=!order||points.length<2
  if(trace.hidden)return
  const [x,y]=points[order.end],[u,v]=points[1-order.end]
  trace.style.left=x+'px'
  trace.style.top=y+'px'
  trace.style.width=Math.hypot(u-x,v-y)+'px'
  trace.style.transform='rotate('+Math.atan2(v-y,u-x)+'rad)'
  trace.className=order.busy?'occupied':''
}
