// Only the actual landing owns a tactical overlay. An interception on
// the way to the antenna still uses the normal ship and pirate report.
function echoField(){
  const kind=storyRead(F.STORY_STAGE)
  if(kind===F.STORY_STAGE_AIR)return game.readGame(F.JOB,-1,F.DATA_CELL)>=0?kind:0
  return (kind===F.STORY_STAGE_TAPE||kind===F.STORY_STAGE_PAPERS)&&
    game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)>=0?kind:0
}
function echoBrief(kind){
  if(kind===F.STORY_STAGE_AIR)return {
    place:'Поселковая антенна',target:'Передатчик',task:'Удержать передатчик',launch:'К передатчику',
    line:'«Красная лампа горит, пока кто-то держит ключ. Если меня оттеснят, встаньте на моё место. Дайте ей договорить».',
    terms:'Две волны охраны',timer:'3 раунда',
    rule:'Займите передатчик и включите эфир. Нужен боец на точке в конце каждого раунда. Пока точка пуста, передача стоит.',
    guide:'При отходе сохраняется услышанная часть. Каждая треть даёт +4 известности. Оплата только за полную запись.'
  }
  if(kind===F.STORY_STAGE_TAPE)return {
    place:'Хранилище студии',target:'Кассета',task:'Вынести кассету из студии',launch:'Войти в хранилище',
    line:'Секретарь управы гасит экран. «Файл мне не нужен. Привезите саму кассету, вместе с пломбой. Иначе сделки не будет».',
    terms:'Кассета под охраной',timer:'Взлёт до конца 11-го раунда',
    rule:'Встаньте на метку, заберите кассету и вызовите челнок до конца 10-го раунда. Верните весь отряд к трапу.',
    guide:'Если носитель выбыл, подберите кассету другим бойцом. При отходе управа откажется от сделки.'
  }
  if(kind===F.STORY_STAGE_PAPERS){
    const limit=debtRead(F.DEBT_DEADLINE)
    return {
      place:'Портовый архив',target:debtRead(F.DEBT_PROOF)<0?'Картотека':'Дело',task:'Найти дело о продаже',launch:'Войти в архив',
      line:'Архивист показывает на трубы. «Сюда уже идёт вода. По картотеке найдёте дело о продаже „'+debtHull()+'“. '+
        (debtSold()?'Первый корпус сдан на верфь. Квитанции об обмене лежат ниже всех, их зальёт первыми».':'Берегите лист с подписью писаря».'),
      terms:'Подлинник до конца '+limit+'-го',timer:'Взлёт до конца 11-го',
      rule:'Сверьте номер в картотеке, заберите дело и вызовите челнок. Взлетите всем отрядом до конца '+limit+'-го раунда, чтобы выдать Вика.',
      guide:'Позже уцелеет только копия для ссуды. Вызовите челнок до конца 10-го раунда. После 11-го дело пропадёт.'
    }
  }
}
function echoScene(scene){
  const {p,get}=scene,brief=echoBrief(get(F.STORY_STAGE))
  if(brief){
    scene.line=brief.line
    scene.task=brief.task
  }else if(p===F.STORY_LEFT&&get(F.STORY_AIR_PERCENT)===100){
    scene.task='Получить плату за эфир'
    scene.line='Из динамика отвечают сразу три голоса. «Сев, повтори адрес. Мы жили через два дома».'
  }else if(p===F.STORY_RIGHT&&get(F.STORY_RESULT)===34){
    scene.line='Кассета на борту. Секретарь просит доставить её в другую систему и проверить пломбу перед передачей.'
  }
  return scene
}
function echoLand(scene,{panel,add,button,act,controls,help,cancel}){
  const brief=echoBrief(scene.get(F.STORY_STAGE))
  if(!brief||!scene.here)return false
  add(panel,'p','jobBody',brief.line)
  add(panel,'div','storyStep','<span>'+brief.terms+'</span><b>'+brief.timer+'</b>')
  help(brief.rule+' '+brief.guide)
  const row=controls(),ready=read(F.CAN_DEPART)
  button(row,'jobMain',brief.launch,act(F.STORY_LAND)).disabled=!ready
  cancel(row)
  if(!ready)help('Проверьте состав отряда и свободное место в трюме.')
  return true
}
function echoFragment(percent){
  return 'В эфир ушло '+percent+'%. '+(percent>=66?
    'Девочка назвала улицу. К утру на ней зажгли свет во всех окнах. Номер дома так и не прозвучал.':
    percent?'Посёлок услышал детский голос. Имя и адрес заглушила сирена.':'Красная лампа погасла раньше, чем девочка успела заговорить.')
}
const echoTapeLost='Кассета осталась в хранилище. Секретарь снял предложение о покупке.'
const echoDeedLost='Вода смыла чернила с обоих листов. Претензию Реи оставили без решения. Корабль остаётся у вас, ссуда не оформлена.'
function echoEnding(id,get,receipt){
  const n=get(F.STORY_RESULT),p=get(F.STORY_PHASE)
  if(p===F.STORY_LOST){
    if(id===F.STORY_DEBT&&n===-8)receipt.text=echoDeedLost
    if(id===F.STORY_ECHO&&n===-7)receipt.text=echoTapeLost
    if(id===F.STORY_ECHO&&n<=-4&&n>=-6){
      receipt.headline='Эфир прерван'
      const percent=get(F.STORY_AIR_PERCENT)
      receipt.text=echoFragment(percent)
      receipt.rumour=percent?'У антенны слушают уцелевшую часть записи · '+percent+'%':'Поселковая антенна молчит'
    }
  }
  if(id===F.STORY_ECHO&&n===33&&(p===F.STORY_CANCELLED||p===F.STORY_LOST))
    receipt.text='В эфир ушло 100% записи. Девочка успела назвать адрес. За оплатой к Севу никто не пришёл.'
  return receipt
}
function echoShuttle({action,carrier,name,loaded,here,round}){
  const kind=echoField()
  if(kind!==F.STORY_STAGE_PAPERS&&kind!==F.STORY_STAGE_TAPE)return
  const papers=kind===F.STORY_STAGE_PAPERS,brief=echoBrief(kind)
  const index=papers&&debtRead(F.DEBT_PROOF)<0,free=carrier<0
  const limit=debtRead(F.DEBT_DEADLINE)
  const value=papers?(round>limit?'Только копия · ссуда':'Подлинник до конца '+limit+'-го'):'Кассета под пломбой'
  $('crateHint').textContent=value+' · '+(free?brief.target:loaded&&here?'На борту':name(carrier))
  $('crateLabel').textContent=free?brief.target:name(carrier)+' · '+brief.target.toLowerCase()
  $('shuttleLoad').textContent=value+' · '+(free?'на месте':loaded&&here?'на борту':loaded?'у трапа':'вне зоны')
  if(action===F.JOB_PICKUP)$('crateAction').textContent=index?'Сверить номер':papers?'Взять дело':'Взять кассету'
  if(free)$('shuttleReason').textContent=index?'Дойдите до картотеки и сверьте номер корпуса.':papers?'Подберите дело о продаже.':'Подберите кассету.'
}
function echoAftermath(outcome,labels,reasons){
  const kind=echoField()
  if(!kind)return false
  if(kind===F.STORY_STAGE_AIR){
    const n=game.readGame(F.JOB,-1,F.DATA_PROGRESS)
    labels[F.VICTORY]='Эфир завершён'
    reasons[outcome]=outcome===F.VICTORY?'Весь посёлок услышал адрес. Получите у Сева '+storyRead(F.STORY_PAY)+' кр. в местном порту.':
      echoFragment(storyRead(F.STORY_AIR_PERCENT))+(n?' Известность за эфир +'+n*4+'.':'')+' Без выплаты.'
  }else if(outcome!==F.VICTORY){
    reasons[outcome]=(game.readGame(F.JOB,-1,F.SHUTTLE_EXPIRED)>0?'Время вышло. ':'')+
      (kind===F.STORY_STAGE_TAPE?echoTapeLost:echoDeedLost)+' Без выплаты.'
  }else if(kind===F.STORY_STAGE_TAPE){
    labels[outcome]='Кассета на борту'
    reasons[outcome]='Передайте её секретарю управы · '+storyPlace(storyRead(F.STORY_BRANCH_B))+' · '+storyRead(F.STORY_PAY)+' кр.'
  }else{
    const intact=read(F.ROUND)<=debtRead(F.DEBT_DEADLINE)
    labels[outcome]=intact?'Подлинник спасён':'Уцелела копия'
    reasons[outcome]=(intact?'Подпись на месте. Можно выдать Вика или принять ссуду.':'Подпись размыло. Без неё Вик согласен только на ссуду.')+
      ' Писарь ждёт в порту '+storyPlace(storyRead(F.STORY_FORK_SITE))+'.'
  }
  return true
}
