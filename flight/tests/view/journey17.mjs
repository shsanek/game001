import {loadPage,store} from './packed.mjs'
import {hireElements} from './hire-helpers.mjs'
import assert from 'node:assert/strict'

// Replay a new campaign from the packaged page. Once continuously, once
// after closing and reopening the page at every checkpoint. No save edits.
const nodes=root=>[root,...root.children.flatMap(nodes)]
const auto='astera.stellar',manual=auto+'.manual'
function campaign(size,reload){
  store.clear()
  const fresh=()=>loadPage(...size,true,'',true,()=>42)
  let page=fresh()
  const {F}=page
  const $=id=>page.$(id),read=k=>page.read(k),key=code=>page.key(code)
  const click=id=>{assert.ok(!$(id).disabled,'Disabled '+id);page.click(id)}
  const get=(type,i,k)=>page.game.readGame(type,i,k)
  const fleet=(i,k)=>get(F.FLEET,i,k)
  const study=(i,k)=>get(F.STUDIES,i,k)
  const states=[]
  function checkpoint(label,version=43){
    const data=page.snapshot()
    assert.equal(data[4],version,label+' version')
    if(version===44){
      assert.equal(read(F.DISTRICT_LAYOUT),19)
      assert.deepEqual([read(F.COLUMNS),read(F.ROWS)],[39,29])
    }
    assert.ok(store.get(auto)===data.toString('base64'),label+' auto')
    states.push(data)
    if(reload){
      page=fresh()
      assert.ok(data.equals(page.snapshot()),label+' title')
      click('titleContinue')
      assert.ok(data.equals(page.snapshot()),label+' continue')
    }
  }
  function fly(until){
    for(let i=0;i<320&&!until();++i)page.advance(1)
    assert.ok(until(),'Flight stalled at tick '+read(F.WORLD_TICKS))
  }
  function trade(sell=false){
    const find=(cl,i=0)=>nodes($('portContent')).filter(el=>el.className===cl)[i]
    const filter=find('stockFilter',sell?1:0)
    filter.value='trade';filter.onchange()
    if(!find('shopInfo'))find('inspectStock').onclick()
    const [button]=find('shopActions').children
    assert.ok(button&&!button.disabled)
    button.onclick()
  }
  click('titleNew');click('originFounders');click('startWorld')
  assert.equal(read(F.CREDITS),800)
  click('shipOpen');click('shipCrewTab');click('crewStudyTab')
  for(let i=0;i<3;i++){
    $('crewLine').children[i].onclick()
    $('studyPrograms').children[i].onclick()
    click('studyApply')
    assert.equal(study(i,F.FLIGHT_ACTIVE),i)
  }
  click('crewBack');click('shipBack')
  checkpoint('courses',41)
  click('firstPort');fly(()=>read(F.DOCKED)===0)
  assert.equal(read(F.CREDITS),755)
  for(let i=0;i<3;++i)assert.equal(study(i,F.FLIGHT_USES),1+i*2)
  checkpoint('arrival',41)
  click('dock');click('portHire')
  hireElements($).inspect.onclick()
  hireElements($).hire.onclick()
  assert.equal(read(F.ROSTER_COUNT),4)
  assert.equal(read(F.CREDITS),360)
  assert.deepEqual([0,1,2,3].map(i=>page.game.personItem(i,F.MODULE,F.KIND)),
    [F.MOD_GUARD,F.MOD_PIKE,F.MOD_GLINT,F.MOD_PIKE])
  // Place the recruit next to the guard before the first surface encounter.
  click('portBack');click('portCrew');click('crewMove')
  const recruit=read(F.ROSTER_COUNT)-1
  const seat=get(F.PERSON,0,F.LANDING_SLOT)+1
  $('crewLine').children[recruit].onclick()
  assert.equal($('crewHoles').children[seat].hidden,false)
  $('crewHoles').children[seat].onclick()
  assert.equal(get(F.PERSON,recruit,F.LANDING_SLOT),seat)
  click('crewDone');click('crewBack')
  click('portMarket');trade()
  assert.equal(read(F.TRADE_LOAD),1)
  assert.equal(read(F.CREDITS),56)
  click('portBack');click('leavePort');click('descend')
  checkpoint('cargo')
  // Chart pointer projection is covered by the ground tests.
  assert.ok(page.game.act(F.PURSUE,1,0,0))
  key('Space');fly(()=>$('boardingNotice').open)
  assert.equal(fleet(-1,F.FLEET_PENDING),1)
  checkpoint('encounter')
  click('boardingMenu');click('titleSlots');click('slotSave')
  const saved=store.get(manual)
  assert.ok(saved===page.snapshot().toString('base64'))
  click('slotBack');click('titleContinue')
  click('boardingStart');page.autoplay()
  key('KeyW')
  checkpoint('defer',44)
  if(reload){
    // Load the earlier manual slot and replay the same first order.
    page=fresh()
    click('titleSlots');click('slotLoad');click('slotLoad')
    assert.ok(page.snapshot().toString('base64')===saved)
    click('boardingStart');page.autoplay();key('KeyW')
    assert.ok(page.snapshot().equals(states.at(-1)))
  }
  // Let the first pair finish their turns before the pack closes in.
  for(let n=0;n<2;n++){click('endTurn');page.autoplay()}
  click('voyageAuto');click('confirmRetreat')
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.match($('participants').innerHTML,/подготовку \+[1-9]/)
  const medicine=read(F.MEDICINE)+read(F.SAMPLE_YIELD)
  assert.equal(read(F.SAMPLE_YIELD),2)
  assert.equal(get(F.PERSON,recruit,F.FATE),F.SAFE)
  assert.equal(get(F.PERSON,recruit,F.BATTLE_FINISHES),1)
  checkpoint('report',44)
  click('backToMap')
  assert.equal(read(F.MEDICINE),medicine)
  assert.equal(fleet(1,F.FLEET_RESULT),F.VICTORY)
  assert.equal(study(1,F.FLIGHT_USES),2)
  assert.equal(page.game.act(F.RETURN_CREW),0)
  checkpoint('settled')
  key('Digit2');fly(()=>read(F.DOCKED)===1)
  checkpoint('town')
  click('dock');click('portCargo');trade(true)
  assert.equal(read(F.TRADE_LOAD),0)
  assert.equal(read(F.TRADE_SALES),331)
  click('portBack');click('leavePort')
  checkpoint('sale')
  assert.ok(page.game.act(F.PURSUE,0,0,0))
  key('Space');fly(()=>$('boardingNotice').open)
  assert.equal(fleet(-1,F.FLEET_PENDING),0)
  checkpoint('second encounter')
  click('boardingStart');page.autoplay()
  click('voyageAuto');click('confirmRetreat')
  assert.equal(read(F.OUTCOME),F.VICTORY)
  assert.equal(read(F.SAMPLE_YIELD),1)
  checkpoint('second report',44)
  click('backToMap')
  assert.equal(fleet(0,F.FLEET_RESULT),F.VICTORY)
  assert.equal(read(F.ROSTER_COUNT),4)
  assert.deepEqual([0,1,2,3].map(i=>get(F.PERSON,i,F.PERSON_ID)),[0,1,2,3])
  assert.deepEqual([0,1,2,3].map(i=>get(F.PERSON,i,F.HP)),[61,54,47,44])
  assert.equal(get(F.PERSON,recruit,F.LANDING_SLOT),seat)
  assert.equal(read(F.CREDITS),387)
  assert.equal(read(F.MEDICINE),medicine+1)
  assert.equal(study(1,F.FLIGHT_USES),1)
  checkpoint('return')
  assert.equal(store.get(manual),saved)
  return states
}
for(const size of [[612,672],[1440,900]]){
  const live=campaign(size,false),resumed=campaign(size,true)
  assert.equal(resumed.length,live.length)
  live.forEach((state,i)=>assert.ok(state.equals(resumed[i]),'different snapshot '+i))
  console.log('Journey 17',size.join('x'),live.length,'matched snapshots, training, hire, two battles, slots, reports and sale')
}
