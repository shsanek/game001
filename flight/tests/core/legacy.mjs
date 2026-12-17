// Fixed v6 checkpoints from the previous Wasm build, where pirates passed
// automatically. approach-<seed> follows the 44,47 route and two returns to
// crew 0. For the other series crew 0 then steps to 35 and attempts 36
// (contact) or 47 (reaction) seven times, advancing rounds as needed.
// Migrate each checkpoint before repeating the action in the live core.
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
const fixtures=JSON.parse(gunzipSync(readFileSync('tests/core/v6.json.gz')))
for(const [name,data] of Object.entries(fixtures))
  writeFileSync('build/'+name+'.v6',Buffer.from(data,'base64'))
