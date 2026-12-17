import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
const F=runInNewContext(readFileSync('build/test-abi.js','utf8')+';F')
const create=path=>new WebAssembly.Instance(new WebAssembly.Module(readFileSync(path))).exports
const g=create(process.argv[2])
const save=x=>Buffer.from(new Uint8Array(x.memory.buffer,x.savePtr(),x.saveSize()))
const read=(x,k)=>x.readGame(F.GAME,0,k)
const call=(x,cmd,a=0,b=0)=>assert.equal(x.act(cmd,a,b,0),1,'command '+[cmd,a,b])
const replay=readFileSync('build/hire.txt','utf8').trim().split('\n')
function restore(data){
  g.start(73,F.ORBIT)
  new Uint8Array(g.memory.buffer,g.savePtr(),g.saveCapacity()).set(data)
  assert.equal(g.restore(data.length),1)
  assert.deepEqual(save(g),data)
}
for(const [index,line] of replay.entries()){
  const [cmd,a,b,ok,sum]=line.split(' ').map(Number)
  assert.equal(cmd===-2?g.startCampaign(a,b):g.act(cmd,a,b,0),ok,'command '+index)
  const data=save(g),dock=read(g,F.PORT_OPEN)
  assert.equal(data.reduce((h,v)=>Math.imul(h^v,16777619)>>>0,2166136261),sum,'native parity '+index)
  restore(data)
  if(dock)call(g,F.PORT,1)
}
function inspectMember(x,slot){
  return [
    ...[F.PROFILE_ID,F.RANK,F.XP,F.WAGE,F.WAGE_FACTOR,F.HP,F.TRAIT_MASK,F.BACKGROUND]
       .map(k=>x.readGame(F.PERSON,slot,k)),
    ...Array.from({length:F.SLOT_COUNT},(_,s)=>[F.KIND,F.CONDITION,F.BURDEN].map(k=>x.personItem(slot,s,k))),
    ...Array.from({length:F.ATTRIBUTE_COUNT},(_,a)=>[F.BASE_VALUE,F.VALUE,F.STARS,F.GAIN].map(k=>x.attributeInfo(slot,a,k)))
  ]
}
function dock(x,seed){
  x.start(seed,F.GALAXY)
  call(x,F.SELECT);call(x,F.ADVANCE,250);call(x,F.PORT,1)
}
const other=create(process.argv[2])
let compared=0,experienced=0
for(let seed=0;seed<64;seed++){
  dock(g,seed);dock(other,seed)
  const board=k=>g.readGame(F.APPLICANT,0,k)
  assert.equal(board(F.TRAIT_MASK),-1)
  const quote=board(F.BUY_PRICE),amount=board(F.TRYOUT_PRICE),wage=board(F.WAGE)
  const profile=board(F.PROFILE_ID)
  assert.equal(amount,Math.floor(Math.min(quote-25,25+quote*.1)))
  call(g,F.TRYOUT,0,profile)
  call(g,F.HIRE,1)
  assert.equal(board(F.WAGE),wage)
  assert.equal(board(F.BUY_PRICE),quote)
  call(g,F.HIRE,0,profile)
  call(other,F.HIRE,0,profile)
  call(other,F.HIRE,1)
  for(const [a,b] of [[3,4],[4,3]]){
    assert.deepEqual(inspectMember(g,a),inspectMember(other,b))
    compared++
    if(g.readGame(F.PERSON,a,F.RANK)>1)experienced++
  }
  assert.equal(read(other,F.CREDITS)-read(g,F.CREDITS),amount)
  assert.equal(read(other,F.DAILY_PAY),read(g,F.DAILY_PAY))
  restore(save(g))
}
assert.ok(experienced>0)
console.log('Hire: '+replay.length+' Wasm snapshots match C++, '+compared+' matching recruits after order reversal, '+experienced+' experienced')
if(process.argv[3]){
  const old=create(process.argv[3])
  assert.equal(old.applicantItem,undefined)
  dock(old,42)
  call(old,F.HIRE,1);call(old,F.PORT)
  for(const grounded of [false,true]){
    if(grounded)call(old,F.DESCEND)
    const data=save(old)
    assert.equal(data[4],grounded?29:25)
    restore(data)
    for(const key of [F.PERSON_ID,F.TRAIT_MASK,F.RANK,F.WAGE,F.HP])
      assert.equal(g.readGame(F.PERSON,3,key),old.readGame(F.PERSON,3,key))
    assert.equal(g.readGame(F.PERSON,3,F.PROFILE_ID),3)
    call(g,F.PORT,1)
    assert.equal(g.readGame(F.APPLICANT,1,F.STOCK),0)
    const newcomer=g.readGame(F.APPLICANT,0,F.PROFILE_ID)
    assert.notEqual(newcomer,3)
    call(g,F.TRYOUT,0);call(g,F.HIRE,0)
    assert.equal(g.readGame(F.PERSON,4,F.PROFILE_ID),newcomer)
    restore(save(g))
    assert.equal(save(g)[4],grounded?37:35)
  }
  console.log('Hire migration: v25 and v29 with an earlier employee re-saved byte-for-byte before tryout')
}
