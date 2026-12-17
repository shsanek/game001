import assert from 'node:assert/strict'

// Buy each module and continue through the first available ground encounter.
// These public commands also prepare the packed page UI tests independently
// of the C++ trace, so test-view.sh can run by itself.
export function moduleBattle(g,F,kind){
  const read=k=>g.readGame(F.GAME,0,k),unit=(i,k)=>g.readGame(F.UNIT,i,k)
  const cmd=(...args)=>assert.ok(g.act(...args),'battle setup '+args.join(' '))
  const seed=[1,4,4,7,10,1,1,1,1,82][kind-F.MOD_TICK]
  const actor=kind<F.MOD_WHIP?0:kind===F.MOD_WHIP||kind===F.MOD_NOVA?2:1
  g.start(seed,F.GALAXY)
  cmd(F.SELECT,0);cmd(F.ADVANCE,250);cmd(F.PORT,1)
  if(kind===F.MOD_WHIP||kind===F.MOD_NOVA){
    cmd(F.JOB_ORDER,F.JOB_ACCEPT,1);cmd(F.PORT)
    const job=k=>g.readGame(F.JOB,-1,k)
    cmd(F.COURSE,Math.round(job(F.JOB_X)*1000),Math.round(job(F.JOB_Z)*1000))
    cmd(F.ADVANCE,3600);cmd(F.PAUSE_FLIGHT);cmd(F.ADVANCE,3600);cmd(F.INTERCEPT)
    assert.ok(g.voyageAuto()&&read(F.OUTCOME)===F.VICTORY)
    cmd(F.RETURN_CREW);cmd(F.SELECT,0);cmd(F.PAUSE_FLIGHT);cmd(F.ADVANCE,600);cmd(F.PORT,1)
    cmd(F.JOB_ORDER,F.JOB_CLAIM,1);cmd(F.JOB_ORDER,F.JOB_ACCEPT,3)
  }
  const mask=g.readGame(F.CATALOG,kind,F.ACTION_MASK)
  cmd(F.BUY_CARGO,kind+F.SUPPLY_COUNT)
  cmd(F.FIT_CARGO,actor,F.MODULE,g.readGame(F.CARGO,read(F.CARGO_COUNT)-1,F.SERIAL))
  cmd(F.PORT);cmd(F.DESCEND);cmd(F.PURSUE,0);cmd(F.PAUSE_FLIGHT);cmd(F.ADVANCE,3600);cmd(F.INTERCEPT)
  const ids=Array.from({length:F.ACTION_COUNT},(_,id)=>id).filter(id=>Math.floor(mask/2**id)%2)
  for(let n=0;n<100&&!read(F.OUTCOME);n++){
    const cell=unit(read(F.BATTLE_LIMIT),F.CELL),from=unit(actor,F.CELL)
    if(read(F.ACTIVE)===actor&&!read(F.AUTOMATIC)&&cell>=0&&g.previewAttack(actor,cell)&&
       ids.every(id=>g.previewSkill(actor,id===F.WHIP_RETURN?from:cell,id)))
      return {actor,cell,from,ids}
    cmd(read(F.AUTOMATIC)?F.AUTO_STEP:F.END_TURN,read(F.ACTIVE))
  }
  assert.fail('No target for '+kind)
}
