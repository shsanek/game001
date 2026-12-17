// The deed follows the original purchase. Even buying another hull of the
// same class later cannot turn the new vessel into the disputed one.
const debtRead=k=>storyRead(k,F.STORY_DEBT)
const debtHull=()=>['Веспер','Стриж','Аргос'][read(F.CAMPAIGN_ORIGIN)]
const debtSold=()=>game.readGame(F.YARD,-1,F.YARD_SERIAL)>0
function debtNotice(){
  // Leave local voices at the other ports. The seller's letter can also
  // be opened from their boards and follows the crew until they answer.
  if(read(F.SYSTEM_ID)||read(F.DOCKED)||debtRead(F.STORY_PHASE)!==F.STORY_NEW||
     storyRead(F.STORY_ACTIVE)>=0||game.readGame(F.JOB,-1,F.JOB_ID)>0)return ''
  return (debtSold()?'Рея оспаривает сделку':'Рея требует вернуть «'+debtHull()+'»')+'. Письмо в «Заказах».'
}

storyData[F.STORY_DEBT]={
  get title(){return 'Долг за «'+debtHull()+'»'},
  tag:'Спор о продаже',
  get voice(){
    const p=debtRead(F.STORY_PHASE),here=debtRead(F.STORY_HERE)
    if(p===F.STORY_SCAN&&here||p===F.STORY_FORK&&!here)return 'Портовый архив'
    if(p===F.STORY_FORK)return 'Вик · писарь'
    return 'Рея · продавец'
  },
  seal:'M7 25H5V4h16l5 5v6M20 4v6h6M9 10h7M9 14h10M9 18h6M9 22h5M17 21a5 5 0 1 0 10 0 5 5 0 1 0-10 0M19 25l-1 5 4-2 4 2-1-5',
  get open(){
    return '«Я заглянула в реестр. Там у нас аренда. '+(debtSold()?
      'Вы уже сдали „'+debtHull()+'“ на верфь? Тогда требую его стоимость.':
      'Срок вышел. Верните „'+debtHull()+'“.')+' Если я ошиблась, покажите мне подлинник».'
  },
  ask:'Найти договор в архиве',
  fork:'«Я записал вашу покупку как аренду. Мне платят за каждый борт в прокате. Не выдавайте меня. Я верну запись и оформлю вам ссуду».',
  branches:['Выдать Вика Рее','Скрыть подлог и взять ссуду'],
  steps:['Передать Рее подлинник','Подписать договор в кассе'],
  lines:['В журнале правок сохранилась подпись Вика. Покажите Рее оба листа.',
    'Вик восстановил запись. Покажите её Рее и заберите ссуду в кассе порта.'],
  ends:['Рея отзывает претензию и платит за простой. «У меня здесь своя контора. Возьмётесь за местную работу — доплачу лично».',
    'Рея видит в реестре отметку «продано» и платит за простой. В кассе вас уже ждёт ссуда от Вика.'],
  rumours:['Рея доплачивает за местные контракты','Рея отозвала претензию']
}
function debtScene(scene){
  const {p,here,get,branch}=scene
  if(p===F.STORY_SCAN&&here){
    scene.line='Архивист находит два листа с одним номером. На верхнем — «аренда». Нижний прошит медной нитью. Печать цела.'
    scene.task='Вскрыть подлинник'
  }
  if(p===F.STORY_FORK&&!here){
    scene.line='«Продано. Расчёт полный». Аренду вписал ночной писарь Вик. Архивист обводит в табеле адрес его новой смены.'
    scene.task='Найти писаря Вика'
  }
  if(scene.fork)scene.task='Решить судьбу писаря'
  if(p===F.STORY_LEFT||p===F.STORY_RIGHT)scene.stage=here?'Расчёт':'Возвращение'
  scene.pay=get(F.STORY_PAY_A)+' кр.'+(branch?' и ссуда '+debtLoan()+' кр.':'')
  return scene
}
const debtLoan=()=>debtRead(F.STORY_PAY_B)-debtRead(F.STORY_PAY_A)
const debtContact=()=>'Рея · +'+debtRead(F.DEBT_PORT_BONUS)+' кр. при сдаче контрактов из порта '+storyPlace(debtRead(F.STORY_ISSUER))
function debtAccount(){
  const due=debtRead(F.DEBT_BALANCE)
  return due?'Долг по ссуде · '+due+' кр.':'Ссуда погашена'
}
function debtEnd(end,branch){
  end.bill+='<br>'+(branch?'За простой '+debtRead(F.STORY_PAY_A)+' кр. · '+debtAccount():debtContact())
  if(branch)end.rumour=debtAccount()
  return end
}
function debtPanel({panel,add,button,act,controls,help,mode,route,change}){
  const {p,dest,story,here,task,branch,fork,line,get}=storyScene(F.STORY_DEBT)
  const intro=p===F.STORY_NEW,filing=p===F.STORY_SCAN
  const pay=get(F.STORY_PAY_A),loan=debtLoan()
  const terms='На погашение ссуды пойдёт половина выплаты при сдаче контракта, до '+get(F.DEBT_INSTALLMENT)+' кр. за раз.'
  add(panel,'p','jobBody',line)
  if(mode==='error')help('Действие недоступно. Проверьте текущую цель.')
  if(fork){
    const choices=add(panel,'div','storyFork')
    for(let i=0;i<2;++i){
      const label=story.branches[i],effect=i?'Новый долг · '+loan+' кр.':debtContact()
      const relation=get(i?F.STORY_CHANGE_B:F.STORY_CHANGE_A),fame=get(i?F.STORY_RENOWN_B:F.STORY_RENOWN_A)
      const reward=get(i?F.STORY_PAY_B:F.STORY_PAY_A)
      button(choices,'storyOption','<span>'+label+'<small>'+effect+'</small></span><b>'+reward+' кр.</b>'+
        '<small class="portEffect">Известность +'+fame+' · Отношения +'+relation+'</small>',act(i?F.STORY_CHOOSE_B:F.STORY_CHOOSE_A))
    }
    help('Выплата в порту '+storyPlace(get(F.STORY_ISSUER))+'. '+terms)
  }else{
    const risk=here?0:get(F.STORY_RISK)
    const target=add(panel,'div','storyStep')
    const caption=here&&filing?'Дело о продаже · «'+debtHull()+'»':here?'Разговор с Реей':task
    add(target,'span','',caption+'<small>'+storyPlace(dest)+'</small>')
    add(target,'b','',(branch?pay+loan:pay)+' кр.<small>'+(here?'Вы на месте':risk>0?'Риск пути '+'◆'.repeat(risk):'Сверьте маршрут')+'</small>')
    if(intro){
      help((debtSold()?'Спор касается первого корабля. ':'Корабль остаётся у вас. ')+'Полёты и обмен на верфи разрешены. Рея обещает оплатить простой.')
      button(controls(),'jobMain','Оспорить претензию',act(F.STORY_START))
      return
    }
    if(branch)help('Ссуда '+loan+' кр. входит в выплату. '+terms)
    else if(p===F.STORY_LEFT)help(debtContact())
    if(here)button(controls(),'jobMain',filing?task:task+' · '+(branch?pay+loan:pay)+' кр.',act(F.STORY_CONTINUE))
    else{
      if(ground.active&&!ground.local(dest))help(forecast(-1,F.CAN_ASCEND)?'Сначала поднимитесь на орбиту.':'Вернитесь в столицу для взлёта.')
      else if(ground.satellite(dest)&&!ground.local(dest))help('У планеты снова нажмите на золотой ромб для спуска.')
      const row=controls()
      button(row,'jobMain','Вылететь к цели',()=>route(false))
      button(row,'','На карте',()=>route(true))
    }
  }
  button(panel,'storyAbandon','Отказаться от задания',()=>change('giveUp'))
}
function debtContract(delta){
  if(delta>0)return 'В выплату входит доплата Реи · +'+delta+' кр.'
  return 'При сдаче удержат '+(-delta)+' кр. по ссуде. Показана сумма после удержания. Остаток долга составит '+(debtRead(F.DEBT_BALANCE)+delta)+' кр.'
}
