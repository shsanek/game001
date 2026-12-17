import assert from 'node:assert/strict'
// Preserve the exact rewards from the original three practice battles.
import {loadLegacy as loadPage,loadPage as loadGame,store} from './packed.mjs'

// Real XP from simulated full encounters. The 11th-level fixture in
// tests/core/perks.cpp is not available here or via any game command.
for(const size of [[612,672],[1440,900]]){
  store.clear()
  const {$,game,F,click,key,snapshot}=loadPage(...size)
  const buttons=[]
  const perk=id=>buttons[id].onclick()
  const who=4
  const pick=()=>$('crewLine').children[who].onclick()
  key('KeyC')
  click('crewTraining')
  click('crewPerkTab')
  const before=snapshot()
  assert.equal($('perkRows').children.length,7)
  const icons=new Set()
  let actives=0
  for(const [row,line] of $('perkRows').children.entries()){
    const branch=line.children[1]
    const ids=Array.from({length:F.PERK_COUNT},(_,i)=>i).filter(i=>game.perkInfo(who,i,F.PERK_ROW)===row+1)
    assert.equal(branch.children.length,ids.length)
    for(const [idx,id] of ids.entries()){
      const b=buttons[id]=branch.children[idx]
      assert.ok(!b.hidden&&!b.disabled)
      perk(id)
      assert.ok($('perkCaption').textContent.length>12)
      assert.ok($('perkConfirm').disabled)
      assert.ok(b.title.startsWith($('perkName').textContent+' · '))
      assert.ok(b.innerHTML.includes($('perkName').textContent))
      icons.add(b.innerHTML.match(/<path d="([^"]+)/)[1])
      const active=$('perkKind').textContent.startsWith('Активный')
      assert.equal(b.className.includes(' active'),active)
      assert.equal(b.tabIndex,0)
      assert.equal(b.getAttribute('aria-pressed'),'true')
      if(active)actives++
    }
  }
  assert.equal(icons.size,F.PERK_COUNT)
  assert.equal(actives,7)
  perk(F.PERK_REST)
  buttons[F.PERK_REST].onkeydown({code:'ArrowRight',preventDefault(){}})
  assert.equal($('perkName').textContent,'Зажигание')
  assert.deepEqual(snapshot(),before)
  click('crewAttributes')
  for(let i=0;i<3;i++)click('autoTraining')
  pick()
  click('crewPerkTab')
  perk(F.PERK_DREAD)
  assert.match($('perkConfirm').textContent,/ещё 6/)
  perk(F.PERK_IGNITION)
  assert.equal($('perkConfirm').disabled,false)
  click('perkConfirm')
  assert.equal(game.perkInfo(who,F.PERK_IGNITION,F.PERK_KNOWN),1)
  assert.ok($('perkConfirm').disabled)
  assert.match($('perkUnlock').textContent,/ряд III/)
  const chosen=$('memberName').textContent
  click('crewBack')
  assert.equal($('crewStats').hidden,false)
  assert.equal($('memberName').textContent,chosen)
  const next=loadPage(...size)
  next.key('KeyC')
  next.click('crewTraining')
  assert.ok(next.game.perkInfo(who,F.PERK_IGNITION,F.PERK_KNOWN))
  click('crewAttributes')
  for(let i=0;game.readGame(F.PERSON,who,F.RANK)<3;i++){
    assert.ok(i<20)
    $('crewLine').children[0].onclick()
    click('autoTraining')
  }
  pick()
  click('crewPerkTab')
  perk(F.PERK_SURGE)
  click('perkConfirm')
  assert.equal($('perkGift').hidden,false)
  $('perkGift').children[0].onclick()
  key('Escape')
  assert.equal($('crewPerks').hidden,false)
  assert.equal($('perkGift').hidden,true)
  click('perkConfirm')
  click('perkCancel')
  assert.equal($('perkGift').hidden,true)
  const hp=game.readGame(F.PERSON,who,F.MAX_HP)
  click('perkConfirm')
  for(let i=0;i<3;i++)$('perkGift').children[i].onclick()
  assert.ok($('perkGift').children[4].disabled)
  click('perkConfirm')
  assert.equal(game.perkInfo(who,F.PERK_SURGE,F.PERK_MASK),7)
  assert.equal(game.readGame(F.PERSON,who,F.MAX_HP),hp+4)
  click('crewLaunch')
  assert.equal(game.readGame(F.UNIT,who,F.MAX_HP),hp+4)
  game.act(F.SELECT_UNIT,who,0,0)
  key('KeyI')
  assert.equal($('kitPerks').children.length,1)
  assert.match($('kitPerks').children[0].textContent,/Зажигание/)
}
console.log('Perk UI: 7 rows, 36 descriptions, 7 active, keyboard and dossier return, 2 upgrades, browser storage and tactical powers OK')

// Default map has different exercise positions and therefore XP from the
// small legacy map. Verify the actual onboarding path in both screen sizes.
for(const size of [[612,672],[1440,900]]){
  store.clear()
  const {$,F,game,key,click}=loadGame(...size)
  key('KeyC')
  click('crewTraining')
  click('crewAttributes')
  for(let i=0;i<3;i++){
    assert.ok(!$('crewService').hidden&&!$('autoTraining').disabled)
    click('autoTraining')
  }
  $('crewLine').children[1].onclick()
  click('crewPerkTab')
  assert.equal($('memberName').textContent,'Ида')
  assert.equal($('perkOwner').textContent,'Ида')
  assert.match($('perkBalance').textContent,/1/)
  $('perkRows').children[0].children[1].children.at(-1).onclick()
  assert.equal($('perkName').textContent,'Пульсар')
  assert.equal($('perkConfirm').disabled,false)
  click('perkConfirm')
  assert.equal(game.perkInfo(1,F.PERK_REBIRTH,F.PERK_KNOWN),1)
  assert.match($('perkUnlock').textContent,/ряд III/)
  key('Escape')
  assert.equal($('memberName').textContent,'Ида')
  assert.equal($('crewStats').hidden,false)
}
console.log('Default roster: Ida upgrades after three battles and returns to dossier')
