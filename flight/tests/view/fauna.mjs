import {loadPage,store} from './packed.mjs'
import {hireCandidate} from './hire-helpers.mjs'
import assert from 'node:assert/strict'

// Pack selection on the chart is exercised in ground.mjs. Here the actual
// WebAssembly issues PURSUE before we drive the encounter and battle UI.
for(const size of [[612,672],[1440,900]]){
  const kinds=[
    ['Искролап','Рывок','Шкура'],
    ['Иглоцвет','Залп игл','Стебель'],
    ['Панцирник','Натиск','Панцирь']
  ]
  // Shellback encounters on the new fields include the changed outcome
  // on world 3, a defeat on 79 and a victory with a new hire on 42.
  for(const [id,reinforce,seed,won] of [
    [0,false,42,true],[1,false,42,true],[2,false,3,true],[2,false,79,false],[2,true,42,true]
  ]){
    const [name,skill,protection]=kinds[id]
    store.clear()
    const {game,F,$,read,key,advance,click,autoplay,paint}=loadPage(...size,true,'',false,()=>seed)
    const group=(i,k)=>game.readGame(F.FLEET,i,k)
    const unit=(i,k)=>game.readGame(F.UNIT,i,k)
    key('Digit1')
    advance(60)
    if(reinforce){
      click('dock');click('portHire');hireCandidate($,0);click('portBack');click('leavePort')
      assert.equal(read(F.ROSTER_COUNT),4)
    }
    click('descend')
    assert.equal(read(F.GROUND_PLANET),0)
    assert.equal(game.act(F.PURSUE,id,0,0),1)
    key('Space')
    advance(160)
    assert.equal(group(-1,F.FLEET_PENDING),id)
    assert.ok($('boardingNotice').open)
    assert.ok($('boardingOrigin').textContent.includes(name))
    assert.equal($('boardingAvoid').hidden,false)
    const time=read(F.WORLD_TICKS)
    click('boardingStart')
    assert.equal(read(F.SITE),F.SURFACE)
    assert.equal(unit(12,F.SPECIES),group(id,F.FLEET_SPECIES))
    click('skipLanding')
    autoplay()
    for(let i=0;i<12 && unit(12,F.CELL)<0 && unit(13,F.CELL)<0;i++){
      key('Space')
      autoplay()
    }
    key('KeyN')
    paint()
    assert.ok($('details').innerHTML.includes(name))
    assert.ok($('details').innerHTML.includes(protection))
    assert.doesNotMatch($('details').innerHTML,/Пират|Шлем|Корпус/)
    key('KeyS')
    paint()
    const enemy=$('statusPanel').innerHTML.split('<section>').at(-1)
    assert.ok(enemy.includes(name) && enemy.includes(skill))
    assert.doesNotMatch(enemy,/Пират|Заряд|Шлем|Корпус|undefined/)
    key('Escape')
    click('voyageAuto')
    click('confirmRetreat')
    const outcome=won?F.VICTORY:F.DEFEAT
    assert.equal(read(F.OUTCOME),outcome)
    assert.equal(read(F.SAMPLE_YIELD),won?(id===0?1:2):0)
    assert.match($('outcomeSummary').textContent,won?/Стая .*Медикаменты/:/Весь отряд выбыл/)
    assert.doesNotMatch($('lootRows').innerHTML,/трофе|Пират|NaN|undefined/i)
    assert.equal($('lootRows').innerHTML.includes('собранных образцов'),won)
    click('reportJournal')
    // Losing the last observer hides the attacker in the journal.
    assert.ok($('battleLog').innerHTML.includes(won?name:'Вне обзора'))
    assert.doesNotMatch($('battleLog').innerHTML,/Пират|NaN|undefined/)
    if(id===1)assert.match($('battleLog').innerHTML,/Залп игл.*Запас игл/)
    click('results')
    const medicine=read(F.MEDICINE)+read(F.SAMPLE_YIELD)
    click('backToMap')
    assert.equal(read(F.GROUND_PLANET),0)
    assert.equal(read(F.WORLD_TICKS),time)
    assert.equal(read(F.MEDICINE),medicine)
    assert.equal(group(id,F.FLEET_VISIBLE),won?0:1)
    const resume=loadPage(...size,true,'',false,()=>seed)
    assert.equal(resume.read(F.MEDICINE),medicine)
    assert.equal(resume.game.readGame(F.FLEET,id,F.FLEET_RESULT),outcome)
  }
}
console.log('Wildlife UI: three species, statuses, natural actions, defeat, field samples and return at both sizes OK')
