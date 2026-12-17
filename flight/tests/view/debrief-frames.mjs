import assert from 'node:assert/strict'

// Draw genuine campaign commands from the same battle as the native
// debrief test. No test-only gear, poses, damage or simulation shortcuts.
export function checkDebriefFrames({game,F,read,tile,frame,save,camera}){
  assert.ok(game.startCrew(42,F.VOYAGE))
  for(let i=0;i<11;i++)assert.ok(game.act(F.PREPARE,i,F.BACKUP,0))
  assert.ok(game.restartEncounter(12,F.REEF,0))
  let hit=false
  while(!read(F.OUTCOME)){
    assert.ok(read(F.REVISION)<1024)
    const actor=read(F.ACTIVE)
    let cmd=read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,target=0,best=-1
    if(cmd===F.END_TURN)for(let i=read(F.BATTLE_LIMIT);i<read(F.UNITS);i++){
      const cell=game.readGame(F.UNIT,i,F.CELL)
      if(cell>=0&&game.previewAttack(actor,cell)&&game.actionInfo(F.PROBABILITY)>best){
        cmd=F.ATTACK
        best=game.actionInfo(F.PROBABILITY)
        target=cell
      }
    }
    assert.ok(game.act(cmd,actor,target,0))
    if(hit||game.readGame(F.ACTION,0,F.SEQUENCE)!==read(F.REVISION)||
       game.readGame(F.DAMAGE,0,F.INFLICTED_INJURY)<0)continue
    const cell=game.readGame(F.ACTION,0,F.TARGET)
    if(!tile(cell,F.VISIBLE))continue
    camera.resize(1440,900)
    camera.home(tile(cell,F.X),tile(cell,F.Z)-.7)
    camera.scale(3.1)
    camera.rotate(.38)
    frame(camera,-1,null,'09-',1)
    frame(camera,-1,'encounter','09-',1.26)
    hit=true
  }
  assert.ok(hit)
  assert.equal(read(F.OUTCOME),F.VICTORY)
  const report=save()
  camera.resize(612,672)
  camera.home(0,-.1)
  frame(camera,-1,'aftermath-small','09-',2.8)
  assert.deepEqual(save(),report)
  assert.ok(game.act(F.RETURN_CREW,0,0,0))
  assert.equal(read(F.CARGO_COUNT),31)
  console.log('Voyage frames: battle, final field, projection and cargo OK')
}
