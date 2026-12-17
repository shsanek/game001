import assert from 'node:assert/strict'
export function hireElements($){
  const visit=el=>[el,...el.children.flatMap(visit)]
  const all=visit($('portContent'))
  const find=name=>all.find(el=>el.className?.split(' ').includes(name))
  return {all,find,rows:find('candidateList').children,hire:find('signHire'),inspect:find('tryHire')}
}
export function hireCandidate($,i){
  hireElements($).rows[i].onclick()
  const {hire}=hireElements($)
  assert.ok(hire&&!hire.disabled,'Cannot sign offer '+i)
  hire.onclick()
}
