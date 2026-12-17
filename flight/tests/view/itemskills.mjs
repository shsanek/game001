import {loadPage,store} from './packed.mjs'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'

// Equip the module at a real port, then meet a pack on the surface.
// Expensive projectors require completing paid contracts first.
const play=runInNewContext(readFileSync('tests/view/story-play29.js','utf8')+';storyPlay29')
function moduleBattle(g,F,kind){
  const read=k=>g.readGame(F.GAME,0,k),unit=(i,k)=>g.readGame(F.UNIT,i,k)
  const act=(...args)=>assert.equal(g.act(...args),1,'setup '+args)
  const fly=()=>{
    if(g.readGame(F.SHIP,0,F.PAUSED))act(F.PAUSE_FLIGHT)
    act(F.ADVANCE,3600)
  }
  assert.ok(g.startCampaign(kind===F.MOD_CORE?12:kind===F.MOD_TICK?5:0,F.START_SETTLERS))
  act(F.SELECT,0)
  for(let i=0;i<30&&g.readGame(F.SHIP,0,F.UNDERWAY);i++)fly()
  act(F.PORT,1)
  const offer=kind+F.SUPPLY_COUNT,price=g.readGame(F.MARKET,offer,F.BUY_PRICE)
  assert.ok(price>0)
  for(const order of [F.JOB_ARCHIVE,F.JOB_SALVAGE,F.JOB_SHIFT,F.JOB_DOWNLOAD,F.JOB_SHUTTLE]){
    if(read(F.CREDITS)>=price)break
    if(g.readGame(F.JOB,order,F.JOB_ID)>0)play(g,F,-1,order)
  }
  act(F.BUY_CARGO,offer)
  const actor=kind<F.MOD_GLINT?0:3
  act(F.FIT_CARGO,actor,F.MODULE,g.readGame(F.CARGO,read(F.CARGO_COUNT)-1,F.SERIAL))
  act(F.PORT)
  act(F.DESCEND)
  act(F.PURSUE,0)
  for(let n=0;n<30&&g.readGame(F.FLEET,-1,F.FLEET_PENDING)<0;n++)fly()
  act(F.INTERCEPT)
  const mask=g.readGame(F.CATALOG,kind,F.ACTION_MASK)
  const ids=Array.from({length:F.ACTION_COUNT},(_,id)=>id).filter(id=>Math.floor(mask/2**id)%2)
  assert.equal(ids.length,kind===F.MOD_WHIP?3:2)
  for(let n=0;n<210&&!read(F.OUTCOME);n++){
    const from=unit(actor,F.CELL)
    if(read(F.ACTIVE)===actor&&!read(F.AUTOMATIC)){
      const legal=[]
      for(let i=read(F.BATTLE_LIMIT);i<read(F.UNITS);i++){
        const cell=unit(i,F.CELL)
        if(cell>=0&&g.previewAttack(actor,cell)&&ids.every(id=>g.previewSkill(actor,id===F.WHIP_RETURN?from:cell,id)))legal.push(cell)
      }
      if(legal.length===1)return {actor,cell:legal[0],from,ids}
    }
    act(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
  }
  assert.fail('No target for '+kind)
}

for(const size of [[612,672],[1440,900]]){
  store.clear()
  const setup=loadPage(...size,true),{F}=setup
  for(let kind=F.MOD_TICK;kind<=F.MOD_NOVA;kind++){
    const {actor,cell,from,ids}=moduleBattle(setup.game,F,kind)
    const snapshot=setup.snapshot().toString('base64')
    for(const [which,id] of ids.entries()){
      store.clear()
      store.set('astera.stellar',snapshot)
      const page=loadPage(...size,true)
      const {game,read,$,key,click}=page
      assert.equal(read(F.ACTIVE),actor)
      assert.equal($('orders').innerHTML.match(/data-order=/g).length,ids.length+1)
      assert.doesNotMatch($('orders').innerHTML,/undefined|NaN/)
      key('KeyI')
      assert.equal($('kitModule').innerHTML.match(/<strong>/g).length,ids.length)
      assert.doesNotMatch($('kitModule').innerHTML,/undefined|NaN/)
      key('Escape')
      const untouched=page.snapshot()
      const index=String(which+1)
      key('Digit'+index)
      key('Escape')
      assert.ok(untouched.equals(page.snapshot()))
      $('orders').onclick({target:{closest:()=>({dataset:{order:index}})}})
      const self=id===F.WHIP_RETURN
      if(!self)key('KeyN')
      assert.equal(read(F.SELECTED),self?from:cell)
      assert.equal(game.actionInfo(F.ACTION_TYPE),id)
      assert.equal($('move').disabled,false)
      assert.ok($('route').innerHTML.includes(game.actionInfo(F.VALUE)+' ОД'))
      assert.doesNotMatch($('details').innerHTML,/undefined|NaN/)
      if(id===F.TICK_PUSH)assert.match($('details').innerHTML,/Сдвиг на гекс/)
      if(id===F.CORE_LOCK)assert.match($('details').innerHTML,/Оглушение.*75%/)
      if(self)assert.match($('details').innerHTML,/Реверс.*Ответ на промах/)
      if(!self){
        key('KeyS')
        assert.match($('statusPanel').innerHTML,/Навык/)
        key('Escape')
      }
      const loaded=loadPage(...size,true)
      assert.equal(loaded.game.actionInfo(F.ACTION_TYPE),id)
      if(which===0)loaded.click('move')
      else loaded.key('Enter')
      const action=k=>loaded.game.readGame(F.ACTION,0,k)
      assert.equal(action(F.ACTION_TYPE),id)
      assert.equal(action(F.CHARGE_COST),kind>=F.MOD_GLINT?1:0)
      if(self){
        loaded.key('KeyS')
        assert.match(loaded.$('statusPanel').innerHTML,/Реверс/)
        loaded.key('Escape')
        loaded.key('Digit3')
        assert.equal(loaded.$('move').disabled,true)
        loaded.key('Escape')
      }
      if(id===F.CORE_LOCK){
        loaded.key('KeyS')
        assert.match(loaded.$('statusPanel').innerHTML,/Оглушение/)
        loaded.key('Escape')
      }
      if(loaded.read(F.OUTCOME))loaded.click('reportJournal')
      else loaded.key('KeyJ')
      const journal=loaded.$('battleLog').innerHTML
      assert.doesNotMatch(journal,/undefined|NaN/)
      if(self)assert.match(journal,/Реверс.*Ответ на промах/)
      if(id===F.TICK_PUSH)assert.match(journal,/Сдвиг на гекс .*без урона/)
      if(id===F.CORE_LOCK)assert.match(journal,/Оглушение · Бросок .* при 75%/)
      if(kind>=F.MOD_GLINT)assert.match(journal,/Расход заряда −1.*Прочность модуля −2/)
    }
  }
}
console.log('Packed UI: 21 module choices, keyboard, mouse, Esc, saved orders, gear, statuses and log at 612/1440 OK')
