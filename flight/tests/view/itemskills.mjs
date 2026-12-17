import {loadPage,store} from './packed.mjs'
import {moduleBattle} from '../itemskills.mjs'
import assert from 'node:assert/strict'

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
