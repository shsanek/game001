import assert from 'node:assert/strict'

// Called from tactical.mjs with the exact camera, shader and renderer used
// to validate the previous training scenarios.
export function checkMapFrames({game,F,read,tile,frame,save,trainingScene}){
  const orbit=save()
  for(const [w,h] of [[1440,900],[612,672]]){
    const battle=trainingScene(w,h)
    const camera=battle.camera
    for(const [site,id,name] of [[F.SURFACE,0,'surface'],[F.DECK,0,'ship']]){
      assert.equal(game.startEncounter(42,site,id),1)
      battle.update(false)
      camera.home(0,-.1)
      const first=frame(camera,-1,name+(w<700?'-small':''),'06-')
      assert.ok(!first.equals(frame(camera,58)))
      for(let i=0;i<read(F.TILES);i++){
        const x=game.projectHex(i,F.X,...camera.view)
        const y=game.projectHex(i,F.Y,...camera.view)
        assert.equal(battle.pick(x,y),i)
        if(tile(i,F.OCCUPANT)>=0)
          assert.equal(battle.pick(x,y-camera.zoom*.626),i)
      }
      if(w>700){
        camera.home(.3,-2.31)
        camera.rotate(.42)
        camera.scale(2.42)
        frame(camera,-1,name+'-detail','06-')
      }
    }
    assert.equal(battle.close(),1)
    assert.deepEqual(save(),orbit)
  }
  console.log('Map frames: 612 and 1440px, terrain, deck, picks, hover and camera OK')
}
