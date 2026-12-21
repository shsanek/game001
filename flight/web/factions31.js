// Display names only. Operators, local specialisation and employers come
// from the same world data as the port, fleet or signed commission.
const factions=(()=>{
  const profiles=[
    ['Верфи «Фарватер»','Фарватер','Строят почтовые и грузовые суда. Выкупают повреждённые корпуса и охраняют поставки металла.'],
    ['Союз «Смена»','Смена','Собирают партии груза для колоний. Поддерживают связь с полевыми больницами.'],
    ['Мастерские «Общий борт»','Общий борт','Возвращают в строй цеха и доки. Подгоняют снятые с кораблей узлы к старым корпусам.'],
    ['Независимые порты','Независимые','Каждый причал управляется местными жителями. На границе артель «Девятый шлюз» собирает технику из обломков.'],
    ['Хор Ирт','Хор Ирт','Защищают колыбели в туманностях. Огонь прекращён, мирного договора нет. Охрана кладки проверяет каждый корабль.'],
    ['Рейдеры','Рейдеры','Перехватывают грузы. Базы устраивают на складах, в приисках и на захваченных судах.']
  ]
  const roles=['Орбитальные стапели','Поставки на верфи','Грузовой узел','Снабжение клиник','Восстановление жилья',
    'Ремонтные бригады','Местная артель','Разборка судов','Посёлок у ретранслятора']
  const get=(id,key)=>game.readGame(F.FACTION,id,key)
  const name=id=>profiles[id]?.[0]||''
  const short=id=>profiles[id]?.[1]||''
  const interest=id=>profiles[id]?.[2]||''
  const port=uid=>get(uid,F.FACTION_PORT)
  const role=uid=>roles[get(uid,F.FACTION_ROLE)]||''
  const job=(kind=-1)=>get(kind,F.FACTION_JOB)
  const story=(id=-1)=>get(id,F.FACTION_STORY)
  const fleet=id=>get(id,F.FACTION_FLEET)
  const system=id=>get(id,F.FACTION_SYSTEM)
  const presence=id=>get(id,F.FACTION_PRESENCE)
  const ports=(system,id)=>get(system*F.FCT_COUNT+id,F.FACTION_PORTS)
  return {name,short,interest,port,role,job,story,fleet,system,presence,ports}
})()
