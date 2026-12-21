// The tactical seed depends on the world clock at contact. Keep exact
// orders and cells by flying from a genuinely signed, earlier commission.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
const saves=JSON.parse(readFileSync(new URL('./patrol31-saves.json',import.meta.url)))
export function signedHunt31(game,F,seed){
  const data=gunzipSync(Buffer.from(saves[seed],'base64'))
  new Uint8Array(game.memory.buffer,game.savePtr(),game.saveCapacity()).set(data)
  assert.equal(game.restoreCampaign(data.length,F.GALAXY),data[4])
  assert.deepEqual(Buffer.from(new Uint8Array(game.memory.buffer,game.savePtr(),game.saveSize())),data)
  assert.equal(game.readGame(F.GAME,0,F.WORLD_SEED),seed)
  assert.equal(game.readGame(F.GAME,0,F.DOCKED),0)
  assert.equal(game.readGame(F.JOB,-1,F.JOB_KIND),F.JOB_HUNT)
}
