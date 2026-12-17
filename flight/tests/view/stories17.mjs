import {loadPage,store} from './packed.mjs'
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
        if(!ship(F.UNDERWAY)&&read(F.DESTINATION)<0)return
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
      assert.equal(read(F.PORT_OPEN),1)
      assert.equal(story(F.STORY_HERE),1)
    }
    click('titleNew');click(id===1?'originFounders':'originSettlers');click('startWorld')
    click('flightRate');click('flightRate')
    click('firstPort');fly();click('dock');click('portOrders')
    assert.equal(rows('jobChoice').length,7)
    assert.equal(rows('jobList')[0].children.length,5)
    assert.equal(rows('jobSpecial').length,1)
    const extras=nodes(rows('jobSpecial')[0]).filter(e=>e.className==='jobChoice')
    assert.equal(extras.length,2)
    assert.match(extras[0].innerHTML,/Последняя смена/)
    assert.match(extras[1].innerHTML,/Право на лом/)
    assert.equal(rows('storyCard').length,F.STORY_COUNT)
    const title=rows('storyCard')[id].innerHTML.split('<span>')[1].split('<small>')[0]
    const before=snapshot()
    press('storyCard',id)
    assert.match(rows('jobHelp')[0].innerHTML,/зависит от выбора/)
    if(id===1)assert.match(rows('jobHelp')[0].innerHTML,/Криосоль стоит 435 кр.*45 кр. на жалованье/)
    assert.deepEqual(snapshot(),before)
    press('jobMain')
    assert.equal(story(F.STORY_ACTIVE),id)
    assert.equal(snapshot()[4],41)
    resume()
    press('storyAbandon');click('portBack')
    assert.equal(story(F.STORY_ACTIVE),id)
    toGoal()
    if(id===1){
      press('jobMain')
      assert.equal(read(F.TRADE_LOAD),1)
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
    assert.equal(read(F.REWARDS),story(F.STORY_PAY))
    assert.equal(read(F.TRADE_LOAD),0)
    if(id===1)assert.equal(read(F.TRADE_SALES),story(F.STORY_RESALE))
    resume()
    press('jobMain')
    assert.equal(rows('storyCard').length,F.STORY_COUNT-1)
    assert.ok(!rows('storyCard').some(e=>e.innerHTML.includes(title)))
    click('portBack')
    assert.ok(nodes($('portType')).some(e=>e.className==='storyNews'))
    click('leavePort');paint()
    key('KeyJ')
    assert.ok($('records').innerHTML.includes(title))
    assert.match($('records').innerHTML,/Завершённые истории/)
    assert.ok($('jobRoute').hidden)
  }
}
console.log('Story17 UI: all 9 endings, paid receipts, quest navigation, port effects, journal and reload at both widths')
