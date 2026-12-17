import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
export const surfaceLeg30=runInNewContext(readFileSync(new URL('./story-play29.js',import.meta.url),'utf8')+';surfaceLeg30')
