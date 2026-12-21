// Expose the ABI as JS literals so the standalone bundle has no dependencies.
import { readFileSync, writeFileSync } from 'node:fs';
const header = ['api.h','itemskills_api.h','perks_api.h','intercept_api.h','jobs_api.h','workshop_api.h','studies_api.h','hull_api.h','ward_api.h','ground_api.h','fauna_api.h','naval_api.h','ship_power_api.h','factions_api.h','reputation_api.h'].map(name=>readFileSync(new URL(name,import.meta.url), 'utf8')).join('\n').replace(/\/\/[^\n]*/g,'');
const constants = {};
for (const [, list] of header.matchAll(/enum\s+\w+\s*\{([^}]+)\}/g)) {
  list.split(',').map(s=>s.trim()).filter(Boolean).forEach((key,i)=>{
    if(!/^\w+$/.test(key) || key in constants) throw Error(key);
    constants[key]=i;
  });
}
writeFileSync(process.argv[2] ?? new URL('../dist/abi.js', import.meta.url), 'const F=Object.freeze('+JSON.stringify(constants)+');\n');
