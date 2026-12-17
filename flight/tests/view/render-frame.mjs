import {readFileSync as file} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const script=file('dist/index.html','utf8').match(/<script>([\s\S]+?)<\/script>/)[1]
const binary=Buffer.from(script.match(/atob\('([A-Za-z0-9+/=]+)'\)/)[1],'base64')
// Avoid formatting a multi-megabyte diff if a concurrent build replaces one file.
assert.ok(binary.equals(file('dist/game.wasm')),'dist/index.html does not match dist/game.wasm')
export const word=n=>{const b=Buffer.alloc(4);b.writeUInt32LE(n);return b}
export const shaders=[
  script.match(/const screen=\x60([\s\S]+?)\x60/)[1],
  script.match(/const skyShader=\x60([\s\S]+?)\x60/)[1],
  ...script.match(/const main=program\(\s*\x60([\s\S]+?)\x60,\s*\x60([\s\S]+?)\x60\)/).slice(1)
].flatMap(s=>{
  const code=Buffer.from(s.replace(/precision highp float;|layout\(location=[01]\) /g,''))
  return [word(code.length),code]
})
export function renderFrame(game,count,w,h,name){
    const solid=game.opaqueCount()
    assert.ok(count%3===0&&count<319990&&solid%3===0&&solid>0&&solid<count)
    const vertices=Buffer.from(game.memory.buffer,game.mesh(),count*16)
    for(let i=0;i<vertices.length;i+=16){
      for(let j=0;j<12;j+=4)assert.ok(Number.isFinite(vertices.readFloatLE(i+j)))
      const depth=vertices.readFloatLE(i+8)
      assert.ok(depth>=0&&depth<=1)
    }
    if(process.platform==='darwin'){
      const blocks=[word(w),word(h),word(count),word(solid),...shaders,vertices,Buffer.from(game.memory.buffer,game.worldView(),192)]
      const result=spawnSync('./build/render',['snapshots/'+name+'.png'],
        {input:Buffer.concat(blocks),stdio:['pipe','inherit','inherit']})
      assert.equal(result.status,0)
    }
}
