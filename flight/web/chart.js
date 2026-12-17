// Display only. The core owns speed, survey coverage, signals and saves.
function sectorChart(){
  const regions=['Заря','Прибой','Вуаль','Медянка','Излом','Венец','Гребень','Порог']
  const places=['Зонд «Эхо»','Буй «Дозор»','Зонд «Парус»','Буй «Север»',
    'Станция «Лён»','Маяк «Зубец»','Зонд «Грань»','Маяк «Кварц»']
  const reports=[
    'Между рёбрами антенны застряла капсула с голосами первых поселенцев.',
    'Внутри уцелел атлас течений. У каждого вихря своё имя.',
    'Тонкий парус собрал образцы голубой пыли из самого центра облака.',
    'На корпусе вырезаны даты вылета трёх почтовых судов.',
    'Из смотровой галереи ещё виден старый горный промысел.',
    'Маяк гаснет раз в оборот. В это время его заслоняет осколок скалы.',
    'Сейсмограф хранит запись раскола гряды на две части.',
    'В кристалле сохранилась последняя запись смотрителя маяка.'
  ]
  const key='astera.orbit'
  const output=document.createElement('span')
  output.id='survey'
  $('status').after(output)
  const tip=document.createElement('div')
  tip.id='probe'
  tip.hidden=true
  document.body.append(tip)
  const sites=places.map((name,id)=>{
    const label=document.createElement('span')
    label.hidden=true
    label.className='signal'
    label.textContent=name
    $('marks').append(label)
    return {id,name,label}
  })
  let active=true,mouse=null,found=[],saved=false,studied=0
  if(!campaign)try{saved=!!localStorage.getItem(key)}catch{}
  const signal=(id,k)=>game.readGame(F.SIGNAL,id,k)
  function show(on){
    active=on
    output.hidden=!on
    tip.hidden=true
    mouse=null
    if(!on)for(const site of found)site.label.hidden=true
  }
  canvas.addEventListener('pointermove',e=>{
    mouse=active&&!e.buttons&&e.pointerType!=='touch'?
      {u:e.clientX,v:e.clientY,time:performance.now()}:null
  })
  for(const event of ['pointerleave','pointerdown','wheel'])
    canvas.addEventListener(event,()=>mouse=null)

  function local(x,z){
    const value=k=>game.probe(x,z,k)
    const region=value(F.REGION)
    const lane=value(F.LANE_ID)
    if(region>=0){
      const type=value(F.MEDIUM)===F.NEBULA?'Туманность':'Пояс астероидов'
      const name=type+' «'+regions[region]+'»'
      const stats='Скорость '+Math.round(100*value(F.SPEED_MULT))+'% · Обзор ×'+value(F.SIGHT_MULT)
      return {type,name,stats,region}
    }
    if(lane>=0){
      const route=k=>game.readGame(F.LANE,lane,k)
      const type=route(F.MAIN_ROAD)?'Магистраль':'Маршрут'
      const name=names[route(F.PORT_A)]+' — '+names[route(F.PORT_B)]
      return {type,name,stats:type,region}
    }
    return {type:'Открытый космос',region}
  }
  function tooltip(){
    tip.hidden=true
    if(!mouse||drag||!$('records').hidden||performance.now()-mouse.time<170)return
    const {u,v}=mouse
    const [x,z]=camera.world(u,v)
    const id=pick(u,v)
    const site=found.find(s=>Math.hypot(s.u-u,s.v-v)<Math.max(11,camera.zoom))
    const {name,stats,region}=local(x,z)
    let heading,info
    if(id>=0){
      heading=names[id]
      info=ports[id].station?'Орбитальная станция':'Планетарный порт'
      if(campaign&&!legacy){
        info+='<br>'+portCondition(F.TILE,id)
        const plan=routeSummary(id)
        if(plan)info+='<br>'+plan
        if(typeof tradeSummary==='function')info+='<br>'+tradeSummary(id)
      }
    }else if(site){
      heading=site.name
      info=campaign?(signal(site.id,F.INVESTIGATED)?'Обследовано':'Нажмите, чтобы обследовать'):'Объект разведки'
    }else if(name){
      heading=name
      info=stats
      if(region>=0)info+='<br>'+(game.probe(x,z,F.SURVEYED)?'Разведано':'Вне разведанной зоны')
    }else return
    const html='<strong>'+heading+'</strong>'+info
    if(tip.innerHTML!==html)tip.innerHTML=html
    tip.hidden=false
    tip.style.left=Math.max(8,Math.min(W-(tip.offsetWidth||213)-8,u+15))+'px'
    tip.style.top=Math.max(8,v+(tip.offsetHeight||95)+20>H?v-(tip.offsetHeight||95)-8:v+16)+'px'
  }

  function update(){
    if(!active)return
    const count=read(F.DISCOVERIES)
    if(count!==found.length){
      const more=sites.filter(s=>signal(s.id,F.VISIBLE)===1)
      const next=more.find(s=>!found.includes(s))
      if(next)note('Обнаружен объект · '+next.name)
      found=more
      // A discovery can happen between the course and arrival log records.
      revision=-1
    }
    if(campaign&&studied!==read(F.INSPECTED)){
      studied=read(F.INSPECTED)
      const site=found.find(s=>signal(s.id,F.INVESTIGATED)&&!s.studied)
      if(site)note(site.name+' · Запись в журнале')
      for(const s of found)s.studied=!!signal(s.id,F.INVESTIGATED)
      revision=-1
      journey.save()
    }
    const here=local(...craft())
    const text=here.region>=0?here.name+' · '+here.stats:here.type
    if(output.textContent!==text)output.textContent=text
    tooltip()
  }
  function labels(used){
    for(const s of found){
      const [x,y]=camera.project(signal(s.id,F.X),signal(s.id,F.Z))
      s.u=x;s.v=y
      const d=Math.max(20,camera.zoom*1.3+14)
      const caption=[y-d,y+d].find(v=>v>90&&v<H-(W<586?146:100)&&
        !used.some(([a,b,r])=>Math.abs(x-a)<r+60&&Math.abs(v-b)<r+13))
      s.label.hidden=!caption||x<55||x>W-55||y<0||y>H
      if(s.label.hidden)continue
      s.label.style.left=x+'px'
      s.label.style.top=caption+'px'
      used.push([x,caption,16])
    }
  }

  function overview(){
    if(atlas.flying)return atlas.fit()
    atlas.close()
    journal(false)
    if(ground.active)return ground.overview()
    if(atlas.enabled){
      camera.home(0,0)
      camera.scale(Math.min((W-60)/157,Math.max(120,H-(W<586?268:188))/122)/camera.zoom)
    }else{
      camera.home(-8,6)
      camera.scale(Math.min(W/163,(H-(W<586?265:210))/107)/camera.zoom)
    }
    spin=0;follow=false;hover=-1;drag?.cancel()
  }
  function choose(u,v){
    if(!campaign)return false
    const site=found.find(s=>Math.hypot(s.u-u,s.v-v)<Math.max(9,camera.zoom)||
      !s.label.hidden&&Math.abs(u-s.u)<54&&Math.abs(v-parseFloat(s.label.style.top))<12)
    if(!site)return false
    journey.investigate(site.id)
    return true
  }
  function reset(){
    for(const s of sites){
      s.label.hidden=true
      s.studied=campaign&&!!signal(s.id,F.INVESTIGATED)
    }
    found=sites.filter(s=>signal(s.id,F.VISIBLE)===1)
    studied=read(F.INSPECTED)
    mouse=null
  }

  function findings(){
    let html='<section class="surveyLog">'+(atlas.enabled?jobJournal()+patrol.targets():'')+
      (ground.active?ground.journalLinks():'<button data-chart="overview">Обзор системы · M</button>'+
      (atlas.enabled?'<button data-chart="stars">Карта звёзд · G</button>':'')+
      (atlas.enabled?'<p>'+atlas.report+'</p>':'')+
      '<details><summary>Чтение карты</summary><p>Сплошные линии — магистрали, пунктир — местные маршруты. Лететь можно в любую сторону. Перетаскивайте карту, меняйте масштаб колесом.</p>'+
      (atlas.enabled?'<p>Цвет номера показывает состояние порта. Зелёный — цел, жёлтый — идёт восстановление, оранжевый — разорён, красный — опустошён. Процент ущерба показывает долю разрушенной инфраструктуры.</p>':'')+'</details>'+
      '<strong>Разведка · '+found.length+' / '+read(F.SIGNALS)+'</strong>'+
      '<p>Исследуйте туманности и пояса астероидов. Круг у корабля показывает дальность обзора.</p>')
    if(campaign)html+='<section><button data-chart="save" title="Записать в ручной слот">Сохранить</button>'+
      '<button data-chart="load" title="Открыть ручной слот и заменить автосохранение" '+(journey.slots.hasManual?'':'disabled')+'>Загрузить</button></section>'+
      '<button data-chart="new" '+(journey.pending()?'disabled':'')+'>Новая кампания <span>Мир '+read(F.WORLD_SEED)+'</span></button>'
    if(!ground.active)for(const s of found){
      html+='<button data-site="'+s.id+'">'+s.name+' <span>На карте</span></button>'
      if(campaign){
        if(!s.studied)html+='<button data-flight="'+s.id+'" '+(journey.pending()?'disabled':'')+'>Лететь к объекту →</button>'
        else html+='<p class="research">'+reports[s.id]+'</p>'
      }
    }
    return html+(campaign?'':'<section><button data-chart="save">Сохранить</button>'+
      '<button data-chart="load" '+(saved?'':'disabled')+'>Загрузить</button></section>')+'</section>'
  }
  function bytes(){
    return new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize()).slice()
  }
  function restore(data){
    new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(data)
    return game.restore(data.length)===1
  }
  $('records').addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(!active||!button)return
    if(button.dataset.band!==undefined)return patrol.broadcast(Number(button.dataset.band))
    if(button.dataset.town!==undefined)return ground.go(Number(button.dataset.town))
    if(button.dataset.flight!==undefined)return journey.investigate(Number(button.dataset.flight))
    if(button.dataset.site!==undefined){
      const id=Number(button.dataset.site)
      camera.home(signal(id,F.X),signal(id,F.Z))
      spin=0;follow=false
      journal(false)
      return
    }
    switch(button.dataset.chart){
      case 'close':journal(false);break
      case 'jobGoal':jobLocate();break
      case 'jobRoute':jobRoute();break
      case 'overview':overview();break
      case 'orbit':ground.change();break
      case 'stars':journal(false);if(!atlas.active)atlas.toggle();break
      case 'new':journey.newGame();break
      case 'save':
        if(campaign){
          if(menu&&journey.slots.hasManual)return menu.overwrite()
          if(!journey.saveManual())return note($('voyageWarning').textContent)
          $('records').querySelector('[data-chart=load]').disabled=false
          return note('Рейс записан в ручной слот')
        }
        try{
          localStorage.setItem(key,encodeSnapshot(bytes()))
          saved=true
          $('records').querySelector('[data-chart=load]').disabled=false
          note('Полёт и разведка сохранены')
        }catch{note('Хранилище браузера недоступно')}
        break
      case 'load':
        if(campaign)return note(journey.loadManual()?'Рейс восстановлен':'Не удалось прочитать ручное сохранение')
        try{
          const data=Uint8Array.from(atob(localStorage.getItem(key)),ch=>ch.charCodeAt(0))
          const previous=bytes()
          if(!restore(data))throw Error()
          if(read(F.SCENARIO)!==F.ORBIT){restore(previous);throw Error()}
          for(const s of sites)s.label.hidden=true
          found=sites.filter(s=>signal(s.id,F.VISIBLE)===1)
          const paused=!!ship(F.PAUSED)
          $('pause').setAttribute('aria-pressed',String(paused))
          $('pause').setAttribute('aria-label',paused?'Продолжить полёт':'Пауза')
          revision=-1;steps=0;hover=-1
          journal(false);home();update()
          note('Полёт восстановлен')
        }catch{note('Не удалось загрузить сохранение')}
        break
    }
  })
  return {update,labels,show,findings,regions,overview,choose,reset}
}
