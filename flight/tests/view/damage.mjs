import assert from 'node:assert/strict'

import {readFileSync as file} from 'node:fs'
import {gunzipSync} from 'node:zlib'

// Replay each pre-AI contact from the previous release, then exercise the
// live enemy turns without fixtures. Both use the normal draw path.
export function checkDamageScene({game,F,read,unit,tile,$,trainingScene,save,frame}){
  const before=save()
  const scene=trainingScene(1160,780)
  const {camera}=scene
  const saved=JSON.parse(gunzipSync(file('tests/core/v6.json.gz')))
  function focus(){
    camera.home((tile(35,F.X)+tile(36,F.X))/2,tile(36,F.Z)-.33)
    camera.scale(4.5)
    camera.rotate(.42)
  }
  for(let i=1;i<=7;i++){
    const bytes=Buffer.from(saved['contact-'+(i-1)],'base64')
    new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(bytes)
    assert.equal(game.restore(bytes.length),1)
    scene.update(false)
    if(read(F.SELECTED)!==36)scene.select(36)
    assert.ok(scene.select(36))
    assert.equal(game.readGame(F.ACTION,0,F.EVENT),F.ATTACKED)
    if(i===5||i===7){
      focus()
      const a=frame(camera,-1,undefined,undefined,1.35,.17)
      const name=i===5?'damage':'out'
      const b=frame(camera,-1,name,'04-',1.74,.56)
      const c=frame(camera,-1,undefined,'04-',2.6)
      assert.ok(a.length>c.length && b.length>c.length)
      assert.equal(game.readGame(F.DAMAGE,0,F.HP_LOST),i===5?8:20)
      assert.equal(unit(15,F.HP),i===5?37:0)
      assert.equal(tile(36,F.OCCUPANT),i===5?15:-1)
      assert.equal($('pirateTotal').textContent,i===5?6:5)
      scene.showJournal(true)
      assert.match($('battleLog').innerHTML,/Шлем ×1,5/)
      assert.match($('battleLog').innerHTML,/Броня 65 → 32/)
      assert.match($('battleLog').innerHTML,/Здоровье 45 → 37/)
      if(i===7)assert.match($('battleLog').innerHTML,/Выбыл/)
      scene.showJournal(false)
    }
  }
  assert.equal(scene.close(),1)
  assert.deepEqual(save(),before)
  const live=trainingScene(1160,780)
  game.start(72,F.TACTICAL)
  assert.equal(read(F.SEED),72)
  live.update(false)
  for(let turn=1;turn<=72;turn++){
    assert.ok(live.advance(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN))
    if(turn===51){
      assert.equal(game.readGame(F.ACTION,0,F.VICTIM),0)
      assert.equal(unit(0,F.HP),27)
      assert.equal(unit(0,F.HEAD_ARMOR),78)
      live.camera.home(-4,1.2)
      live.camera.scale(1.7)
      frame(live.camera)
      frame(live.camera,-1,'impact','05-',1.93,.75)
    }
  }
  assert.equal(unit(10,F.CELL),-1)
  assert.equal(unit(10,F.HP),0)
  assert.equal($('crewTotal').textContent,11)
  assert.equal(live.close(),1)
  assert.deepEqual(save(),before)
  console.log('Damage scene: migrated saves, live attacks, critical feedback, cleared hex and voyage restore OK')
}
