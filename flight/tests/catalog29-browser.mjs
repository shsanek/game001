// Отдельный невидимый Chromium, без сервера и без профиля пользователя.
// CHROME_BIN=/path/to/chromium node tests/catalog29-browser.mjs
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const profile=mkdtempSync(join(tmpdir(),'astera-atlas-'))
const binary=process.env.CHROME_BIN||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const chrome=spawn(binary,['--headless=new','--remote-debugging-pipe','--disable-background-networking','--disable-sync','--no-default-browser-check','--no-first-run','--disable-extensions','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']})
let id=0,raw='',errors=[],session
const pending=new Map()
const call=(method,params={},sessionId=session)=>new Promise((resolve,reject)=>{
  pending.set(++id,{resolve,reject})
  chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
})
chrome.stderr.on('data',()=>{})
chrome.stdio[4].setEncoding('utf8').on('data',chunk=>{
  raw+=chunk
  while(raw.includes('\0')){
    const end=raw.indexOf('\0'),msg=JSON.parse(raw.slice(0,end))
    raw=raw.slice(end+1)
    if(msg.method==='Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text)
    if(msg.method==='Log.entryAdded'&&msg.params.entry.level==='error')errors.push(msg.params.entry.text)
    if(!msg.id)continue
    const p=pending.get(msg.id)
    pending.delete(msg.id)
    if(msg.error)p.reject(new Error(JSON.stringify(msg.error)))
    else p.resolve(msg.result)
  }
})
async function run(expression){
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true})
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text)
  return r.result.value
}
const click=sel=>run('document.querySelector('+JSON.stringify(sel)+').click()')
async function snapshot(name){
  await run('new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(1))))')
  const png=await call('Page.captureScreenshot',{format:'png'})
  const out=new URL('../snapshots/catalog29-'+name+'.png',import.meta.url)
  writeFileSync(out,Buffer.from(png.data,'base64'))
  console.log(out.pathname,readFileSync(out).length)
}
const select=(s,v)=>run("$('"+s+"').value='"+v+"';$('"+s+"').dispatchEvent(new Event('change'))")
const search=v=>run("$('query').value='"+v+"';$('query').dispatchEvent(new Event('input'))")
const count=()=>run('document.querySelectorAll(".row").length')
const noOverflow=async()=>assert.ok(await run(`document.documentElement.scrollWidth===innerWidth &&
  [...document.querySelectorAll('.sheet,.row,.group,.grid,dialog[open]')].every(x=>x.scrollWidth<=x.clientWidth+1)`))
try{
  const {targetId}=await call('Target.createTarget',{url:'about:blank'})
  session=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId
  await call('Page.enable')
  await call('Runtime.enable')
  await call('Log.enable')
  for(const [width,height] of [[1440,900],[612,672],[390,844]]){
    const mobile=width<=890
    await call('Emulation.setDeviceMetricsOverride',{width,height,mobile:false,deviceScaleFactor:1})
    await call('Page.navigate',{url:new URL('../PRODUCERS.html',import.meta.url).href})
    for(let n=0;n<100;n++){
      if(await run('!!document.querySelector(".row")'))break
      await new Promise(resolve=>setTimeout(resolve,25))
    }
    assert.deepEqual(errors,[])
    assert.equal(await count(),65)
    await noOverflow()
    if(width!==390)await snapshot('tree-'+width)
    if(width===612){
      await run("$('heading').scrollIntoView()")
      await snapshot('line-'+width)
      await run('window.scrollTo(0,0)')
    }
    await search('призма')
    assert.equal(await count(),1)
    await click('[data-pick="MOD_PRISM"]')
    const host=mobile?'#mobileCard':'#card'
    assert.ok(await run('document.querySelector("'+host+'").innerText.includes("2–6")'))
    await noOverflow()
    if(width!==390)await snapshot('carbine-'+width)
    if(width===1440){
      await search('')
      await run("$('card').scrollIntoView({block:'start'});$('card').scrollTop=$('card').scrollHeight")
      await snapshot('art-'+width)
      await run("$('card').scrollTop=0;window.scrollTo(0,0)")
    }
    await click(host+' [data-follow="COIL"]')
    assert.equal(await run('selected'),'COIL')
    if(mobile)await run("$('modal').close()")
    await click('[data-view="types"]')
    await select('category','weapon')
    assert.equal(await count(),19)
    await select('role','ROLE_RANGED')
    assert.equal(await count(),10)
    await search('дробовик')
    assert.equal(await count(),3)
    await click('[data-pick="MOD_BEAM"]')
    assert.ok(await run('["Размах","Коридор","120°","30°"].every(x=>document.querySelector("'+host+'").innerText.includes(x))'))
    await noOverflow()
    if(width===1440)await snapshot('scatter-'+width)
    if(mobile)await run("$('modal').close()")
    await search('отсутствует')
    assert.equal(await count(),0)
    await click('[data-reset]')
    await select('maker','north')
    assert.equal(await count(),12)
    await click('[data-era="war"]')
    assert.ok((await count())>0)
    await click('[data-view="irt"]')
    assert.equal(await count(),13)
    await noOverflow()
    if(width===1440)await snapshot('irt-'+width)
    await click('[data-view="plan"]')
    assert.equal(await count(),9)
    await click('[data-pick="plan.maneuver"]')
    assert.ok(await run('document.querySelector("'+host+'").innerText.includes("300 кр.")'))
    if(mobile)await run("$('modal').close()")
    await noOverflow()
    if(width===1440)await snapshot('plan-'+width)
    await click('[data-view="guide"]')
    await noOverflow()
    await click('[data-view="tree"]')
    await search('15')
    assert.equal(await count(),1)
    const broken=await run(`(()=>{const failures=[];for(const x of all){
      const host=narrow.matches?$('mobileCard'):$('card')
      if(narrow.matches&&!$('modal').open)$('modal').showModal()
      host.innerHTML=card(x)
      if(!x.code&&host.innerText.includes('Подходят'))failures.push(key(x))
      for(const b of host.querySelectorAll('[data-follow]')){
        if(!index.has(b.dataset.follow)||b.dataset.follow===key(x))failures.push(key(x))
      }
      if(!host.innerText.includes(x.name)||host.scrollWidth>host.clientWidth+1)failures.push(key(x))
    }if($('modal').open)$('modal').close();return failures})()`)
    assert.deepEqual(broken,[])
    assert.deepEqual(errors,[])
    console.log(width,height,'ok')
  }
}finally{
  const exited=once(chrome,'exit')
  if(chrome.exitCode===null){chrome.kill('SIGTERM');await exited}
  rmSync(profile,{recursive:true,force:true,maxRetries:3})
}
