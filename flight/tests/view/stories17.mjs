import {loadPage,store} from './packed.mjs'
import {runInNewContext} from 'node:vm'
import {readFileSync as file} from 'node:fs'
const play=runInNewContext(file('tests/view/story-play29.js','utf8')+';storyPlay29')
import assert from 'node:assert/strict'

// Actual packed handlers, journal and storage. All routes, including the
// survey, pursuit and return from the surface, use the gold waypoint.
const nodes=root=>[root,...root.children.flatMap(nodes)]
for(const size of [[612,672],[1440,900]]){
  for(const [id,choice] of [[0,0],[0,1],[1,0],[1,1],[2,0],[2,1],[3,0],[3,1],[3,2]]){
    store.clear()
    const {F,game,$,click,key,advance,read,snapshot,paint}=loadPage(...size,true,'',true)
    const story=(key,i=id)=>game.readGame(F.STORY,i,key)
    const ship=k=>game.readGame(F.SHIP,0,k)
    const rows=name=>nodes($('portJobs')).filter(e=>e.className===name)
    const press=(name,i=0)=>{
      const element=rows(name)[i]
      assert.ok(element&&!element.disabled,'missing '+name+' in '+[id,choice,story(F.STORY_PHASE)])
      element.onclick();paint()
    }
    const resume=()=>{
      const page=loadPage(...size,true)
      assert.ok(page.snapshot().equals(snapshot()))
      assert.equal(page.game.readGame(F.STORY,id,F.STORY_PHASE),story(F.STORY_PHASE))
    }
    function fly(){
      for(let i=0;i<600;i++){
        advance(1)
        if($('boardingNotice').open){
          if(read(F.GROUND_PLANET)>=0)click('boardingAvoid')
          else{
            click('boardingStart')
            if(!$('skipLanding').hidden)click('skipLanding')
            click('voyageAuto');click('confirmRetreat')
            assert.equal(read(F.OUTCOME),F.VICTORY)
            click('backToMap')
          }
          continue
        }
        if(!ship(F.UNDERWAY)&&read(F.DESTINATION)<0){
          if(id!==F.STORY_CONVOY||story(F.STORY_PHASE)!==F.STORY_RIGHT)return
          // The patrol can be away from its base after the first hunt.
          if(game.readGame(F.FLEET,story(F.STORY_GOAL)&255,F.FLEET_VISIBLE))click('jobRoute')
          else if(ship(F.PAUSED))key('Space')
          continue
        }
        if(ship(F.PAUSED)){
          if($('jobDestination').textContent?.includes('Догнать'))click('jobRoute')
          else key('Space')
        }
      }
      assert.fail('course stalled')
    }
    function toGoal(){
      press('jobMain')
      for(let i=0;i<16&&!read(F.PORT_OPEN);i++){
        fly()
        assert.ok(!$('jobRoute').hidden)
        click('jobRoute')
      }
      assert.equal(read(F.PORT_OPEN),1,[id,choice,story(F.STORY_PHASE),story(F.STORY_GOAL),read(F.DOCKED),read(F.WORLD_DAY),read(F.CREDITS),$('jobDestination').textContent].join(' . '))
      assert.equal(story(F.STORY_HERE),1)
    }
    click('titleNew');click(id===1?'originFounders':'originSettlers');click('startWorld')
    click('flightRate');click('flightRate')
    click('firstPort');fly();click('dock');click('portOrders')
    const offers=()=>rows('jobChoice').filter(e=>e.getAttribute('data-story')!==undefined)
    assert.equal(rows('jobList').length,1)
    assert.equal(rows('jobList')[0].children.length,7)
    assert.equal(rows('jobSpecial').length,0)
    const extras=rows('jobChoice').filter(e=>[F.JOB_SHIFT,F.JOB_SALVAGE].includes(e.getAttribute('data-job')))
    assert.equal(extras.length,2)
    assert.ok(extras.some(e=>e.innerHTML.includes('Вывести рабочих из цеха')))
    assert.ok(extras.some(e=>e.innerHTML.includes('Снять детали с сухогруза')))
    assert.equal(offers().length,0)
    click('portBack')
    const source=play(game,F,id),earned=read(F.REWARDS)
    paint();click('portOrders')
    assert.equal(offers().length,1)
    assert.equal(story(F.STORY_SOURCE),source)
    assert.equal(story(F.STORY_DAY),read(F.WORLD_DAY))
    const title=['Ушли без огней','Соль для спящих','Лишний голос','Смена под землёй'][id]
    const before=snapshot()
    press('jobChoice',rows('jobChoice').findIndex(e=>e.getAttribute('data-story')===id))
    assert.ok(rows('jobPlace')[0].innerHTML.includes(title))
    assert.match(rows('jobHelp')[0].innerHTML,id===F.STORY_ECHO?/терминал три раунда/:/зависит от выбора/)
    if(id===1)assert.match(rows('jobHelp')[0].innerHTML,/Криосоль стоит 435 кр.*45 кр. на жалованье/)
    assert.deepEqual(snapshot(),before)
    press('jobMain')
    assert.equal(story(F.STORY_ACTIVE),id)
    assert.equal(snapshot()[4],id===3?56:61)
    resume()
    press('jobCancel');click('portBack')
    assert.equal(story(F.STORY_ACTIVE),id)
    toGoal()
    if(id===1){
      press('jobMain')
      assert.equal(read(F.TRADE_LOAD),1)
    }
    if(id===F.STORY_ECHO){
      assert.equal(story(F.STORY_STAGE),F.STORY_STAGE_ECHO)
      assert.equal(rows('storyOption').length,0)
      press('jobMain')
      assert.equal(read(F.SCENARIO),F.TACTICAL)
      if(!$('skipLanding').hidden)click('skipLanding')
      click('voyageAuto');click('confirmRetreat')
      assert.equal(read(F.OUTCOME),F.VICTORY)
      click('backToMap');paint();click('jobRoute')
      assert.equal(story(F.STORY_RESULT),3)
    }
    assert.equal(rows('storyOption').length,2)
    assert.match(rows('storyOption')[0].innerHTML,/Известность.*Отношения/)
    press('storyOption',choice===1?1:0)
    resume()
    toGoal()
    if(!id&&!choice){
      press('jobMain');toGoal()
    }
    if(id===3&&choice!==1){
      const tape=rows('jobReceipt')[0].innerHTML.split(' · ').slice(1).reverse().join(' · ')
      const answer=rows('storyOption').findIndex(e=>e.innerHTML===tape)
      assert.ok(answer>=0)
      press('storyOption',(answer+choice)%3)
    }else press('jobMain')
    assert.equal(story(F.STORY_PHASE),[F.STORY_END_A,F.STORY_END_B,F.STORY_WRONG][choice])
    assert.equal(story(F.STORY_ACTIVE),-1)
    assert.equal(read(F.REWARDS),earned+story(F.STORY_PAY))
    assert.equal(read(F.TRADE_LOAD),0)
    if(id===1)assert.equal(read(F.TRADE_SALES),story(F.STORY_RESALE))
    resume()
    press('jobMain')
    assert.equal(offers().length,0)
    assert.ok(!offers().some(e=>e.getAttribute('data-story')===id))
    click('portBack')
    assert.ok(nodes($('portType')).some(e=>e.className==='storyNews'))
    click('leavePort');paint()
    key('KeyJ')
    assert.ok($('records').innerHTML.includes(title))
    assert.match($('records').innerHTML,/Журнал заказов/)
    assert.ok($('jobRoute').hidden)
  }
}
console.log('Story17 UI: all 9 endings, paid receipts, quest navigation, port effects, journal and reload at both widths')
