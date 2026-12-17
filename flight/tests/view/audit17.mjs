import {loadPage,store} from './packed.mjs'
import {readFileSync as file} from 'node:fs'
import assert from 'node:assert/strict'
for(const size of [[612,672],[1440,900]]){
 store.clear()
 store.set('astera.stellar',file('build/audit17-full.bin').toString('base64'))
 const {F,read,game,$,click,paint,advance,key}=loadPage(...size)
 paint()
 assert.match($('lootRows').innerHTML,/На склад поступит 0/)
 assert.match($('reportNotice').textContent,/Нет места.*18/)
 click('backToMap')
 assert.equal(read(F.CAN_DEPART),1)
 assert.equal(read(F.CARGO_COUNT),1024)
 key('Digit1')
 advance(8)
 assert.equal(game.readGame(F.SHIP,0,F.UNDERWAY),1)
}
