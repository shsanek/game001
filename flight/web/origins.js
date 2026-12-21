// The selection screen has its own instance of the same compiled Wasm
// module. Even a suspended battle can be previewed over without touching
// the active save buffer, RNG streams, camera or in-memory company.
function titleScreen(){
  const title=$('titleScreen'),setup=$('newWorld'),seed=$('worldSeed')
  const labels=['Основатели','Курьеры','Колонисты']
  const stories=[
    'Докер, штурман и связист скинулись на списанный корвет. За первым заработком летите в порт.',
    'После войны закрыли полевую почту. Два техника выкупили «Стриж». Ищите попутный груз у знакомых диспетчеров.',
    'Спасатели и беженцы с разорённой границы купили «Аргос». На борту двенадцать человек. За четыре дня нужно заработать на еду.'
  ]
  const choices=['originFounders','originCouriers','originSettlers'].map($)
  const sizes=['founderSize','courierSize','settlerSize'].map($)
  const actions=['titleContinue','titleNew','titleTraining','titleNaval','titleSlots'].map($)
  const controls=['slotLoad','slotSave','slotDelete','slotBack'].map($)
  const panel=$('slotPanel')
  let confirming=''
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
  let preview,selected=F.START_FOUNDERS,hull=F.VESPER,direct=false,practice=false
  let clock=0,stamp,dirty=true
  const get=k=>preview.readGame(F.GAME,0,k)
  const active=()=>!!(title.open||setup.open)
  const set=(id,value)=>$(id).textContent=value
  const naval=sternView(overview)
  function draw(now){
    if(naval.active){
      naval.draw(now)
      if(naval.encounter)saveEngagement()
      return
    }
    if(now!==undefined){
      if(document.hidden){stamp=undefined;return}
      if(!dirty&&(reduced||now-stamp<32))return
      if(!reduced)clock+=Math.min(.1,(now-(stamp??now))*.001)
      stamp=now
    }
    dirty=false
    gpu.paint(game.drawTitle(W,H,clock%3600,hull,+!!setup.open))
  }
  function show(launch=false){
    if(active()||tactical)return
    if(journey.ready)journey.save()
    drag?.cancel();drag=null;hover=-1;spin=0;last=stamp=undefined
    mapOptions(false)
    journal(false)
    game.act(F.DIALOGUE,1,0,0)
    document.body.classList.add('titleOpen')
    direct=launch
    if(launch)return configure()
    overview()
  }
  function overview(){
    panel.hidden=true
    $('titleLinks').hidden=false
    $('titleSlots').hidden=!journey.source&&!journey.slots.hasManual
    const wreck=journey.source&&hullStatus(F.HULL_HP)===0
    actions[0].disabled=!journey.source||wreck
    hull=journey.source?game.readGame(F.HULL,-1,F.HULL_ID):F.VESPER
    if(journey.source){
      const where=wreck?'Корабль потерян':engagement(F.EN_RESULT)>F.NAV_IDLE?'Бой кораблей':journey.pending()?'Бой':game.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0?'Перехват':
        ground.active?names[ground.planet]:atlas.name(read(F.SYSTEM_ID))
      const report=journey.source==='Ручное сохранение'?'Ручное · ':''
      set('titleVoyage',report+labels[read(F.CAMPAIGN_ORIGIN)]+' · День '+read(F.WORLD_DAY)+' · '+where)
      set('titleLocation',shipNames[hull]+' · Мир '+read(F.WORLD_SEED))
    }else{
      set('titleVoyage','Нет сохранённого рейса')
      set('titleLocation','')
    }
    set('titleNotice',$('voyageWarning').textContent||(wreck?
      'Рейс окончен. Начните новый рейс'+(journey.slots.hasManual?' или загрузите ручное сохранение.':'.'):''))
    if(!title.open)title.showModal()
    actions[actions[0].disabled?1:0].focus()
    draw()
  }
  function slots(message=''){
    if(!active())show()
    confirming=''
    panel.hidden=false
    $('titleLinks').hidden=true
    const saved=journey.slots.hasManual
    let details=saved?'Снимок не читается.':'Слот свободен.'
    let valid=false
    if(saved){
      // Inspect a copy, including when a different battle is suspended.
      const copy=new WebAssembly.Instance(flightModule).exports
      const version=restoreCampaignBytes(copy,journey.slots.loadManual())
      if(version){
        const info=k=>copy.readGame(F.GAME,0,k)
        const stage=copy.readGame(F.HULL,-1,F.HULL_HP)===0?'Корабль потерян':info(F.SCENARIO)===F.TACTICAL?(info(F.OUTCOME)?'Итоги боя':'Бой · Раунд '+info(F.ROUND)):
          copy.readGame(F.ENCOUNTER,0,F.EN_RESULT)>F.NAV_IDLE?'Бой кораблей':copy.readGame(F.FLEET,-1,F.FLEET_PENDING)>=0?'Перехват':info(F.GROUND_PLANET)>=0?'На планете':'В космосе'
        const time=[F.WORLD_HOUR,F.WORLD_MINUTE].map(k=>String(info(k)).padStart(2,'0')).join(':')
        details=labels[info(F.CAMPAIGN_ORIGIN)]+' · Мир '+info(F.WORLD_SEED)+' · v'+version+'\n'+
          'День '+info(F.WORLD_DAY)+' · '+time+' · '+stage
        valid=true
      }
    }
    set('slotDetails',details)
    set('slotSave',saved?'Заменить ручное сохранение':'Сохранить текущий рейс')
    controls[0].disabled=!valid
    controls[1].disabled=!journey.source||!journey.slots.available
    controls[2].disabled=!saved||!journey.slots.available
    set('titleNotice',message||$('voyageWarning').textContent||'')
    controls.find(b=>!b.disabled).focus()
  }
  function operate(id){
    if(panel.hidden||$(id).disabled)return
    if(confirming!==id&&(id!=='slotSave'||journey.slots.hasManual)){
      confirming=id
      const text=id==='slotLoad'?'Загрузить рейс и заменить автосохранение?':
        id==='slotSave'?'Перезаписать ручной слот?':'Удалить ручное сохранение?'
      set('titleNotice',text+' Нажмите ещё раз для подтверждения.')
      return
    }
    if(id==='slotLoad'){
      exit()
      if(journey.loadManual())return hullStatus(F.HULL_HP)===0?show():paint()
      show()
      return slots('Не удалось загрузить сохранение.')
    }
    const save=id==='slotSave'
    const ok=save?journey.saveManual():journey.removeManual()
    slots(ok?(save?'Рейс сохранён.':'Ручной слот освобождён.'):$('voyageWarning').textContent)
    if(ok)$('slotBack').focus()
  }
  function overwrite(){
    slots()
    if(!controls[1].disabled){
      controls[1].focus()
      operate('slotSave')
    }
  }
  function exit(){
    if(title.open)title.close()
    if(setup.open)setup.close()
    document.body.classList.remove('titleOpen')
    preview=null
    last=stamp=undefined
    game.act(F.DIALOGUE,+atlas.planning,0,0)
  }
  function resume(){
    if(!journey.continueGame())return
    exit()
    journey.save()
    if(journey.pending())journey.resume()
    else paint()
  }
  let checkpoint='',replaceUntil=0
  function saveEngagement(){
    const n=k=>game.readNaval(0,0,k)
    const point=[n(F.NAV_RESULT),n(F.NAV_PAUSED),n(F.NAV_AUTO_ENABLED),Math.floor(n(F.NAV_SECONDS)/5)].join('/')
    if(checkpoint!==point){
      checkpoint=point
      if(!journey.save())note($('voyageWarning').textContent)
    }
  }
  function manualEngagement(){
    journey.save()
    if(journey.slots.hasManual&&performance.now()>=replaceUntil){
      replaceUntil=performance.now()+4000
      return 'Заменить ручной слот? Нажмите ещё раз.'
    }
    replaceUntil=0
    return journey.saveManual()?'Схватка записана в ручной слот':$('voyageWarning').textContent
  }
  function engage(){
    if(naval.active||!game.act(F.RESUME_NAVAL,0,0,0))return
    if(engagement(F.EN_RESULT)===F.NAV_LIVE&&!game.readNaval(0,0,F.NAV_PAUSED))
      game.navalOrder(F.NAV_PAUSE,1,0)
    checkpoint=''
    replaceUntil=0
    document.body.classList.add('titleOpen')
    if(!title.open)title.showModal()
    naval.openEncounter(result=>{
      if(!game.act(F.END_NAVAL,result,0,0))return overview()
      exit()
      revision=-1
      journey.save()
      if(read(F.SCENARIO)===F.TACTICAL)return journey.launch()
      if(!hullStatus(F.HULL_HP))return show()
      paint()
      const loot=engagement(F.EN_LAST_LOOT),cost=engagement(F.EN_LAST_REPAIR)
      note((loot>=0?'Трофей · '+itemNames[loot]+' · ':'')+'Корпус '+hullStatus(F.HULL_HP)+'/100'+
        (cost?' · Ремонт на верфи '+cost+' кр.':'')+' · Итог в журнале')
    },manualEngagement,journey.save)
    saveEngagement()
  }
  function exercise(){
    exit()
    practice=true
    $('resume').setAttribute('aria-label',$('resume').title='В главное меню (Esc)')
    $('toCrew').hidden=true
    $('backToMap').title='В главное меню (Esc)'
    set('backToMap','В меню')
    switchScene()
  }
  function finishPractice(){
    practice=false
    $('resume').setAttribute('aria-label',$('resume').title='К карте (Esc)')
    $('toCrew').hidden=false
    $('backToMap').title='К карте (Esc)'
    set('backToMap','К карте')
    if(journey.pending())game.act(F.WORLD_VIEW,1,0,0)
    show()
  }
  function manifest(){
    const valid=/^[0-9]{1,10}$/.test(seed.value)&&Number(seed.value)<=0xffffffff
    $('startWorld').disabled=!valid
    seed.setAttribute('aria-invalid',String(!valid))
    set('seedHint',valid?'Введите прежний ключ, чтобы повторить карту мира.':'Введите целое число от 0 до 4 294 967 295.')
    if(!valid)return false
    if(!preview.startCampaign(Number(seed.value),selected))return false
    preview.act(F.PAUSE_FLIGHT,1,0,0)
    hull=preview.readGame(F.HULL,-1,F.HULL_ID)
    const n=get(F.ROSTER_COUNT),limit=get(F.ROSTER_LIMIT)
    set('originShip',shipNames[hull]+' · '+n+' из '+limit+' мест')
    set('originCost','В сутки · '+get(F.DAILY_PAY)+' кр. и '+get(F.FOOD_RATE)+' провизии')
    const people=$('originPeople')
    people.textContent=''
    people.classList.toggle('many',n>3)
    for(let i=0;i<n;i++){
      const person=k=>preview.readGame(F.PERSON,i,k)
      const member=portElement(people,'div','originPerson')
      const face=portElement(member,'span','originFace')
      outfitPortrait(face,i,false,preview)
      const role=crewOrigins[person(F.BACKGROUND)]
      const detail=portElement(member,'div','originRole')
      portElement(detail,'b','',crewNameByProfile(person(F.PROFILE_ID)))
      portElement(detail,'small','',role)
      const kit=s=>preview.personItem(i,s,F.CONDITION)
      const protection='Голова '+kit(F.HELMET)+' · Корпус '+kit(F.SUIT)
      if(n<=3)portElement(detail,'small','originArmor',protection)
      member.title=role+' · '+productTip(products.ItemKind[preview.personItem(i,F.MODULE,F.KIND)])+' · '+protection+
        ' · Здоровье '+person(F.HP)+' · '+person(F.WAGE)+' кр. в сутки'
    }
    const keys=[F.CREDITS,F.PROVISIONS,F.REPAIR_KITS,F.MEDICINE,F.AMMUNITION]
    const descriptions=['Казна','Провизия','Ремкомплекты','Аптечки','Заряды']
    $('originStock').innerHTML=['coin','food','tools','aid','power'].map((symbol,i)=>
      '<div><b>'+portSymbol(symbol)+get(keys[i])+(i?'':' кр.')+'</b><small>'+descriptions[i]+'</small></div>').join('')
    dirty=true
    return true
  }
  function select(index){
    selected=index
    choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)))
    set('originStory',stories[index])
    manifest()
  }
  function configure(){
    if(title.open)title.close()
    preview=new WebAssembly.Instance(flightModule).exports
    seed.value=String(randomWorld())
    for(const [i,size] of sizes.entries()){
      preview.startCampaign(Number(seed.value),i)
      const n=get(F.ROSTER_COUNT)
      size.textContent=n+(n>4?' человек':' человека')+' · '+get(F.CREDITS)+' кр.'
    }
    $('previousSeed').hidden=!journey.source
    $('previousSeed').title='Ключ текущего мира · '+read(F.WORLD_SEED)
    $('replaceWarning').hidden=!journey.replacing
    set('replaceWarning',journey.source?
      'Новый рейс заменит текущий. Ручное сохранение останется.':'Новый рейс заменит повреждённое автосохранение.')
    set('startWorld',journey.replacing?'Заменить рейс':'Начать рейс')
    select(F.START_FOUNDERS)
    setup.showModal()
    choices[selected].focus()
    draw()
  }
  function cancel(){
    if(naval.active)return naval.close()
    if(title.open&&!panel.hidden)return overview()
    if(setup.open){
      setup.close()
      preview=null
      if(!direct)return overview()
    }else if(!journey.ready||hullStatus(F.HULL_HP)===0)return
    exit()
    paint()
  }
  function launch(){
    if(!setup.open||!manifest())return
    const data=new Uint8Array(preview.memory.buffer,preview.savePtr(),preview.saveSize()).slice()
    exit()
    if(!journey.manual(data)){
      show()
      set('titleNotice','Не удалось открыть новый рейс.')
      return
    }
    paint()
  }
  function key(e){
    if(naval.active)return naval.key(e)
    if(e.ctrlKey||e.altKey||e.metaKey)return
    if(e.code==='Escape'){
      e.preventDefault()
      if(!e.repeat)cancel()
      return
    }
    if(e.target===seed){
      if(e.code==='Enter'&&!$('startWorld').disabled){
        e.preventDefault()
        if(!e.repeat)$('startWorld').focus()
      }
      return
    }
    if(setup.open&&/^Digit[1-3]$/.test(e.code)){
      select(Number(e.code.at(-1))-1)
      choices[selected].focus()
      return
    }
    const arrow={ArrowRight:1,ArrowDown:1,ArrowLeft:-1,ArrowUp:-1}[e.code]
    if(!arrow)return
    if(setup.open&&e.target?.tagName==='BUTTON'&&!choices.includes(e.target))return
    e.preventDefault()
    if(setup.open){
      select((selected+arrow+choices.length)%choices.length)
      choices[selected].focus()
    }else{
      const list=(panel.hidden?actions:controls).filter(b=>!b.disabled&&!b.hidden)
      list[(list.indexOf(e.target)+arrow+list.length)%list.length].focus()
    }
  }

  setup.className='launchScreen'
  $('legacyStart').hidden=true
  $('originPreview').hidden=false
  set('launchCategory','СТАРТОВЫЙ СЦЕНАРИЙ')
  set('newTitle','Новая игра')
  $('returnTitle').hidden=false
  $('returnTitle').onclick=()=>show()
  $('boardingMenu').hidden=false
  $('boardingMenu').onclick=()=>{$('boardingNotice').close();show()}
  $('fightTitle').onclick=()=>{
    tactical.options(false)
    switchScene()
    if(!active()&&!tactical)show()
  }
  actions[0].onclick=resume
  actions[1].onclick=configure
  actions[2].onclick=exercise
  actions[3].onclick=()=>naval.recoverDrill()||naval.start(31,F.NAV_VESPER,F.NAV_SWIFT)
  actions[4].onclick=()=>slots()
  for(const id of ['slotLoad','slotSave','slotDelete'])$(id).onclick=()=>operate(id)
  $('slotBack').onclick=overview
  choices.forEach((b,i)=>b.onclick=()=>select(i))
  seed.oninput=manifest
  $('previousSeed').onclick=()=>{seed.value=String(read(F.WORLD_SEED));manifest()}
  $('rollSeed').onclick=()=>{seed.value=String(randomWorld());manifest()}
  $('keepWorld').onclick=cancel
  $('startWorld').onclick=launch
  title.oncancel=setup.oncancel=e=>{e.preventDefault();cancel()}
  return {naval,engage,show,draw,key,overwrite,finishPractice,get active(){return active()},get practice(){return practice}}
}
