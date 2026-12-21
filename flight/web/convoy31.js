// The map, radio call and invoice read the same dispatch. In particular,
// a separate encounter while en route must never display a rescue marker.
function convoyStage(){
  const kind=storyRead(F.STORY_STAGE)
  if(kind===F.STORY_STAGE_MINE)return game.readGame(F.JOB,-1,F.SHIFT_STAGE)>=0?kind:0
  return [F.STORY_STAGE_CRASH,F.STORY_STAGE_FILTERS,F.STORY_STAGE_PROOF].includes(kind)&&
    game.readGame(F.JOB,-1,F.SHUTTLE_CRATE)>=0?kind:0
}
function convoyBrief(kind){
  switch(kind){
    case F.STORY_STAGE_CRASH:return {
      place:'Место крушения',target:'Капсулы',task:'Открыть капсулы',pick:'Открыть',launch:'К обломкам',
      line:'«Жёлтое одеяло видите? Под ним три капсулы. Как откроете первую, пламя пойдёт по общей магистрали. Открывайте вместе!»',
      rule:'До вскрытия поставьте бойца на метку и ещё двоих рядом. Каждый откроет одну капсулу с тремя людьми. Для вывоза девятерых нужны три бойца.',
      terms:'3 капсулы · по 180 кр.',timer:'Взлёт до конца 12-го',
      guide:'Открыть капсулы можно один раз. Подберите маяк, если проводник выбыл. Вызовите челнок и верните весь отряд в зону посадки.',
      lost:'Маяк смолк. На фотографии с башни виден только край жёлтого одеяла.'
    }
    case F.STORY_STAGE_FILTERS:return {
      place:'Пиратский трюм',target:'Фильтры',task:'Вернуть фильтры с борта',pick:'Взять фильтры',
      line:'«Не стреляйте по трюму. Если разнесёте корабль, дышать под куполом будет нечем. Стыкуйтесь и ищите жёлтый футляр».',
      rule:'Заберите футляр, вызовите челнок и соберитесь у шлюза. После 4-го раунда каждые два раунда портится один фильтр. За каждый целый заплатят 178 кр.',
      guide:'Вывезите футляр с пиратского корабля. Если носитель выбыл, подберите груз другим бойцом.',
      lost:'До купола фильтры не дошли. Мара зачитывает в эфире новый график подачи воздуха.'
    }
    case F.STORY_STAGE_MINE:return {
      place:'Закрытая шахта',target:'Привод',task:'Поднять людей из шахты',launch:'Спуститься в шахту',
      line:'В ответ на сигнал в трубке раздаётся кашель. «Нас шестеро. Кто-нибудь, прижмите рычаг внизу. Иначе вентилятор остановится».',
      rule:'Подайте ток внизу, запустите клеть сверху и ведите смену по галерее. Пока выводите людей, держите второго бойца у нижнего привода, иначе двое не дойдут.',
      terms:'6 шахтёров · до 470 кр.',timer:'Воздуха на 6 раундов',
      guide:'После 6-го, 9-го и 12-го раунда теряете по одному человеку. Ведите смену по настилу к дальней лестнице. Если отойдёте, люди будут ждать. У лестницы выведите смену.',
      lost:'У нижнего привода остались шесть касок. На вызовы Ники больше не отвечают.'
    }
    case F.STORY_STAGE_PROOF:return {
      place:'Архив рудника',target:'Самописец',task:'Вынести самописец',pick:'Изъять',launch:'Войти в архив',
      line:'На пломбе самописца вчерашняя дата. «Официально здесь восемь лет никто не работает, — говорит хозяин. — Заберите ленту вместе с прибором».',
      rule:'Унесите самописец с поста охраны. Вызовите челнок до конца 7-го раунда и верните весь отряд к трапу. Хозяин ждёт в этом порту.',
      terms:'Единственная запись',timer:'Взлёт до конца 8-го',
      guide:'Если носитель выбыл, заберите прибор другим бойцом. Охрану можно обойти.',
      lost:'Прибор остался у охраны. В столице опечатали архив. Хозяин рудника отрицает встречу.'
    }
  }
}
function convoyScene(id,scene){
  const {get,p,branch}=scene,kind=get(F.STORY_STAGE)
  const n=get(F.STORY_RESCUE_LOAD),brief=convoyBrief(kind)
  if(p===F.STORY_NEW||p===F.STORY_FORK||id===F.STORY_SHAFT&&p===F.STORY_LEFT&&!n){
    scene.low=id===F.STORY_CONVOY?178:78
    scene.pay=scene.low+'–'+Math.max(get(F.STORY_PAY_A),get(F.STORY_PAY_B))+' кр.'
  }
  if(brief){
    scene.task=brief.task
    scene.line=brief.line
    scene.pay=(kind===F.STORY_STAGE_PROOF?'':'до ')+get(F.STORY_PAY)+' кр.'
    if(kind===F.STORY_STAGE_FILTERS)scene.line+=' '+brief.rule
    return scene
  }
  if(!n)return scene
  if(id===F.STORY_CONVOY){
    scene.task=branch?'Вернуть фильтры · '+n+'/5':'Высадить людей · '+n+'/9'
    scene.line=branch?'Мара пересчитала целые фильтры. «Спасибо. Хоть в детском отсеке можно будет открыть заслонки».':
      'Радист считает спасённых по списку. На полях, возле каждого имени, рисует крошечное солнце.'
  }else{
    scene.task=branch?'Отдать самописец хозяину':'Передать Нике список · '+n+'/6'
    scene.line=branch?'Хозяин поставил рядом с весами пустую канистру. «Ленту и прибор сюда. Деньги возьмите на столе».':
      'Ника выносит к выходу одеяла. «Скажите, сколько кружек ставить?» Вы передаёте ей список.'
  }
  return scene
}
function convoyLand(scene,{panel,add,button,act,controls,help,cancel}){
  const kind=scene.get(F.STORY_STAGE),brief=convoyBrief(kind)
  if(!scene.here||!brief?.launch)return false
  add(panel,'p','jobBody',brief.line)
  add(panel,'div','storyStep','<span>'+brief.terms+'</span><b>'+brief.timer+'</b>')
  help(brief.rule)
  if(kind===F.STORY_STAGE_MINE)help('После 6-го, 9-го и 12-го раунда теряете по человеку.')
  if(kind===F.STORY_STAGE_CRASH)help('Вызовите челнок и вернитесь к трапу всей группой с маяком.')
  const row=controls(),ready=read(F.CAN_DEPART)
  button(row,'jobMain',brief.launch,act(F.STORY_LAND)).disabled=!ready
  cancel(row)
  if(!ready)help('Проверьте состав отряда и свободное место в трюме.')
  return true
}
function convoyEnding(id,get,receipt){
  const result=get(F.STORY_RESULT),n=get(F.STORY_RESCUE_LOAD),convoy=id===F.STORY_CONVOY
  if(get(F.STORY_PHASE)===F.STORY_LOST){
    if(result<0){
      const kind=convoy?(result===-1?F.STORY_STAGE_CRASH:F.STORY_STAGE_FILTERS):(result===-1?F.STORY_STAGE_MINE:F.STORY_STAGE_PROOF)
      receipt.text=convoyBrief(kind).lost
    }
    return receipt
  }
  if(!n||get(F.STORY_PHASE)===F.STORY_CANCELLED)return receipt
  const side=get(F.STORY_PHASE)===F.STORY_END_B
  if(convoy){
    receipt.rumour=side?'Под куполом работают фильтры · '+n+'/5':'У башни встречают спасённых · '+n+'/9'
    receipt.text=(side?'Целых фильтров '+n+' из 5. ':'Спасено '+n+' из 9. ')+(side?
      (n===5?receipt.text:'В детском отсеке воздух снова чистый. Остальные ждут следующей поставки. Девять семей вывесили жёлтые ленты.'):
      (n===9?receipt.text:'Мара встречает людей у трапа. Невостребованные письма она кладёт под жёлтую лампу. Фильтры ушли вместе с пиратами.'))
  }else{
    receipt.rumour=side?'На руднике сожгли табели':'Из шахты вывели людей · '+n+'/6'
    receipt.text=side?'Самописец и лента исчезают в плавильной печи. Ника остаётся у телефона. Снизу время от времени звонят.':
      'Спасено '+n+' из 6. '+(n===6?'Старый мастер последним выходит на свет. В кармане у него табели всех восьми лет.':
      'Ника вычёркивает имена тех, кто поднялся. Лист с оставшимися прикалывает над телефоном.')
  }
  return receipt
}
function convoyShuttle({action,carrier,name,loaded,here,level}){
  const kind=convoyStage(),brief=convoyBrief(kind)
  if(!brief)return
  const n=storyRead(F.STORY_RESCUE_LOAD),crash=kind===F.STORY_STAGE_CRASH
  const free=carrier<0,opened=crash&&storyRead(F.STORY_RESULT)>40
  const target=opened?'Маяк':brief.target
  const value=crash?(opened?'С нами ':'Можно спасти ')+n+'/9':
    kind===F.STORY_STAGE_FILTERS?'Целы '+n+'/5 · '+178*n+' кр.':'Лента и самописец'
  const hint=free?(opened?'Подберите маяк':crash?'По трое на бойца':kind===F.STORY_STAGE_FILTERS?'Утечка с 5-го раунда':'К посту охраны'):
    loaded&&here?'На борту':name(carrier)
  $('crateHint').textContent=value+' · '+hint
  $('crateLabel').textContent=(free?target:name(carrier)+' · '+target.toLowerCase())+level(F.SHUTTLE_CRATE)
  $('shuttleLoad').textContent=value+' · '+(free?'на месте':loaded&&here?'на борту':loaded?'у трапа':'вне зоны')
  if(action===F.JOB_PICKUP)$('crateAction').textContent=opened?'Взять маяк':brief.pick
  if(free)$('shuttleReason').textContent=opened?'Вернитесь за маяком.':brief.rule
}
function convoyAftermath(outcome,labels,reasons){
  const kind=convoyStage(),brief=convoyBrief(kind)
  if(!brief)return false
  const n=storyRead(F.STORY_RESCUE_LOAD)
  if(outcome!==F.VICTORY){
    reasons[outcome]=(game.readGame(F.JOB,-1,F.SHUTTLE_EXPIRED)>0?'Время вышло. ':'')+brief.lost+' Заказ закрыт без оплаты.'
    return true
  }
  const filters=kind===F.STORY_STAGE_FILTERS,crash=kind===F.STORY_STAGE_CRASH
  const max=crash?9:filters?5:kind===F.STORY_STAGE_MINE?6:1
  labels[outcome]=(max===1?'Самописец у вас':(filters?'Целых фильтров ':'Спасено ')+n+' из '+max)
  const goal=filters?F.STORY_ISSUER:crash?F.STORY_FORK_SITE:F.STORY_GOAL
  const task=filters?'Верните фильтры Маре':crash?'Доставьте людей к башне':max===1?'Отдайте прибор хозяину':'Передайте Нике список спасённых'
  reasons[outcome]=task+' · '+storyPlace(storyRead(goal))+'. К выплате '+Math.floor(storyRead(F.STORY_PAY)*n/max)+' кр.'
  return true
}
