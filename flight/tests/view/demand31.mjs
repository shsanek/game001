import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const records=JSON.parse(readFileSync(new URL('./demand31-saves.json',import.meta.url)))
// Only tests pinned to old decks use archived orders. Verify the campaign
// context and credit change before playing the mission on today's Wasm.
export function signedJob31(g,F,kind,origin=F.START_FOUNDERS,equip=false){
  const read=k=>g.readGame(F.GAME,0,k),job=k=>g.readGame(F.JOB,-1,k)
  const keys=[F.WORLD_SEED,F.WORLD_TICKS,F.SYSTEM_ID,F.DOCKED,F.ROSTER_COUNT,F.PROVISIONS]
  const before=keys.map(read),balance=read(F.CREDITS)
  const data=Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize()))
  const checksum=data.readUInt32LE(data.length-4)+'-'+kind
  const key=records[checksum]?checksum:[before[0],kind,origin,+equip].join('-')
  assert.ok(records[key],'No archive for '+key)
  const raw=gunzipSync(Buffer.from(records[key],'base64'))
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(raw)
  assert.equal(g.restoreCampaign(raw.length,F.GALAXY),raw[4])
  assert.deepEqual(Buffer.from(new Uint8Array(g.memory.buffer,g.savePtr(),g.saveSize())),raw)
  assert.deepEqual(keys.map(read),before)
  assert.equal(job(F.JOB_KIND),kind)
  assert.equal(read(F.CREDITS),balance+job(F.JOB_ADVANCE))
  assert.equal(g.act(F.PORT,1),1)
  const id=job(F.JOB_ID)
  assert.equal(g.act(F.JOB_ORDER,F.JOB_ACCEPT,id),0)
  return id
}
// Find fresh starts instead of reducing the number of real sorties tested.
export function starts31(g,F,kind,dock,count){
  return (function*(){
    let done=0
    for(let seed=0;seed<200*count&&done<count;seed++){
      if(dock(seed)===false||g.readGame(F.JOB,kind,F.JOB_ID)<1)continue
      yield done++
    }
    assert.equal(done,count)
  })()
}
